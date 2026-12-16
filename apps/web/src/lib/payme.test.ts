import { afterEach, describe, expect, it } from "vitest";

import { integrationStatus } from "@/lib/env";
import {
  checkoutDestination,
  customerOpenableCheckoutUrl,
  parseCheckoutMethod,
  paymeCheckoutPath,
  planPaymeCheckout,
  readPaymePaymentUrl,
} from "@/lib/payme";
import { isRealizedPayment, isUnsettledPayment, UNSETTLED_PAYMENT_STATUSES } from "@/lib/profit";
import { PAYMENT_STATUSES } from "@/lib/types";

const EXAMPLE_PAYMENT_PAGE = "https://example.com/studio-payment";

describe("PayMe payment URL", () => {
  const previous = process.env.PAYME_PAYMENT_URL;

  afterEach(() => {
    if (previous === undefined) delete process.env.PAYME_PAYMENT_URL;
    else process.env.PAYME_PAYMENT_URL = previous;
  });

  it("rejects blank, unsafe, and non-https values", () => {
    expect(readPaymePaymentUrl(undefined)).toBeNull();
    expect(readPaymePaymentUrl(null)).toBeNull();
    expect(readPaymePaymentUrl("")).toBeNull();
    expect(readPaymePaymentUrl("   ")).toBeNull();
    expect(readPaymePaymentUrl("http://example.com/studio-payment")).toBeNull();
    expect(readPaymePaymentUrl("javascript:alert(1)")).toBeNull();
    expect(readPaymePaymentUrl("https://user:pw@example.com/studio-payment")).toBeNull();
    expect(readPaymePaymentUrl(`${EXAMPLE_PAYMENT_PAGE}\nSet-Cookie: a=b`)).toBeNull();
  });

  it("accepts a plain https URL and keeps it out of public integration status", () => {
    expect(readPaymePaymentUrl(`  ${EXAMPLE_PAYMENT_PAGE}  `)).toBe(new URL(EXAMPLE_PAYMENT_PAGE).toString());
    process.env.PAYME_PAYMENT_URL = "   ";
    expect(integrationStatus().payme).toBe(false);
    process.env.PAYME_PAYMENT_URL = EXAMPLE_PAYMENT_PAGE;
    const status = integrationStatus();
    expect(status.payme).toBe(true);
    expect(JSON.stringify(status)).not.toContain("example.com");
    expect(JSON.stringify(status)).not.toContain("PAYME_PAYMENT_URL");
  });
});

describe("PayMe checkout plan", () => {
  it("does not settle an order when the link is missing", () => {
    expect(planPaymeCheckout({ configured: false, paymentStatus: "unpaid" })).toEqual({
      action: "unavailable",
    });
    expect(planPaymeCheckout({ configured: false, paymentStatus: "awaiting_payme" })).toEqual({
      action: "unavailable",
    });
  });

  it("marks a new order awaiting confirmation and only returns the app redirect path", () => {
    expect(planPaymeCheckout({ configured: true, paymentStatus: "unpaid" })).toEqual({
      action: "redirect",
      markAwaiting: true,
    });
    expect(planPaymeCheckout({ configured: true, paymentStatus: "awaiting_payme" })).toEqual({
      action: "redirect",
      markAwaiting: false,
    });
    expect(planPaymeCheckout({ configured: true, paymentStatus: "paid" })).toEqual({ action: "settled" });
    expect(planPaymeCheckout({ configured: true, paymentStatus: "demo" })).toEqual({ action: "settled" });
    const path = paymeCheckoutPath("order/1");
    expect(path).toBe("/api/checkout/payme?orderId=order%2F1");
    expect(path.startsWith("/api/checkout/payme?")).toBe(true);
  });

  it("defaults checkout to Stripe and rejects unknown methods", () => {
    expect(parseCheckoutMethod(undefined)).toBe("stripe");
    expect(parseCheckoutMethod("stripe")).toBe("stripe");
    expect(parseCheckoutMethod("payme")).toBe("payme");
    expect(parseCheckoutMethod("card")).toBeNull();
  });

  it("keeps PayMe confirmation out of realized revenue", () => {
    expect(isRealizedPayment("awaiting_payme")).toBe(false);
    expect(isUnsettledPayment("awaiting_payme")).toBe(true);
    expect(isUnsettledPayment("paid")).toBe(false);
    expect(isRealizedPayment("cancelled")).toBe(false);
    expect(isUnsettledPayment("cancelled")).toBe(false);
    for (const status of PAYMENT_STATUSES) {
      expect((UNSETTLED_PAYMENT_STATUSES as readonly string[]).includes(status)).toBe(
        isUnsettledPayment(status),
      );
      if (status === "cancelled") {
        expect(isRealizedPayment(status)).toBe(false);
        expect(isUnsettledPayment(status)).toBe(false);
      } else {
        expect(isRealizedPayment(status)).toBe(!isUnsettledPayment(status));
      }
    }
  });

  it("does not redirect checkout for a cancelled order", () => {
    expect(planPaymeCheckout({ configured: true, paymentStatus: "cancelled" })).toEqual({
      action: "cancelled",
    });
  });
});

describe("customer-openable checkout URL", () => {
  it("accepts absolute Stripe or https payment pages and rejects website-relative paths", () => {
    expect(customerOpenableCheckoutUrl("https://checkout.stripe.com/c/pay/cs_test_123")).toBe(
      "https://checkout.stripe.com/c/pay/cs_test_123",
    );
    expect(customerOpenableCheckoutUrl("  https://example.com/studio-payment  ")).toBe(
      "https://example.com/studio-payment",
    );
    expect(customerOpenableCheckoutUrl("/api/checkout/payme?orderId=abc")).toBeNull();
    expect(customerOpenableCheckoutUrl("payme-setup")).toBeNull();
    expect(customerOpenableCheckoutUrl("javascript:alert(1)")).toBeNull();
    expect(customerOpenableCheckoutUrl(null)).toBeNull();
  });

  it("opens the payment page directly and keeps the website path as a fallback", () => {
    expect(
      checkoutDestination({
        openUrl: "https://example.com/studio-payment",
        url: "/api/checkout/payme?orderId=abc",
      }),
    ).toBe("https://example.com/studio-payment");
    expect(checkoutDestination({ url: "https://checkout.stripe.com/c/pay/cs_test_123" })).toBe(
      "https://checkout.stripe.com/c/pay/cs_test_123",
    );
    expect(checkoutDestination({ url: "/api/checkout/payme?orderId=abc" })).toBe(
      "/api/checkout/payme?orderId=abc",
    );
    expect(checkoutDestination({ url: "javascript:alert(1)" })).toBeNull();
  });

  it("keeps the website PayMe path separate from the openable payment URL", () => {
    const path = paymeCheckoutPath("11111111-1111-4111-8111-111111111111");
    expect(path).toBe("/api/checkout/payme?orderId=11111111-1111-4111-8111-111111111111");
    expect(customerOpenableCheckoutUrl(path)).toBeNull();
    expect(customerOpenableCheckoutUrl(readPaymePaymentUrl("https://example.com/studio-payment"))).toBe(
      "https://example.com/studio-payment",
    );
  });
});
