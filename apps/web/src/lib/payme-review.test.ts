import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import {
  adminPaymentFilterLabel,
  matchesOrderKeyword,
  matchesPaymentFilter,
  parseAdminPaymentFilter,
} from "@/lib/admin-orders";
import { requireAdmin } from "@/lib/auth";
import { reviewPaymePayment, updateOrder } from "@/lib/orders-service";
import type { OrderRepository } from "@/lib/orders-repo";
import { isRealizedPayment } from "@/lib/profit";
import { DEMO_USERS, type Order, type OrderPatch } from "@/lib/types";

const orderId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function baseOrder(patch: Partial<Order> = {}): Order {
  return {
    id: orderId,
    orderYear: 2026,
    orderSeq: 1,
    userId: DEMO_USERS.customer.id,
    customerEmail: "customer.demo@risograph.local",
    customerName: "示範顧客",
    paperSize: "A4",
    widthMm: null,
    heightMm: null,
    inkColorCount: 1,
    inkColorIds: ["black"],
    copyQuantity: 20,
    r2ObjectKey: null,
    fileName: "poster.pdf",
    status: "pending",
    paymentStatus: "awaiting_payme",
    stripeSessionId: null,
    revenueCents: 4870,
    inkCostCents: 200,
    paperCostCents: 300,
    otherCostCents: 0,
    createdAt: "2026-11-28T00:00:00.000Z",
    updatedAt: "2026-11-28T00:00:00.000Z",
    ...patch,
  };
}

function memoryRepo(seed: Order | null): { repo: OrderRepository; patches: OrderPatch[] } {
  let current = seed ? { ...seed } : null;
  const patches: OrderPatch[] = [];
  const repo: OrderRepository = {
    async listForUser() {
      return [];
    },
    async listAll() {
      return current ? [current] : [];
    },
    async get(id) {
      return current && current.id === id ? { ...current } : null;
    },
    async insert(next) {
      current = { ...next };
      return { ...current };
    },
    async update(id, patch) {
      if (!current || current.id !== id) return null;
      patches.push({ ...patch });
      current = { ...current, ...patch, updatedAt: "2026-11-29T12:00:00.000Z" };
      return { ...current };
    },
    async hasStripeEvent() {
      return false;
    },
    async recordStripeEvent() {},
    async claimOrderEmailEvent() {
      return true;
    },
    async markPaidIfUnpaid() {
      return null;
    },
    async markCancelledIfUnpaid() {
      return null;
    },
    async cancelExpiredUnpaid() {
      return 0;
    },
    async listProfiles() {
      return [];
    },
    async getProfile() {
      return null;
    },
    async updateProfile() {
      return null;
    },
    async updateRole() {
      return null;
    },
  };
  return { repo, patches };
}

describe("reviewPaymePayment", () => {
  it("confirms awaiting_payme to paid without changing revenue_cents", async () => {
    const { repo, patches } = memoryRepo(baseOrder());
    const result = await reviewPaymePayment(orderId, { paymentStatus: "paid", revenueCents: 1 }, repo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.order.paymentStatus).toBe("paid");
    expect(result.data.order.revenueCents).toBe(4870);
    expect(patches).toEqual([{ paymentStatus: "paid" }]);
    expect(isRealizedPayment(result.data.order.paymentStatus)).toBe(true);
  });

  it("returns awaiting_payme to unpaid without changing revenue_cents", async () => {
    const { repo, patches } = memoryRepo(baseOrder());
    const result = await reviewPaymePayment(orderId, { paymentStatus: "unpaid" }, repo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.order.paymentStatus).toBe("unpaid");
    expect(result.data.order.revenueCents).toBe(4870);
    expect(patches).toEqual([{ paymentStatus: "unpaid" }]);
    expect(isRealizedPayment(result.data.order.paymentStatus)).toBe(false);
  });

  it("rejects missing orders and disallowed transitions", async () => {
    const missing = await reviewPaymePayment(orderId, { paymentStatus: "paid" }, memoryRepo(null).repo);
    expect(missing).toEqual({ ok: false, status: 404, error: "找不到這張訂單。" });

    const invalid = await reviewPaymePayment(orderId, { paymentStatus: "demo" }, memoryRepo(baseOrder()).repo);
    expect(invalid).toEqual({ ok: false, status: 400, error: "只能把 PayMe 待確認改成已付款或未付款。" });

    const empty = await reviewPaymePayment(orderId, null, memoryRepo(baseOrder()).repo);
    expect(empty).toEqual({ ok: false, status: 400, error: "請提供要更新的欄位。" });

    for (const paymentStatus of ["paid", "unpaid", "demo"] as const) {
      const { repo, patches } = memoryRepo(baseOrder({ paymentStatus }));
      const result = await reviewPaymePayment(orderId, { paymentStatus: "paid" }, repo);
      expect(result).toEqual({
        ok: false,
        status: 409,
        error: "只有 PayMe 待確認的訂單可以在這裡改付款狀態。",
      });
      expect(patches).toEqual([]);
    }
  });
});

