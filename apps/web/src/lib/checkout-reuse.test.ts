import { describe, expect, it } from "vitest";

import { decideCheckoutReuse } from "@/lib/checkout-reuse";

describe("checkout reuse", () => {
  it("reuses an open session, recreates an expired one, and waits when payment already completed", () => {
    expect(decideCheckoutReuse(null)).toEqual({ action: "create" });
    expect(decideCheckoutReuse({ status: "open", url: "https://checkout.stripe.com/c/pay/cs_1" })).toEqual({
      action: "reuse",
      url: "https://checkout.stripe.com/c/pay/cs_1",
    });
    expect(decideCheckoutReuse({ status: "open", url: null })).toEqual({ action: "wait" });
    expect(decideCheckoutReuse({ status: "expired", url: null })).toEqual({ action: "create" });
    expect(decideCheckoutReuse({ status: "complete", url: null })).toEqual({ action: "pending" });
    expect(decideCheckoutReuse({ status: "something-else", url: "https://checkout.stripe.com/c/pay/cs_1" })).toEqual({
      action: "wait",
    });
  });
});
