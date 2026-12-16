import { describe, expect, it } from "vitest";

import { PAYMENT_POLL_INTERVAL_MS, PAYMENT_POLL_LIMIT_MS, shouldPollPayment } from "@/lib/payment-poll";

describe("payment poll", () => {
  it("keeps reading while a Stripe return is awaiting confirmation", () => {
    expect(PAYMENT_POLL_INTERVAL_MS).toBeGreaterThanOrEqual(2_000);
    expect(
      shouldPollPayment({ checkout: "success", paymentStatus: "unpaid", elapsedMs: 0 }),
    ).toBe(true);
    expect(
      shouldPollPayment({ checkout: "success", paymentStatus: "awaiting_payme", elapsedMs: 0 }),
    ).toBe(true);
    expect(
      shouldPollPayment({
        checkout: "success",
        paymentStatus: "unpaid",
        elapsedMs: PAYMENT_POLL_LIMIT_MS - 1,
      }),
    ).toBe(true);
    expect(
      shouldPollPayment({ checkout: "success", paymentStatus: "paid", elapsedMs: 0 }),
    ).toBe(false);
    expect(
      shouldPollPayment({ checkout: "success", paymentStatus: "demo", elapsedMs: 0 }),
    ).toBe(false);
    expect(
      shouldPollPayment({
        checkout: "success",
        paymentStatus: "unpaid",
        elapsedMs: PAYMENT_POLL_LIMIT_MS,
      }),
    ).toBe(false);
    expect(
      shouldPollPayment({ checkout: "cancel", paymentStatus: "unpaid", elapsedMs: 0 }),
    ).toBe(false);
  });
});
