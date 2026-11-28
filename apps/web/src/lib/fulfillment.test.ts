import { describe, expect, it } from "vitest";

import { decideStripeFulfillment, factsFromStripeEvent, fulfillStripeEvent, type FulfillmentRepository } from "@/lib/fulfillment";
import { isUnsettledPayment } from "@/lib/profit";
import type { Order } from "@/lib/types";

const order: Order = {
  id: "order_1",
  userId: "user_1",
  customerEmail: "a@example.com",
  customerName: "A",
  paperSize: "A4",
  inkColorCount: 1,
  copyQuantity: 20,
  r2ObjectKey: "orders/user_1/file.pdf",
  fileName: "file.pdf",
  status: "pending",
  paymentStatus: "unpaid",
  stripeSessionId: null,
  revenueCents: 29_000,
  inkCostCents: 2_800,
  paperCostCents: 4_500,
  otherCostCents: 0,
  createdAt: "2026-11-27T00:00:00.000Z",
  updatedAt: "2026-11-27T00:00:00.000Z",
};

function paidEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: "evt_1",
    type: "checkout.session.completed",
    data: {
      object: {
        id: "cs_1",
        payment_status: "paid",
        amount_total: 29_000,
        client_reference_id: "order_1",
        metadata: { order_id: "order_1" },
        ...overrides,
      },
    },
  };
}

describe("Stripe fulfillment decisions", () => {
  it("fulfills a paid session once and ignores the duplicate event", () => {
    const facts = factsFromStripeEvent(paidEvent());
    expect(facts.ok).toBe(true);
    if (!facts.ok) return;
    expect(decideStripeFulfillment({ order, alreadyProcessed: false, facts: facts.facts })).toMatchObject({
      action: "fulfill",
      orderId: "order_1",
      sessionId: "cs_1",
    });
    expect(decideStripeFulfillment({ order, alreadyProcessed: true, facts: facts.facts }).action).toBe("ignore");
  });

  it("does not fulfill unpaid, mismatched, or failed sessions", () => {
    const unpaid = factsFromStripeEvent(paidEvent({ payment_status: "unpaid" }));
    const mismatch = factsFromStripeEvent(paidEvent({ amount_total: 1 }));
    const failed = factsFromStripeEvent({ ...paidEvent(), type: "checkout.session.async_payment_failed" });
    const other = factsFromStripeEvent({ ...paidEvent(), type: "payment_intent.succeeded" });
    if (!unpaid.ok || !mismatch.ok || !failed.ok) throw new Error("expected session facts");
    expect(decideStripeFulfillment({ order, alreadyProcessed: false, facts: unpaid.facts })).toMatchObject({
      reason: "not_paid",
    });
    expect(decideStripeFulfillment({ order, alreadyProcessed: false, facts: mismatch.facts })).toMatchObject({
      reason: "amount_mismatch",
    });
    expect(decideStripeFulfillment({ order, alreadyProcessed: false, facts: failed.facts })).toMatchObject({
      reason: "payment_failed",
    });
    expect(other.ok).toBe(false);
    expect(
      decideStripeFulfillment({
        order: { ...order, paymentStatus: "paid" },
        alreadyProcessed: false,
        facts: (factsFromStripeEvent(paidEvent()) as { ok: true; facts: never }).facts,
      }),
    ).toMatchObject({ reason: "already_fulfilled" });
  });

  it("still fulfills a PayMe-pending order when Stripe reports the same amount as paid", async () => {
    const repo = memoryRepo({ ...order, paymentStatus: "awaiting_payme" });
    const result = await fulfillStripeEvent(paidEvent(), repo);
    expect(result.body.fulfilled).toBe(true);
    expect(result.notifyOrder?.paymentStatus).toBe("paid");
  });

  it("marks an order paid only on the first repository update", async () => {
    const repo = memoryRepo(order);
    const first = await fulfillStripeEvent(paidEvent(), repo);
    const second = await fulfillStripeEvent(paidEvent(), repo);
    expect(first.body.fulfilled).toBe(true);
    expect(first.notifyOrder?.paymentStatus).toBe("paid");
    expect(second.body.ignored).toBe("already_processed");
    expect(second.notifyOrder).toBeNull();
    expect(repo.paidCalls).toBe(1);
  });
});

function memoryRepo(initial: Order): FulfillmentRepository & { paidCalls: number } {
  let current = { ...initial };
  const events = new Set<string>();
  const repo: FulfillmentRepository & { paidCalls: number } = {
    paidCalls: 0,
    async get(id) {
      return current.id === id ? current : null;
    },
    async hasStripeEvent(eventId) {
      return events.has(eventId);
    },
    async recordStripeEvent(eventId) {
      events.add(eventId);
    },
    async markPaidIfUnpaid(id, sessionId) {
      repo.paidCalls += 1;
      if (current.id !== id || !isUnsettledPayment(current.paymentStatus)) return null;
      current = { ...current, paymentStatus: "paid", stripeSessionId: sessionId };
      return current;
    },
  };
  return repo;
}
