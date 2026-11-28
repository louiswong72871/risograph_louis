import Stripe from "stripe";
import { describe, expect, it } from "vitest";

import { factsFromStripeEvent } from "@/lib/fulfillment";

const secret = "whsec_test_placeholder";

describe("Stripe webhook signatures", () => {
  it("accepts a signed raw body and rejects a tampered signature", () => {
    const stripe = new Stripe("sk_test_placeholder");
    const payload = JSON.stringify({
      id: "evt_test_1",
      object: "event",
      type: "checkout.session.async_payment_succeeded",
      data: {
        object: {
          id: "cs_test_1",
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 29_000,
          metadata: { order_id: "order_1" },
        },
      },
    });
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    const event = stripe.webhooks.constructEvent(payload, header, secret);
    const facts = factsFromStripeEvent(event);
    expect(facts.ok).toBe(true);
    if (!facts.ok) return;
    expect(facts.facts).toMatchObject({
      eventId: "evt_test_1",
      eventType: "checkout.session.async_payment_succeeded",
      sessionId: "cs_test_1",
      orderId: "order_1",
      paymentStatus: "paid",
      amountTotal: 29_000,
    });
    expect(() => stripe.webhooks.constructEvent(payload, "t=1,v1=deadbeef", secret)).toThrow();
  });
});
