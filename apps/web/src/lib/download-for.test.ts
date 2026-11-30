import { describe, expect, it } from "vitest";

import { downloadFor } from "@/lib/orders-service";
import type { OrderRepository } from "@/lib/orders-repo";
import type { Actor, Order } from "@/lib/types";

const actor: Actor = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "a@example.com",
  displayName: "A",
  role: "customer",
  source: "supabase",
};

const order: Order = {
  id: "22222222-2222-4222-8222-222222222222",
  userId: actor.id,
  customerEmail: actor.email,
  customerName: actor.displayName,
  paperSize: "A4",
  widthMm: null,
  heightMm: null,
  inkColorCount: 1,
  inkColorIds: ["black"],
  copyQuantity: 20,
  r2ObjectKey: "orders/33333333-3333-4333-8333-333333333333/file.pdf",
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

function repo(found: Order | null): OrderRepository {
  return {
    async listForUser() {
      return [];
    },
    async listAll() {
      return [];
    },
    async get() {
      return found;
    },
    async insert(next) {
      return next;
    },
    async update() {
      return null;
    },
    async hasStripeEvent() {
      return false;
    },
    async recordStripeEvent() {},
    async markPaidIfUnpaid() {
      return null;
    },
    async listProfiles() {
      return [];
    },
    async updateRole() {
      return null;
    },
  };
}

describe("order file download", () => {
  it("does not sign a key that belongs to another user", async () => {
    const result = await downloadFor(actor, order.id, repo(order));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.status).toBe(404);
  });
});
