import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { DemoOrderRepository } from "@/lib/demo-store";
import { parseInkColorIds } from "@/lib/ink-colors";
import {
  inkStockFlag,
  INK_USAGE_ML_PER_COLOR_PER_COPY,
  shouldStockOut,
  usageMlPerColor,
} from "@/lib/ink-inventory";
import {
  deductInkForOrder,
  listInkInventory,
  receiveInkInbound,
  toInkStockViews,
  updateInkSettings,
} from "@/lib/ink-inventory-store";
import { DEMO_USERS, type Order } from "@/lib/types";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  tempDirs.length = 0;
});

function tempRepo(): DemoOrderRepository {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rs-ink-inventory-"));
  tempDirs.push(dir);
  return new DemoOrderRepository(path.join(dir, "demo-db.json"));
}

function baseOrder(patch: Partial<Order> = {}): Order {
  const now = "2026-11-30T00:00:00.000Z";
  return {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    orderYear: 2026,
    orderSeq: 1,
    userId: DEMO_USERS.customer.id,
    customerEmail: DEMO_USERS.customer.email,
    customerName: DEMO_USERS.customer.displayName,
    paperSize: "A4",
    widthMm: null,
    heightMm: null,
    inkColorCount: 2,
    inkColorIds: ["black", "pink"],
    copyQuantity: 50,
    r2ObjectKey: "orders/demo/file.pdf",
    fileName: "file.pdf",
    status: "pending",
    paymentStatus: "demo",
    stripeSessionId: null,
    revenueCents: 5000,
    inkCostCents: 200,
    paperCostCents: 300,
    otherCostCents: 0,
    createdAt: now,
    updatedAt: now,
    ...patch,
  };
}

describe("parseInkColorIds", () => {
  it("keeps the selected colors when they match the color count", () => {
    expect(parseInkColorIds(["black", "pink"], 2)).toEqual({ ok: true, value: ["black", "pink"] });
  });

  it("rejects a missing list, the wrong count, duplicates, or an unknown color", () => {
    expect(parseInkColorIds(undefined, 1)).toMatchObject({ ok: false });
    expect(parseInkColorIds(["black"], 2)).toMatchObject({ ok: false });
    expect(parseInkColorIds(["black", "black"], 2)).toMatchObject({ ok: false });
    expect(parseInkColorIds(["teal"], 1)).toMatchObject({ ok: false });
  });
});

describe("ink stock flags", () => {
  it("flags out at zero or below, and low at or under the threshold", () => {
    expect(inkStockFlag({ remainingMl: 0, lowStockThresholdMl: 200 })).toBe("out");
    expect(inkStockFlag({ remainingMl: -10, lowStockThresholdMl: 200 })).toBe("out");
    expect(inkStockFlag({ remainingMl: 200, lowStockThresholdMl: 200 })).toBe("low");
    expect(inkStockFlag({ remainingMl: 150, lowStockThresholdMl: 200 })).toBe("low");
    expect(inkStockFlag({ remainingMl: 201, lowStockThresholdMl: 200 })).toBe("ok");
  });
});

