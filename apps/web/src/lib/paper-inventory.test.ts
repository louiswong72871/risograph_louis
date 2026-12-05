import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { DemoOrderRepository } from "@/lib/demo-store";
import {
  DEMO_PAPER_STOCK_IDS,
  matchPaperStock,
  paperChoiceError,
  paperStockFlag,
  paperStockLabel,
  printSheetsForOrder,
  shouldStockOut,
  totalSheetsForJob,
} from "@/lib/paper-inventory";
import {
  createPaperStockItem,
  deductPaperForOrder,
  listPaperInventory,
  listPublicPaperCatalog,
  receivePaperInbound,
  resolveAndAssignPaper,
  toPaperStockViews,
  updatePaperSettings,
} from "@/lib/paper-inventory-store";
import { DEMO_USERS, type Order } from "@/lib/types";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  tempDirs.length = 0;
});

function tempRepo(): DemoOrderRepository {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rs-paper-inventory-"));
  tempDirs.push(dir);
  return new DemoOrderRepository(path.join(dir, "demo-db.json"));
}

function baseOrder(patch: Partial<Order> = {}): Order {
  const now = "2026-11-30T00:00:00.000Z";
  return {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    userId: DEMO_USERS.customer.id,
    customerEmail: DEMO_USERS.customer.email,
    customerName: DEMO_USERS.customer.displayName,
    paperSize: "A5",
    widthMm: null,
    heightMm: null,
    inkColorCount: 1,
    inkColorIds: ["black"],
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

describe("paper stock flags", () => {
  it("flags out at zero or below, and low at or under the threshold", () => {
    expect(paperStockFlag({ remainingSheets: 0, lowStockThresholdSheets: 50 })).toBe("out");
    expect(paperStockFlag({ remainingSheets: -10, lowStockThresholdSheets: 50 })).toBe("out");
    expect(paperStockFlag({ remainingSheets: 50, lowStockThresholdSheets: 50 })).toBe("low");
    expect(paperStockFlag({ remainingSheets: 20, lowStockThresholdSheets: 50 })).toBe("low");
    expect(paperStockFlag({ remainingSheets: 51, lowStockThresholdSheets: 50 })).toBe("ok");
  });
});

describe("size matching", () => {
  it("auto-selects the only active stock item that matches the order size", async () => {
    const repo = tempRepo();
    const stocks = await repo.listPaperStock();
    const match = matchPaperStock({ paperSize: "A5" }, stocks);
    expect(match.kind).toBe("unique");
    if (match.kind !== "unique") return;
    expect(match.stock.id).toBe(DEMO_PAPER_STOCK_IDS.a5White80);
    expect(paperStockLabel(match.stock)).toBe("A5 80 gsm 白");
  });

  it("requires an admin choice when several stock items match the size", async () => {
    const stocks = await tempRepo().listPaperStock();
    const match = matchPaperStock({ paperSize: "A4" }, stocks);
    expect(match.kind).toBe("choice_required");
    if (match.kind !== "choice_required") return;
    expect(match.reason).toBe("multiple_matches");
    expect(match.candidates.map((item) => item.id).sort()).toEqual(
      [DEMO_PAPER_STOCK_IDS.a4Kraft80, DEMO_PAPER_STOCK_IDS.a4White120, DEMO_PAPER_STOCK_IDS.a4White80].sort(),
    );
    expect(paperChoiceError(match.reason)).toContain("同一尺寸有多種紙");
  });

  it("requires an admin choice for custom sizes", async () => {
    const stocks = await tempRepo().listPaperStock();
    const match = matchPaperStock({ paperSize: "custom" }, stocks);
    expect(match).toMatchObject({ kind: "choice_required", reason: "custom_size" });
    if (match.kind !== "choice_required") return;
    expect(match.candidates.length).toBeGreaterThan(0);
  });
});

describe("demo paper inventory", () => {
  it("adds inbound quantity and can flag a paper as low", async () => {
    const repo = tempRepo();
    const created = await createPaperStockItem(
      { size: "A3", gsm: 120, colorType: "牛皮", remainingSheets: 40, lowStockThresholdSheets: 50 },
      "admin-1",
      repo,
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const kraft = created.data.stock.find((item) => item.size === "A3" && item.gsm === 120 && item.colorType === "牛皮");
    expect(kraft).toMatchObject({ remainingSheets: 40, flag: "low" });

    const inbound = await receivePaperInbound(
      { paperStockId: kraft!.id, quantitySheets: 200, note: "進貨一包" },
      "admin-1",
      repo,
    );
    expect(inbound.ok).toBe(true);
    if (!inbound.ok) return;
    expect(inbound.data.stock.find((item) => item.id === kraft!.id)).toMatchObject({
      remainingSheets: 240,
      flag: "ok",
    });
  });

  it("auto-assigns a unique size match and deducts print quantity plus waste once", async () => {
    const repo = tempRepo();
    const order = await repo.insert(baseOrder({ paperSize: "A5", copyQuantity: 50 }));
    const before = remaining(await listPaperInventory(repo), DEMO_PAPER_STOCK_IDS.a5White80);
    const assigned = await resolveAndAssignPaper(order, { wasteSheets: 5 }, { requireResolved: true, repo });
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;
    expect(assigned.data.allocation).toMatchObject({
      paperStockId: DEMO_PAPER_STOCK_IDS.a5White80,
      wasteSheets: 5,
    });

    const printing = await repo.update(order.id, { status: "printing" });
    const first = await deductPaperForOrder(printing!, repo);
    expect(first).toMatchObject({
      deducted: true,
      paperStockId: DEMO_PAPER_STOCK_IDS.a5White80,
      printSheets: printSheetsForOrder(50),
      wasteSheets: 5,
      totalSheets: totalSheetsForJob(50, 5),
    });
    expect(remaining(await listPaperInventory(repo), DEMO_PAPER_STOCK_IDS.a5White80)).toBe(before - 55);

    const completed = await repo.update(order.id, { status: "completed" });
    const second = await deductPaperForOrder(completed!, repo);
    expect(second).toMatchObject({ deducted: false, reason: "already_deducted" });
    expect(remaining(await listPaperInventory(repo), DEMO_PAPER_STOCK_IDS.a5White80)).toBe(before - 55);
  });

  it("does not invent stock back if the order later returns to pending", async () => {
    const repo = tempRepo();
    const order = await repo.insert(baseOrder({ paperSize: "A5", copyQuantity: 50 }));
    const before = remaining(await listPaperInventory(repo), DEMO_PAPER_STOCK_IDS.a5White80);
    await resolveAndAssignPaper(order, { wasteSheets: 0 }, { requireResolved: true, repo });
    const printing = await repo.update(order.id, { status: "printing" });
    await deductPaperForOrder(printing!, repo);
    const afterOut = remaining(await listPaperInventory(repo), DEMO_PAPER_STOCK_IDS.a5White80);
    expect(afterOut).toBe(before - 50);

    const pending = await repo.update(order.id, { status: "pending" });
    const reverted = await deductPaperForOrder(pending!, repo);
    expect(reverted).toMatchObject({ deducted: false, reason: "status_not_stocked_out" });
    expect(remaining(await listPaperInventory(repo), DEMO_PAPER_STOCK_IDS.a5White80)).toBe(afterOut);

    const printingAgain = await repo.update(order.id, { status: "printing" });
    const again = await deductPaperForOrder(printingAgain!, repo);
    expect(again).toMatchObject({ deducted: false, reason: "already_deducted" });
    expect(remaining(await listPaperInventory(repo), DEMO_PAPER_STOCK_IDS.a5White80)).toBe(afterOut);
  });

  it("requires a choice for an A4 order and deducts the selected stock", async () => {
    const repo = tempRepo();
    const order = await repo.insert(baseOrder({ paperSize: "A4", copyQuantity: 30 }));
    const missing = await resolveAndAssignPaper(order, {}, { requireResolved: true, repo });
    expect(missing.ok).toBe(false);
    if (missing.ok) return;
    expect(missing).toMatchObject({ status: 409, code: "paper_choice_required" });
    expect(missing.paperCandidates?.some((item) => item.id === DEMO_PAPER_STOCK_IDS.a4Kraft80)).toBe(true);

    const kraftBefore = remaining(await listPaperInventory(repo), DEMO_PAPER_STOCK_IDS.a4Kraft80);
    const assigned = await resolveAndAssignPaper(
      order,
      { paperStockId: DEMO_PAPER_STOCK_IDS.a4Kraft80, wasteSheets: 2 },
      { requireResolved: true, repo },
    );
    expect(assigned.ok).toBe(true);
    const printing = await repo.update(order.id, { status: "printing" });
    const deducted = await deductPaperForOrder(printing!, repo);
    expect(deducted).toMatchObject({
      deducted: true,
      paperStockId: DEMO_PAPER_STOCK_IDS.a4Kraft80,
      printSheets: 30,
      wasteSheets: 2,
      totalSheets: 32,
    });
    expect(remaining(await listPaperInventory(repo), DEMO_PAPER_STOCK_IDS.a4Kraft80)).toBe(kraftBefore - 32);
  });

  it("stores a custom-size source note on the assignment and stock-out", async () => {
    const repo = tempRepo();
    const order = await repo.insert(
      baseOrder({
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        paperSize: "custom",
        widthMm: 180,
        heightMm: 180,
        copyQuantity: 20,
      }),
    );
    const required = await resolveAndAssignPaper(order, {}, { requireResolved: true, repo });
    expect(required.ok).toBe(false);
    if (required.ok) return;
    expect(required.error).toContain("自訂尺寸");

    const a3Before = remaining(await listPaperInventory(repo), DEMO_PAPER_STOCK_IDS.a3White80);
    const assigned = await resolveAndAssignPaper(
      order,
      {
        paperStockId: DEMO_PAPER_STOCK_IDS.a3White80,
        wasteSheets: 3,
        sourceNote: "裁自 A3 80 gsm 白",
      },
      { requireResolved: true, repo },
    );
    expect(assigned.ok).toBe(true);
    if (!assigned.ok) return;
    expect(assigned.data.allocation).toMatchObject({
      paperStockId: DEMO_PAPER_STOCK_IDS.a3White80,
      wasteSheets: 3,
      sourceNote: "裁自 A3 80 gsm 白",
    });

    const completed = await repo.update(order.id, { status: "completed" });
    const deducted = await deductPaperForOrder(completed!, repo);
    expect(deducted).toMatchObject({
      deducted: true,
      totalSheets: 23,
      sourceNote: "裁自 A3 80 gsm 白",
    });
    expect(remaining(await listPaperInventory(repo), DEMO_PAPER_STOCK_IDS.a3White80)).toBe(a3Before - 23);
  });

  it("updates the threshold and active flag without changing remaining sheets", async () => {
    const repo = tempRepo();
    const before = (await listPaperInventory(repo)).find((item) => item.id === DEMO_PAPER_STOCK_IDS.a3White80);
    expect(before).toBeTruthy();
    const updated = await updatePaperSettings(
      { paperStockId: DEMO_PAPER_STOCK_IDS.a3White80, lowStockThresholdSheets: 400, active: true },
      repo,
    );
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    const a3 = updated.data.stock.find((item) => item.id === DEMO_PAPER_STOCK_IDS.a3White80);
    expect(a3).toMatchObject({
      lowStockThresholdSheets: 400,
      remainingSheets: before!.remainingSheets,
      flag: "low",
      active: true,
    });
  });

  it("seeds demo flags so out and low papers are visible", async () => {
    const views = toPaperStockViews(await tempRepo().listPaperStock());
    expect(views.find((item) => item.id === DEMO_PAPER_STOCK_IDS.a4White120)?.flag).toBe("out");
    expect(views.find((item) => item.id === DEMO_PAPER_STOCK_IDS.a4Kraft80)?.flag).toBe("low");
    expect(views.find((item) => item.id === DEMO_PAPER_STOCK_IDS.a6White80)?.flag).toBe("low");
    expect(views.find((item) => item.id === DEMO_PAPER_STOCK_IDS.a4White80)?.flag).toBe("ok");
    expect(views.find((item) => item.id === DEMO_PAPER_STOCK_IDS.a4White80)?.unitPriceCents).toBe(40);
    expect(views.find((item) => item.id === DEMO_PAPER_STOCK_IDS.a4Kraft80)?.unitPriceCents).toBe(55);
    expect(views.find((item) => item.id === DEMO_PAPER_STOCK_IDS.a4White120)?.unitPriceCents).toBe(60);
    expect(views.find((item) => item.id === DEMO_PAPER_STOCK_IDS.a3White80)?.unitPriceCents).toBe(70);
    expect(views.find((item) => item.id === DEMO_PAPER_STOCK_IDS.b4White80)?.unitPriceCents).toBeNull();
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

function remaining(stock: { id: string; remainingSheets: number }[], id: string): number {
  const item = stock.find((entry) => entry.id === id);
  if (!item) throw new Error(`missing ${id}`);
  return item.remainingSheets;
}

describe("public paper catalog", () => {
  it("lists only selectable stock and omits admin-only fields", async () => {
    const papers = await listPublicPaperCatalog(tempRepo());
    expect(papers.some((item) => item.id === DEMO_PAPER_STOCK_IDS.a4White120)).toBe(false);
    expect(papers.some((item) => item.id === DEMO_PAPER_STOCK_IDS.a4White80)).toBe(true);
    for (const paper of papers) {
      expect(Object.keys(paper).sort()).toEqual(["colorType", "gsm", "id", "label", "size"]);
    }
  });
});