describe("updateOrder paymentStatus guard", () => {
  it("refuses paymentStatus on the general admin patch", async () => {
    const result = await updateOrder(orderId, { paymentStatus: "paid", revenueCents: 4870 });
    expect(result).toEqual({ ok: false, status: 400, error: "不能從這個接口改付款狀態。" });
  });
});

describe("requireAdmin for PayMe review", () => {
  it("rejects unauthenticated and customer callers, and admits demo admins", async () => {
    const anon = await requireAdmin(new NextRequest("http://127.0.0.1:43123/api/admin/orders/x/payment"));
    expect("response" in anon).toBe(true);
    if ("response" in anon) expect(anon.response.status).toBe(401);

    const customer = await requireAdmin(
      new NextRequest("http://127.0.0.1:43123/api/admin/orders/x/payment", {
        headers: { "x-demo-role": "customer" },
      }),
    );
    expect("response" in customer).toBe(true);
    if ("response" in customer) expect(customer.response.status).toBe(403);

    const admin = await requireAdmin(
      new NextRequest("http://127.0.0.1:43123/api/admin/orders/x/payment", {
        headers: { "x-demo-role": "admin" },
      }),
    );
    expect("actor" in admin).toBe(true);
    if ("actor" in admin) {
      expect(admin.actor.role).toBe("admin");
      expect(admin.actor.email).toBe(DEMO_USERS.admin.email);
    }
  });
});

describe("admin order list filters", () => {
  it("parses payment filters and matches keywords by name, email, filename, or id prefix", () => {
    expect(parseAdminPaymentFilter(null)).toBe("all");
    expect(parseAdminPaymentFilter("awaiting_payme")).toBe("awaiting_payme");
    expect(parseAdminPaymentFilter("cancelled")).toBe("cancelled");
    expect(adminPaymentFilterLabel("cancelled")).toBe("已取消");
    expect(matchesPaymentFilter("cancelled", "cancelled")).toBe(true);
    expect(matchesPaymentFilter("cancelled", "unpaid")).toBe(false);
    expect(adminPaymentFilterLabel("all")).toBe("全部");
    expect(adminPaymentFilterLabel("awaiting_payme")).toBe("PayMe 待確認");
    expect(matchesPaymentFilter("awaiting_payme", "all")).toBe(true);
    expect(matchesPaymentFilter("paid", "awaiting_payme")).toBe(false);
    expect(isRealizedPayment("awaiting_payme")).toBe(false);

    const order = baseOrder({ id: "abcdef12-3456-4aaa-8aaa-aaaaaaaaaaaa" });
    expect(matchesOrderKeyword(order, "")).toBe(true);
    expect(matchesOrderKeyword(order, "示範")).toBe(true);
    expect(matchesOrderKeyword(order, "CUSTOMER.DEMO")).toBe(true);
    expect(matchesOrderKeyword(order, "poster")).toBe(true);
    expect(matchesOrderKeyword(order, "abcdef12")).toBe(true);
    expect(matchesOrderKeyword(order, "Or-001")).toBe(true);
    expect(matchesOrderKeyword(order, "or-001")).toBe(true);
    expect(matchesOrderKeyword(order, "zzzz")).toBe(false);
  });
});