describe("demo ink inventory", () => {
  it("persists the selected colors on an order", async () => {
    const repo = tempRepo();
    const stored = await repo.insert(baseOrder());
    expect(stored.inkColorIds).toEqual(["black", "pink"]);
    const loaded = await repo.get(stored.id);
    expect(loaded?.inkColorIds).toEqual(["black", "pink"]);
  });

  it("persists per-color plate artwork keys with the selected colors", async () => {
    const repo = tempRepo();
    const stored = await repo.insert(
      baseOrder({
        inkPlates: [
          {
            colorId: "black",
            position: 1,
            r2ObjectKey: "orders/demo/black.pdf",
            fileName: "black.pdf",
          },
          {
            colorId: "pink",
            position: 2,
            r2ObjectKey: "orders/demo/pink.pdf",
            fileName: "pink.pdf",
          },
        ],
        r2ObjectKey: "orders/demo/black.pdf",
        fileName: "black.pdf",
      }),
    );
    expect(stored.inkPlates).toEqual([
      {
        colorId: "black",
        position: 1,
        r2ObjectKey: "orders/demo/black.pdf",
        fileName: "black.pdf",
      },
      {
        colorId: "pink",
        position: 2,
        r2ObjectKey: "orders/demo/pink.pdf",
        fileName: "pink.pdf",
      },
    ]);
    const loaded = await repo.get(stored.id);
    expect(loaded?.inkPlates).toEqual(stored.inkPlates);
  });

  it("deducts once when an order first becomes printing or completed", async () => {
    const repo = tempRepo();
    const order = await repo.insert(baseOrder());
    const before = await listInkInventory(repo);
    const blackBefore = remaining(before, "black");
    const pinkBefore = remaining(before, "pink");
    const usage = usageMlPerColor(order.copyQuantity);
    expect(usage).toBe(50 * INK_USAGE_ML_PER_COLOR_PER_COPY);

    const printing = await repo.update(order.id, { status: "printing" });
    expect(printing).not.toBeNull();
    const first = await deductInkForOrder(printing!, repo);
    expect(first).toMatchObject({ deducted: true, usageMlPerColor: usage, colorIds: ["black", "pink"] });

    const mid = await listInkInventory(repo);
    expect(remaining(mid, "black")).toBe(blackBefore - usage);
    expect(remaining(mid, "pink")).toBe(pinkBefore - usage);

    const completed = await repo.update(order.id, { status: "completed" });
    const second = await deductInkForOrder(completed!, repo);
    expect(second).toMatchObject({ deducted: false, reason: "already_deducted" });
    const afterComplete = await listInkInventory(repo);
    expect(remaining(afterComplete, "black")).toBe(blackBefore - usage);
    expect(remaining(afterComplete, "pink")).toBe(pinkBefore - usage);
  });

  it("does not invent stock back if the order later returns to pending", async () => {
    const repo = tempRepo();
    const order = await repo.insert(baseOrder({ status: "pending" }));
    const before = remaining(await listInkInventory(repo), "black");
    const printing = await repo.update(order.id, { status: "printing" });
    await deductInkForOrder(printing!, repo);
    const afterOut = remaining(await listInkInventory(repo), "black");
    expect(afterOut).toBe(before - usageMlPerColor(order.copyQuantity));

    const pending = await repo.update(order.id, { status: "pending" });
    const reverted = await deductInkForOrder(pending!, repo);
    expect(reverted).toMatchObject({ deducted: false, reason: "status_not_stocked_out" });
    expect(remaining(await listInkInventory(repo), "black")).toBe(afterOut);

    const printingAgain = await repo.update(order.id, { status: "printing" });
    const again = await deductInkForOrder(printingAgain!, repo);
    expect(again).toMatchObject({ deducted: false, reason: "already_deducted" });
    expect(remaining(await listInkInventory(repo), "black")).toBe(afterOut);
  });

  it("adds inbound quantity and can flag a color as low", async () => {
    const repo = tempRepo();
    const inbound = await receiveInkInbound({ colorId: "green", quantityMl: 100, hasDrum: true }, "admin-1", repo);
    expect(inbound.ok).toBe(true);
    if (!inbound.ok) return;
    const green = inbound.data.stock.find((item) => item.colorId === "green");
    expect(green).toMatchObject({ remainingMl: 100, hasDrum: true, flag: "low" });

    const bottle = await receiveInkInbound({ colorId: "green", quantityMl: 1000 }, "admin-1", repo);
    expect(bottle.ok).toBe(true);
    if (!bottle.ok) return;
    expect(bottle.data.stock.find((item) => item.colorId === "green")).toMatchObject({
      remainingMl: 1100,
      flag: "ok",
    });
  });

  it("updates the drum flag and low-stock threshold without changing remaining ink", async () => {
    const repo = tempRepo();
    const before = (await listInkInventory(repo)).find((item) => item.colorId === "blue");
    expect(before).toBeTruthy();
    const updated = await updateInkSettings(
      { colorId: "blue", hasDrum: false, lowStockThresholdMl: 700 },
      repo,
    );
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    const blue = updated.data.stock.find((item) => item.colorId === "blue");
    expect(blue).toMatchObject({
      hasDrum: false,
      lowStockThresholdMl: 700,
      remainingMl: before!.remainingMl,
      flag: before!.remainingMl <= 700 ? (before!.remainingMl <= 0 ? "out" : "low") : "ok",
    });
  });

  it("seeds demo flags so out and low colors are visible", async () => {
    const views = toInkStockViews(await tempRepo().listInkStock());
    expect(views.find((item) => item.colorId === "yellow")?.flag).toBe("out");
    expect(views.find((item) => item.colorId === "pink")?.flag).toBe("low");
    expect(views.find((item) => item.colorId === "black")?.flag).toBe("ok");
    expect(views.find((item) => item.colorId === "black")?.unitPriceCents).toBe(8);
    expect(views.find((item) => item.colorId === "pink")?.unitPriceCents).toBe(12);
    expect(views.find((item) => item.colorId === "orange")?.unitPriceCents).toBe(11);
  });
});

describe("shouldStockOut", () => {
  it("only deducts the first time an order is printing or completed", () => {
    expect(shouldStockOut("pending", false)).toBe(false);
    expect(shouldStockOut("printing", false)).toBe(true);
    expect(shouldStockOut("completed", false)).toBe(true);
    expect(shouldStockOut("printing", true)).toBe(false);
    expect(shouldStockOut("completed", true)).toBe(false);
  });
});

function remaining(stock: { colorId: string; remainingMl: number }[], colorId: string): number {
  const item = stock.find((entry) => entry.colorId === colorId);
  if (!item) throw new Error(`missing ${colorId}`);
  return item.remainingMl;
}
