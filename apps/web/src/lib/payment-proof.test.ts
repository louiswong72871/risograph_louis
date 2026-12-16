import { describe, expect, it } from "vitest";

import { paymentProofObjectKey, readPaymentProof, savePaymentProof } from "@/lib/payment-proof";
import type { OrderRepository } from "@/lib/orders-repo";
import { DEMO_USERS, type Order, type OrderPatch, type OrderUpdateCondition } from "@/lib/types";

const orderId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function baseOrder(patch: Partial<Order> = {}): Order {
  return {
    id: orderId,
    orderYear: 2026,
    orderSeq: 4,
    userId: DEMO_USERS.customer.id,
    customerEmail: "member@example.com",
    customerName: "林同學",
    paperSize: "A4",
    widthMm: null,
    heightMm: null,
    inkColorCount: 1,
    inkColorIds: ["black"],
    copyQuantity: 20,
    r2ObjectKey: null,
    fileName: "plate.pdf",
    status: "pending",
    paymentStatus: "awaiting_payme",
    stripeSessionId: null,
    revenueCents: 8000,
    inkCostCents: 0,
    paperCostCents: 0,
    otherCostCents: 0,
    createdAt: "2026-12-13T00:00:00.000Z",
    updatedAt: "2026-12-13T00:00:00.000Z",
    ...patch,
  };
}

function memoryRepo(seed: Order | null) {
  const patches: OrderPatch[] = [];
  let current = seed;
  const repo = {
    async get() {
      return current;
    },
    async update(_id: string, patch: OrderPatch, condition?: OrderUpdateCondition) {
      if (!current) return null;
      if (condition?.paymentStatus !== undefined && current.paymentStatus !== condition.paymentStatus) return null;
      if (condition?.paymentProofObjectKey !== undefined
        && (current.paymentProofObjectKey ?? null) !== condition.paymentProofObjectKey) return null;
      current = { ...current, ...patch };
      patches.push(patch);
      return current;
    },
  } as unknown as OrderRepository;
  return { repo, patches, read: () => current };
}

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

describe("PayMe payment proof", () => {
  it("stores a PNG screenshot and leaves the order awaiting confirmation", async () => {
    const { repo, patches, read } = memoryRepo(baseOrder({ paymentStatus: "unpaid" }));
    const stored: string[] = [];
    const result = await savePaymentProof(
      { ...DEMO_USERS.customer, source: "supabase" },
      orderId,
      { fileName: "payme.png", contentType: "image/png", bytes: png },
      null,
      {
        repo,
        store: async (input) => {
          stored.push(input.objectKey);
          return { ok: true };
        },
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.order.paymentStatus).toBe("awaiting_payme");
    expect(result.order.paymentProofFileName).toBe("payme.png");
    expect(stored[0]).toContain(`${orderId}-payment-`);
    expect(patches).toHaveLength(1);
    expect(read()?.paymentStatus).toBe("awaiting_payme");
  });

  it.each(["paid", "cancelled", "demo"] as const)("refuses a screenshot for %s", async (paymentStatus) => {
    const { repo } = memoryRepo(baseOrder({ paymentStatus }));
    const result = await savePaymentProof(
      { ...DEMO_USERS.customer, source: "supabase" },
      orderId,
      { fileName: "payme.png", contentType: "image/png", bytes: png },
      null,
      { repo, store: async () => ({ ok: true }) },
    );
    expect(result).toMatchObject({ ok: false, status: 409 });
  });

  it("refuses a file that is not a PNG or JPG", async () => {
    const { repo } = memoryRepo(baseOrder());
    const result = await savePaymentProof(
      { ...DEMO_USERS.customer, source: "supabase" },
      orderId,
      { fileName: "payme.pdf", contentType: "application/pdf", bytes: png },
      null,
      { repo, store: async () => ({ ok: true }) },
    );
    expect(result).toMatchObject({ ok: false, status: 400, error: "付款截圖只接受 PNG 或 JPG。" });
  });

  it("keeps the reviewed screenshot intact if payment is confirmed during replacement", async () => {
    const original = paymentProofObjectKey(DEMO_USERS.customer.id, orderId, "payme.png");
    const { repo, read } = memoryRepo(baseOrder({ paymentProofObjectKey: original, paymentProofFileName: "payme.png" }));
    const result = await savePaymentProof(
      { ...DEMO_USERS.customer, source: "supabase" },
      orderId,
      { fileName: "payme.png", contentType: "image/png", bytes: png },
      null,
      { repo, store: async ({ objectKey }) => {
        expect(objectKey).not.toBe(original);
        await repo.update(orderId, { paymentStatus: "paid" });
        return { ok: true };
      } },
    );
    expect(result).toMatchObject({ status: 409 });
    expect(read()).toMatchObject({ paymentStatus: "paid", paymentProofObjectKey: original });
  });

  it("lets the order owner read the stored screenshot", async () => {
    const { repo } = memoryRepo(
      baseOrder({ paymentProofObjectKey: "orders/member/proof.png", paymentProofFileName: "payme.png" }),
    );
    const result = await readPaymentProof(
      { ...DEMO_USERS.customer, source: "supabase" },
      orderId,
      null,
      { repo, read: async () => ({ bytes: png, contentType: "image/png" }) },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.fileName).toBe("payme.png");
  });
});
