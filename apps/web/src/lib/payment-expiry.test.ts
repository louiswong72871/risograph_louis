import { describe, expect, it } from "vitest";

import {
  canStartPayment,
  ensurePaymentExpiry,
  shouldAutoCancelPayment,
  UNPAID_PAYMENT_TIMEOUT_MS,
} from "@/lib/payment-expiry";
import { canMarkPaidFrom, isRealizedPayment, isUnsettledPayment } from "@/lib/profit";
import { decideStripeFulfillment, factsFromStripeEvent, fulfillStripeEvent, type FulfillmentRepository } from "@/lib/fulfillment";
import type { Order } from "@/lib/types";

const baseOrder: Order = {
  id: "11111111-1111-4111-8111-111111111111",
  orderYear: 2026,
  orderSeq: 1,
  userId: "user_1",
  customerEmail: "a@example.com",
  customerName: "A",
  paperSize: "A4",
  widthMm: null,
  heightMm: null,
  inkColorCount: 1,
  inkColorIds: ["black"],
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
  createdAt: "2026-12-05T10:00:00.000Z",
  updatedAt: "2026-12-05T10:00:00.000Z",
};

describe("unpaid order auto-cancel eligibility", () => {
  it("cancels unpaid pending orders after 30 minutes from created_at", () => {
    const now = Date.parse("2026-12-05T10:30:00.000Z");
    expect(shouldAutoCancelPayment(baseOrder, now)).toBe(true);
    expect(shouldAutoCancelPayment(baseOrder, now - 1)).toBe(false);
  });

  it("does not cancel awaiting_payme, paid, demo, printing, or completed", () => {
    const now = Date.parse("2026-12-05T12:00:00.000Z");
    expect(shouldAutoCancelPayment({ ...baseOrder, paymentStatus: "awaiting_payme" }, now)).toBe(false);
    expect(shouldAutoCancelPayment({ ...baseOrder, paymentStatus: "paid" }, now)).toBe(false);
    expect(shouldAutoCancelPayment({ ...baseOrder, paymentStatus: "demo" }, now)).toBe(false);
    expect(shouldAutoCancelPayment({ ...baseOrder, status: "printing" }, now)).toBe(false);
    expect(shouldAutoCancelPayment({ ...baseOrder, status: "completed" }, now)).toBe(false);
  });

  it("keeps the timer on created_at when PayMe is rejected back to unpaid", () => {
    const createdAt = "2026-12-05T10:00:00.000Z";
    const rejectedAt = "2026-12-05T10:25:00.000Z";
    const order = {
      ...baseOrder,
      createdAt,
      updatedAt: rejectedAt,
      paymentStatus: "unpaid" as const,
    };
    // 29 minutes after create — still open even though reject was recent
    expect(shouldAutoCancelPayment(order, Date.parse(createdAt) + UNPAID_PAYMENT_TIMEOUT_MS - 60_000)).toBe(
      false,
    );
    // 30 minutes after create — cancels; reject did not reset the clock
    expect(shouldAutoCancelPayment(order, Date.parse(createdAt) + UNPAID_PAYMENT_TIMEOUT_MS)).toBe(true);
  });
});

describe("cancelled orders and payment", () => {
  it("refuses to start checkout again", () => {
    expect(canStartPayment("cancelled")).toBe(false);
    expect(canStartPayment("unpaid")).toBe(true);
    expect(canStartPayment("awaiting_payme")).toBe(true);
    expect(canStartPayment("paid")).toBe(false);
  });

  it("is not realized revenue and is not unsettled", () => {
    expect(isRealizedPayment("cancelled")).toBe(false);
    expect(isUnsettledPayment("cancelled")).toBe(false);
    expect(canMarkPaidFrom("cancelled")).toBe(true);
  });

  it("persists cancel on read when expired", async () => {
    let current: Order = { ...baseOrder };
    const repo = {
      async get(id: string) {
        return current.id === id ? { ...current } : null;
      },
      async markCancelledIfUnpaid(id: string) {
        if (current.id !== id || current.paymentStatus !== "unpaid" || current.status !== "pending") {
          return null;
        }
        current = { ...current, paymentStatus: "cancelled", updatedAt: "2026-12-05T10:31:00.000Z" };
        return { ...current };
      },
    };
    const result = await ensurePaymentExpiry(repo, current, Date.parse("2026-12-05T10:31:00.000Z"));
    expect(result.paymentStatus).toBe("cancelled");
    expect(current.paymentStatus).toBe("cancelled");
  });
});

describe("late Stripe paid webhook after auto-cancel", () => {
  it("still marks a cancelled order paid", async () => {
    const cancelled: Order = { ...baseOrder, paymentStatus: "cancelled" };
    let current = { ...cancelled };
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
        if (current.id !== id || !canMarkPaidFrom(current.paymentStatus)) return null;
        current = { ...current, paymentStatus: "paid", stripeSessionId: sessionId };
        return current;
      },
    };

    const event = {
      id: "evt_late",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_late",
          payment_status: "paid",
          amount_total: 29_000,
          client_reference_id: cancelled.id,
          metadata: { order_id: cancelled.id },
        },
      },
    };
    const facts = factsFromStripeEvent(event);
    expect(facts.ok).toBe(true);
    if (!facts.ok) return;
    expect(
      decideStripeFulfillment({ order: cancelled, alreadyProcessed: false, facts: facts.facts }),
    ).toMatchObject({ action: "fulfill" });

    const result = await fulfillStripeEvent(event, repo);
    expect(result.body.fulfilled).toBe(true);
    expect(result.notifyOrder?.paymentStatus).toBe("paid");
    expect(repo.paidCalls).toBe(1);
  });
});
