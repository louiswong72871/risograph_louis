import { afterEach, expect, it, vi } from "vitest";
import { readPendingOrder } from "../../../mobile/src/lib/pending-order";
import type { Actor, Order } from "./types";

const { orders, notice, status } = vi.hoisted(() => ({
  orders: new Map<string, Order>(),
  notice: vi.fn(async () => undefined),
  status: { demoMode: true, r2: false },
}));

vi.mock("@/lib/orders-repo", () => ({
  getOrderRepository: () => ({
    get: async (id: string) => orders.get(id) ?? null,
    insert: async (order: Order) => {
      const existing = orders.get(order.id);
      const stored = existing ?? order;
      orders.set(order.id, stored);
      return stored;
    },
  }),
}));
vi.mock("@/lib/env", () => ({ integrationStatus: () => status }));
vi.mock("@/lib/shop-notices", () => ({ sendOrderReceivedNotice: notice }));

import { createOrder, fileContentFor } from "./orders-service";
import { setDocumentsBucketForTests } from "./r2";

const actor: Actor = { id: "customer-1", email: "test@example.invalid", displayName: "測試", role: "customer", source: "demo" };
const other: Actor = { ...actor, id: "customer-2" };
const plates = ["black", "pink"].map(colorId => ({
  colorId, fileName: colorId + ".pdf", contentType: "application/pdf", sizeBytes: 12,
  objectKey: "orders/customer-1/" + colorId + "-sample-" + colorId + ".pdf",
}));
const body = {
  paperSize: "A4", inkColorCount: 2, inkColorIds: ["black", "pink"], copyQuantity: 50,
  plates, fulfillmentMethod: "mail", fulfillAddress: "測試地址", fulfillAt: null, retryableSubmission: true,
};

afterEach(() => {
  orders.clear();
  notice.mockClear();
  status.demoMode = true;
  status.r2 = false;
  setDocumentsBucketForTests(undefined);
});

it("reuses one order across concurrent submission and retry, and protects each plate", async () => {
  const [first, duplicate] = await Promise.all([createOrder(actor, body), createOrder(actor, body)]);
  expect(first.ok && duplicate.ok).toBe(true);
  if (!first.ok || !duplicate.ok) throw new Error("Order was not created");
  const order = first.data.order;
  expect(duplicate.data.order.id).toBe(order.id);
  expect((await createOrder(actor, body))).toMatchObject({ data: { order: { id: order.id } } });
  expect(orders.size).toBe(1);
  expect(order).toMatchObject({
    revenueCents: 17100,
    fulfillAddress: "測試地址",
    fulfillmentMethod: "mail",
    paymentStatus: "unpaid",
    stripeSessionId: null,
  });
  expect(order.fulfillAt).toBeTruthy();
  expect(order.inkPlates?.map(plate => plate.colorId)).toEqual(["black", "pink"]);
  expect(await createOrder(other, body)).toMatchObject({ status: 400 });

  const repo = { get: async () => order } as unknown as Parameters<typeof fileContentFor>[2];
  const readDemoFile = vi.fn(async () => ({ bytes: Uint8Array.of(1, 2), contentType: "application/pdf" }));
  const options = { demoMode: true, r2: false, readDemoFile };
  expect(await fileContentFor(other, order.id, repo, options, null, "pink")).toMatchObject({ status: 403 });
  expect(readDemoFile).not.toHaveBeenCalled();
  expect(await fileContentFor(actor, order.id, repo, options, null, "pink")).toMatchObject({ ok: true });
  expect(readDemoFile).toHaveBeenCalledWith(plates[1].objectKey);
});

it("blocks missing plates and too-soon handover before writing orders", async () => {
  expect(await createOrder(actor, { ...body, plates: plates.slice(0, 1) })).toMatchObject({ status: 400 });
  expect(await createOrder(actor, { ...body, fulfillmentMethod: "meetup", fulfillAt: new Date().toISOString() }))
    .toMatchObject({ status: 400 });
  expect(orders.size).toBe(0);
});

it("restores a pending submission only for the owning account", () => {
  const stored = JSON.stringify({ owner: actor.id, body });
  expect(readPendingOrder(stored, actor.id)).toEqual(body);
  expect(readPendingOrder(stored, other.id)).toBeNull();
  expect(readPendingOrder(stored, null)).toBeNull();
});

it("identifies the missing plate and preserves retry when R2 is unavailable", async () => {
  status.demoMode = false;
  status.r2 = true;
  let available = true;
  setDocumentsBucketForTests({
    put: async () => undefined,
    get: async () => null,
    head: async key => {
      if (!available) throw new Error("R2 temporarily unavailable");
      return key === plates[0].objectKey
        ? { size: 12, httpMetadata: { contentType: "application/pdf" } }
        : null;
    },
  });
  expect(await createOrder(actor, body)).toMatchObject({
    status: 400, code: "artwork_reupload_required", colorId: "pink",
  });
  available = false;
  expect(await createOrder(actor, body)).toMatchObject({ status: 503 });
  expect(orders.size).toBe(0);
});
