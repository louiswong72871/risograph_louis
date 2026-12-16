import { DemoOrderRepository } from "@/lib/demo-store";
import { integrationStatus } from "@/lib/env";
import { ensurePaymentExpiry, mapOrdersWithPaymentExpiry } from "@/lib/payment-expiry";
import { SupabaseOrderRepository } from "@/lib/supabase-orders";
import type { Order, OrderPatch, OrderUpdateCondition, Profile, Role } from "@/lib/types";

export type ProfileContactPatch = {
  displayName?: string;
  phone?: string | null;
  address?: string | null;
};

export type OrderRepository = {
  listForUser(userId: string): Promise<Order[]>;
  listAll(): Promise<Order[]>;
  get(id: string): Promise<Order | null>;
  insert(order: Order): Promise<Order>;
  update(id: string, patch: OrderPatch, condition?: OrderUpdateCondition): Promise<Order | null>;
  hasStripeEvent(eventId: string): Promise<boolean>;
  recordStripeEvent(eventId: string, orderId: string): Promise<void>;
  markPaidIfUnpaid(id: string, sessionId: string): Promise<Order | null>;
  markCancelledIfUnpaid(id: string): Promise<Order | null>;
  cancelExpiredUnpaid(now?: Date): Promise<number>;
  listProfiles(): Promise<Profile[]>;
  getProfile(id: string): Promise<Profile | null>;
  updateProfile(id: string, patch: ProfileContactPatch): Promise<Profile | null>;
  updateRole(id: string, role: Role): Promise<Profile | null>;
};

class ExpiringOrderRepository implements OrderRepository {
  constructor(private readonly inner: OrderRepository) {}

  async listForUser(userId: string): Promise<Order[]> {
    return mapOrdersWithPaymentExpiry(this.inner, await this.inner.listForUser(userId));
  }

  async listAll(): Promise<Order[]> {
    return mapOrdersWithPaymentExpiry(this.inner, await this.inner.listAll());
  }

  async get(id: string): Promise<Order | null> {
    const order = await this.inner.get(id);
    if (!order) return null;
    return ensurePaymentExpiry(this.inner, order);
  }

  insert(order: Order): Promise<Order> {
    return this.inner.insert(order);
  }

  update(id: string, patch: OrderPatch, condition?: OrderUpdateCondition): Promise<Order | null> {
    return this.inner.update(id, patch, condition);
  }

  hasStripeEvent(eventId: string): Promise<boolean> {
    return this.inner.hasStripeEvent(eventId);
  }

  recordStripeEvent(eventId: string, orderId: string): Promise<void> {
    return this.inner.recordStripeEvent(eventId, orderId);
  }

  markPaidIfUnpaid(id: string, sessionId: string): Promise<Order | null> {
    return this.inner.markPaidIfUnpaid(id, sessionId);
  }

  markCancelledIfUnpaid(id: string): Promise<Order | null> {
    return this.inner.markCancelledIfUnpaid(id);
  }

  cancelExpiredUnpaid(now?: Date): Promise<number> {
    return this.inner.cancelExpiredUnpaid(now);
  }

  listProfiles(): Promise<Profile[]> {
    return this.inner.listProfiles();
  }

  getProfile(id: string): Promise<Profile | null> {
    return this.inner.getProfile(id);
  }

  updateProfile(id: string, patch: ProfileContactPatch): Promise<Profile | null> {
    return this.inner.updateProfile(id, patch);
  }

  updateRole(id: string, role: Role): Promise<Profile | null> {
    return this.inner.updateRole(id, role);
  }
}

let demoRepository: DemoOrderRepository | null = null;

export function getOrderRepository(): OrderRepository {
  if (integrationStatus().demoMode) {
    demoRepository ??= new DemoOrderRepository();
    return new ExpiringOrderRepository(demoRepository);
  }
  return new ExpiringOrderRepository(new SupabaseOrderRepository());
}
