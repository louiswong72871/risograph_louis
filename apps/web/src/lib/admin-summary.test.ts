import { describe, expect, it } from "vitest";

import { ALL_TIME, parseSummaryFilter, selectSummaryOrders } from "@/lib/admin-summary";
import type { Order } from "@/lib/types";

function order(patch: Partial<Order> & Pick<Order, "id" | "paymentStatus" | "createdAt">): Order {
  return {
    orderYear: 2026,
    orderSeq: 1,
    userId: "11111111-1111-4111-8111-111111111111",
    customerEmail: "a@example.com",
    customerName: "A",
    paperSize: "A4",
    widthMm: null,
    heightMm: null,
    inkColorCount: 1,
    inkColorIds: ["black"],
    copyQuantity: 20,
    r2ObjectKey: null,
    fileName: "file.pdf",
    status: "pending",
    stripeSessionId: null,
    revenueCents: 29_000,
    inkCostCents: 0,
    paperCostCents: 0,
    otherCostCents: 0,
    updatedAt: patch.createdAt,
    ...patch,
  };
}

const ids = (orders: Order[]) => orders.map((item) => item.id).sort();

describe("selectSummaryOrders", () => {
  const lateUtc = order({ id: "late-utc", paymentStatus: "paid", createdAt: "2026-11-27T16:30:00.000Z" });

  it("buckets createdAt by the Hong Kong calendar day", () => {
    const hkDay = selectSummaryOrders([lateUtc], { from: "2026-11-28", to: "2026-11-28", excludeDemo: false });
    expect(ids(hkDay.realized)).toEqual(["late-utc"]);
    expect(ids(hkDay.inWindow)).toEqual(["late-utc"]);

    const utcDay = selectSummaryOrders([lateUtc], { from: "2026-11-27", to: "2026-11-27", excludeDemo: false });
    expect(utcDay.realized).toEqual([]);
    expect(utcDay.inWindow).toEqual([]);
  });

  it("drops demo and keeps paid when excludeDemo is set", () => {
    const orders = [
      order({ id: "paid", paymentStatus: "paid", createdAt: "2026-11-28T02:00:00.000Z" }),
      order({ id: "demo", paymentStatus: "demo", createdAt: "2026-11-28T03:00:00.000Z" }),
    ];
    expect(ids(selectSummaryOrders(orders, ALL_TIME).realized)).toEqual(["demo", "paid"]);
    expect(ids(selectSummaryOrders(orders, { ...ALL_TIME, excludeDemo: true }).realized)).toEqual(["paid"]);
  });

  it("never counts unpaid as realized but keeps it in the date window", () => {
    const orders = [
      order({ id: "unpaid", paymentStatus: "unpaid", createdAt: "2026-11-28T02:00:00.000Z" }),
      order({ id: "paid", paymentStatus: "paid", createdAt: "2026-11-28T03:00:00.000Z" }),
    ];
    for (const excludeDemo of [false, true]) {
      const selected = selectSummaryOrders(orders, { from: "2026-11-28", to: "2026-11-28", excludeDemo });
      expect(ids(selected.realized)).toEqual(["paid"]);
      expect(ids(selected.inWindow)).toEqual(["paid", "unpaid"]);
    }
  });
});

describe("parseSummaryFilter", () => {
  it("defaults to every realized order with no date cut", () => {
    expect(parseSummaryFilter(new URLSearchParams())).toEqual({ ok: true, value: ALL_TIME });
  });

  it("rejects malformed or impossible dates", () => {
    for (const query of ["from=2026-13-01", "to=2026-02-30", "from=28-11-2026", "from=2026-11-29&to=2026-11-28"]) {
      expect(parseSummaryFilter(new URLSearchParams(query)).ok).toBe(false);
    }
  });
});
