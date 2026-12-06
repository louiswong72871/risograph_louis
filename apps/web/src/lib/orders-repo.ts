import { DemoOrderRepository } from "@/lib/demo-store";
import { integrationStatus } from "@/lib/env";
import { SupabaseOrderRepository } from "@/lib/supabase-orders";
import type { OrderEmailKind } from "@/lib/order-email";
import type { Order, OrderPatch, Profile, Role } from "@/lib/types";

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
  update(id: string, patch: OrderPatch): Promise<Order | null>;
  hasStripeEvent(eventId: string): Promise<boolean>;
  recordStripeEvent(eventId: string, orderId: string): Promise<void>;
  /** Returns true the first time this order+kind is claimed; false if already recorded. */
  claimOrderEmailEvent(orderId: string, kind: OrderEmailKind): Promise<boolean>;
  markPaidIfUnpaid(id: string, sessionId: string): Promise<Order | null>;
  listProfiles(): Promise<Profile[]>;
  getProfile(id: string): Promise<Profile | null>;
  updateProfile(id: string, patch: ProfileContactPatch): Promise<Profile | null>;
  updateRole(id: string, role: Role): Promise<Profile | null>;
};

let demoRepository: DemoOrderRepository | null = null;

export function getOrderRepository(): OrderRepository {
  if (integrationStatus().demoMode) {
    demoRepository ??= new DemoOrderRepository();
    return demoRepository;
  }
  return new SupabaseOrderRepository();
}
