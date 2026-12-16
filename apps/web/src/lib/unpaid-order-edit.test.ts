import { describe, expect, it } from "vitest";

import {
  canCustomerEditUnpaidOrder,
  customerEditBlockedReason,
  resolveFulfillmentEdit,
} from "@/lib/unpaid-order-edit";
import type { Order } from "@/lib/types";

const baseOrder = {
  createdAt: "2026-12-05T09:09:00.000Z", // Sat 17:09 HK
  fulfillAt: "2026-12-12T09:09:00.000Z", // one week later
  fulfillmentMethod: "mail" as const,
  fulfillAddress: "旺角道 1 號",
  paymentStatus: "unpaid" as const,
  status: "pending" as const,
};

describe("canCustomerEditUnpaidOrder", () => {
  it("allows only unpaid + pending", () => {
    expect(canCustomerEditUnpaidOrder(baseOrder)).toBe(true);
    expect(canCustomerEditUnpaidOrder({ ...baseOrder, paymentStatus: "paid" })).toBe(false);
    expect(canCustomerEditUnpaidOrder({ ...baseOrder, paymentStatus: "cancelled" })).toBe(false);
    expect(canCustomerEditUnpaidOrder({ ...baseOrder, paymentStatus: "awaiting_payme" })).toBe(false);
    expect(canCustomerEditUnpaidOrder({ ...baseOrder, paymentStatus: "demo" })).toBe(false);
    expect(canCustomerEditUnpaidOrder({ ...baseOrder, status: "printing" })).toBe(false);
    expect(canCustomerEditUnpaidOrder({ ...baseOrder, status: "completed" })).toBe(false);
  });

  it("explains why cancel/change is blocked", () => {
    expect(customerEditBlockedReason({ paymentStatus: "cancelled", status: "pending" })).toBe(
      "這張訂單已取消。",
    );
    expect(customerEditBlockedReason({ paymentStatus: "paid", status: "pending" })).toMatch(/付款/);
    expect(customerEditBlockedReason({ paymentStatus: "unpaid", status: "printing" })).toMatch(/印製/);
    expect(customerEditBlockedReason(baseOrder)).toBeNull();
  });
});

describe("resolveFulfillmentEdit", () => {
  const now = new Date("2026-12-06T01:00:00.000Z"); // Sun after order

  it("keeps mail send-out when staying on mail and only changing address", () => {
    const result = resolveFulfillmentEdit({
      order: baseOrder,
      method: "mail",
      address: "九龍塘 2 號",
      now,
    });
    expect(result).toEqual({
      ok: true,
      method: "mail",
      address: "九龍塘 2 號",
      fulfillAt: "2026-12-12T09:09:00.000Z",
    });
  });

  it("sets send-out to one week after original createdAt when switching to mail", () => {
    const result = resolveFulfillmentEdit({
      order: {
        ...baseOrder,
        fulfillmentMethod: "pickup",
        fulfillAddress: null,
        fulfillAt: "2026-12-11T09:09:00.000Z",
      },
      method: "mail",
      address: "沙田 3 號",
      now,
    });
    expect(result).toEqual({
      ok: true,
      method: "mail",
      address: "沙田 3 號",
      fulfillAt: "2026-12-12T09:09:00.000Z",
    });
  });

  it("requires a time from original createdAt when switching to pickup/meetup", () => {
    const tooEarly = resolveFulfillmentEdit({
      order: baseOrder,
      method: "pickup",
      fulfillAt: "2026-12-09T17:09",
      now,
    });
    expect(tooEarly).toEqual({
      ok: false,
      error: "交收時間須至少在 5 個工作天之後。",
    });

    const ok = resolveFulfillmentEdit({
      order: baseOrder,
      method: "meetup",
      address: "尖沙咀 4 號",
      fulfillAt: "2026-12-11T17:09",
      now,
    });
    expect(ok).toEqual({
      ok: true,
      method: "meetup",
      address: "尖沙咀 4 號",
      fulfillAt: "2026-12-11T09:09:00.000Z",
    });
  });

  it("requires address for meetup and mail", () => {
    expect(
      resolveFulfillmentEdit({
        order: baseOrder,
        method: "meetup",
        address: "",
        fulfillAt: "2026-12-11T17:09",
        now,
      }).ok,
    ).toBe(false);
    expect(
      resolveFulfillmentEdit({
        order: baseOrder,
        method: "mail",
        address: "   ",
        now,
      }).ok,
    ).toBe(false);
  });
});

describe("cancel eligibility mirrors edit gate", () => {
  it("treats a paid order as not cancellable by the customer", () => {
    const paid: Pick<Order, "paymentStatus" | "status"> = { paymentStatus: "paid", status: "pending" };
    expect(canCustomerEditUnpaidOrder(paid)).toBe(false);
    expect(customerEditBlockedReason(paid)).not.toBeNull();
  });
});
