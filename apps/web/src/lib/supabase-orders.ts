import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { integrationStatus } from "@/lib/env";
import { unpaidCancelCutoffIso } from "@/lib/payment-expiry";
import { PAYMENT_STATUSES_MARKABLE_PAID } from "@/lib/profit";
import { readInkColorIds, type InkColorId } from "@/lib/ink-colors";
import { normalizeInkPlates } from "@/lib/order-plates";
import type { CostSource, FulfillmentMethod, InkColorCount, Order, OrderInkPlate, OrderPatch, OrderUpdateCondition, PaperSize, PaymentStatus, PrintStatus, Profile, Role } from "@/lib/types";

type ProfileRow = {
  email: string | null;
  display_name: string | null;
  role: Role;
  phone: string | null;
  address: string | null;
};

type OrderRow = {
  id: string;
  order_year: number;
  order_seq: number;
  user_id: string | null;
  paper_size: PaperSize;
  width_mm: number | null;
  height_mm: number | null;
  ink_color_count: number;
  copy_quantity: number;
  r2_object_key: string | null;
  file_name: string | null;
  status: PrintStatus;
  payment_status: PaymentStatus;
  stripe_session_id: string | null;
  revenue_cents: number;
  ink_cost_cents: number;
  paper_cost_cents: number;
  other_cost_cents: number;
  ink_cost_source?: CostSource | null;
  paper_cost_source?: CostSource | null;
  created_at: string;
  updated_at: string;
  guest_name: string | null;
  guest_email: string | null;
  contact_email?: string | null;
  guest_phone: string | null;
  guest_access_token_hash: string | null;
  fulfillment_method: FulfillmentMethod | null;
  fulfill_address: string | null;
  fulfill_at: string | null;
  payment_proof_object_key: string | null;
  payment_proof_file_name: string | null;
  rs_profiles: ProfileRow | ProfileRow[] | null;
};

// Map only known fields. Selecting the row also works before the optional contact column is migrated.
const ORDER_COLUMNS = "*, rs_profiles(email, display_name, role, phone, address)";

const PROFILE_COLUMNS = "id, email, display_name, role, phone, address";

let client: SupabaseClient | null = null;

function serviceClient(): SupabaseClient {
  const status = integrationStatus();
  if (!status.supabaseUrl || !status.serviceRoleKey) {
    throw new Error("Supabase service role is not configured.");
  }
  if (!client) {
    client = createClient(status.supabaseUrl, status.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return client;
}

export class SupabaseOrderRepository {
  listForUser(userId: string): Promise<Order[]> {
    return this.query(userId);
  }

  listAll(): Promise<Order[]> {
    return this.query();
  }

  async get(id: string): Promise<Order | null> {
    const { data, error } = await serviceClient()
      .from("rs_orders")
      .select(ORDER_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const [order] = await attachInkColors([mapOrder(data as unknown as OrderRow)]);
    return order ?? null;
  }

  async insert(order: Order): Promise<Order> {
    const guest = order.userId == null;
    const { error } = await serviceClient().from("rs_orders").insert({
      id: order.id,
      user_id: order.userId,
      paper_size: order.paperSize,
      width_mm: order.widthMm,
      height_mm: order.heightMm,
      ink_color_count: order.inkColorCount,
      copy_quantity: order.copyQuantity,
      r2_object_key: order.r2ObjectKey,
      file_name: order.fileName,
      status: "pending",
      payment_status: "unpaid",
      stripe_session_id: null,
      revenue_cents: order.revenueCents,
      ink_cost_cents: order.inkCostCents,
      paper_cost_cents: order.paperCostCents,
      other_cost_cents: order.otherCostCents,
      ink_cost_source: order.inkCostSource ?? "pending",
      paper_cost_source: order.paperCostSource ?? "pending",
      guest_name: guest ? order.customerName : null,
      guest_email: guest ? order.customerEmail : null,
      guest_phone: guest ? (order.customerPhone ?? null) : null,
      guest_access_token_hash: guest ? (order.guestAccessTokenHash ?? null) : null,
      fulfillment_method: order.fulfillmentMethod ?? null,
      fulfill_address: order.fulfillAddress ?? null,
      fulfill_at: order.fulfillAt ?? null,
    });
    if (error) {
      if (error.code !== "23505") throw new Error(error.message);
      const existing = await this.get(order.id);
      if (!existing || existing.userId !== order.userId || existing.r2ObjectKey !== order.r2ObjectKey) {
        throw new Error(error.message);
      }
    }
    await insertOrderInkColors(serviceClient(), order.id, order.inkColorIds ?? [], order.inkPlates ?? []);
    const stored = await this.get(order.id);
    if (!stored) throw new Error("寫入訂單後讀不到資料。");
    if (order.inkPlates?.some((plate, index) => stored.inkPlates?.[index]?.colorId !== plate.colorId
      || stored.inkPlates?.[index]?.r2ObjectKey !== plate.r2ObjectKey)) throw new Error("未能確認訂單的分色稿件。");
    return stored;
  }

  async update(id: string, patch: OrderPatch, condition?: OrderUpdateCondition): Promise<Order | null> {
    const row: Record<string, string | number | null> = {
      updated_at: new Date().toISOString(),
    };
    if (patch.contactEmail !== undefined) row.contact_email = patch.contactEmail;
    if (patch.status) row.status = patch.status;
    if (patch.paymentStatus) row.payment_status = patch.paymentStatus;
    if (patch.stripeSessionId !== undefined) row.stripe_session_id = patch.stripeSessionId;
    if (patch.revenueCents !== undefined) row.revenue_cents = patch.revenueCents;
    if (patch.inkCostCents !== undefined) row.ink_cost_cents = patch.inkCostCents;
    if (patch.paperCostCents !== undefined) row.paper_cost_cents = patch.paperCostCents;
    if (patch.otherCostCents !== undefined) row.other_cost_cents = patch.otherCostCents;
    if (patch.inkCostSource !== undefined) row.ink_cost_source = patch.inkCostSource;
    if (patch.paperCostSource !== undefined) row.paper_cost_source = patch.paperCostSource;
    if (patch.fulfillmentMethod !== undefined) row.fulfillment_method = patch.fulfillmentMethod;
    if (patch.fulfillAddress !== undefined) row.fulfill_address = patch.fulfillAddress;
    if (patch.fulfillAt !== undefined) row.fulfill_at = patch.fulfillAt;
    if (patch.paymentProofObjectKey !== undefined) row.payment_proof_object_key = patch.paymentProofObjectKey;
    if (patch.paymentProofFileName !== undefined) row.payment_proof_file_name = patch.paymentProofFileName;
    const query = serviceClient().from("rs_orders").update(row).eq("id", id);
    if (condition?.paymentStatus !== undefined) query.eq("payment_status", condition.paymentStatus);
    if (condition?.status !== undefined) query.eq("status", condition.status);
    if (condition?.paymentProofObjectKey === null) query.is("payment_proof_object_key", null);
    else if (condition?.paymentProofObjectKey !== undefined) {
      query.eq("payment_proof_object_key", condition.paymentProofObjectKey);
    }
    const { data, error } = await query.select("id").maybeSingle();
    if (error) {
      if (patch.contactEmail !== undefined && (error.code === "PGRST204" || error.code === "42703")) {
        throw new Error("訂單聯絡電郵欄位尚未在 Supabase 啟用。");
      }
      throw new Error(error.message);
    }
    return data ? this.get(id) : null;
  }

  async hasStripeEvent(eventId: string): Promise<boolean> {
    const { data, error } = await serviceClient()
      .from("rs_stripe_events")
      .select("id")
      .eq("id", eventId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return Boolean(data);
  }

  async recordStripeEvent(eventId: string, orderId: string): Promise<void> {
    const { error } = await serviceClient().from("rs_stripe_events").insert({
      id: eventId,
      order_id: orderId,
    });
    if (error && error.code !== "23505") throw new Error(error.message);
  }

  async markPaidIfUnpaid(id: string, sessionId: string): Promise<Order | null> {
    const { data, error } = await serviceClient()
      .from("rs_orders")
      .update({
        payment_status: "paid",
        stripe_session_id: sessionId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .in("payment_status", [...PAYMENT_STATUSES_MARKABLE_PAID])
      .select("id");
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return null;
    return this.get(id);
  }

  async markCancelledIfUnpaid(id: string): Promise<Order | null> {
    const { data, error } = await serviceClient()
      .from("rs_orders")
      .update({
        payment_status: "cancelled",
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("payment_status", "unpaid")
      .eq("status", "pending")
      .select("id");
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return null;
    return this.get(id);
  }

  async cancelExpiredUnpaid(now: Date = new Date()): Promise<number> {
    const cutoff = unpaidCancelCutoffIso(now);
    const { data, error } = await serviceClient()
      .from("rs_orders")
      .update({
        payment_status: "cancelled",
        updated_at: now.toISOString(),
      })
      .eq("payment_status", "unpaid")
      .eq("status", "pending")
      .lte("created_at", cutoff)
      .select("id");
    if (error) throw new Error(error.message);
    return data?.length ?? 0;
  }

  async listProfiles(): Promise<Profile[]> {
    const { data, error } = await serviceClient()
      .from("rs_profiles")
      .select(PROFILE_COLUMNS)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    return (data ?? []).map(mapProfile);
  }

  async getProfile(id: string): Promise<Profile | null> {
    const { data, error } = await serviceClient()
      .from("rs_profiles")
      .select(PROFILE_COLUMNS)
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapProfile(data) : null;
  }

  async updateProfile(
    id: string,
    patch: { displayName?: string; phone?: string | null; address?: string | null },
  ): Promise<Profile | null> {
    const row: Record<string, string | null> = {};
    if (patch.displayName !== undefined) row.display_name = patch.displayName;
    if (patch.phone !== undefined) row.phone = patch.phone;
    if (patch.address !== undefined) row.address = patch.address;
    if (Object.keys(row).length === 0) return this.getProfile(id);
    const { data, error } = await serviceClient()
      .from("rs_profiles")
      .update(row)
      .eq("id", id)
      .select(PROFILE_COLUMNS)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapProfile(data) : null;
  }

  async updateRole(id: string, role: Role): Promise<Profile | null> {
    const { data, error } = await serviceClient()
      .from("rs_profiles")
      .update({ role })
      .eq("id", id)
      .select(PROFILE_COLUMNS)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapProfile(data) : null;
  }

  private async query(userId?: string): Promise<Order[]> {
    let request = serviceClient().from("rs_orders").select(ORDER_COLUMNS).order("created_at", { ascending: false });
    if (userId) request = request.eq("user_id", userId);
    const { data, error } = await request;
    if (error) throw new Error(error.message);
    return attachInkColors((data ?? []).map((row) => mapOrder(row as unknown as OrderRow)));
  }
}

function mapProfile(row: {
  id: unknown;
  email: unknown;
  display_name: unknown;
  role: unknown;
  phone?: unknown;
  address?: unknown;
}): Profile {
  return {
    id: String(row.id),
    email: typeof row.email === "string" ? row.email : "",
    displayName: typeof row.display_name === "string" ? row.display_name : "顧客",
    role: row.role === "admin" ? "admin" : "customer",
    phone: typeof row.phone === "string" ? row.phone : null,
    address: typeof row.address === "string" ? row.address : null,
  };
}

function mapMillimeters(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) ? value : null;
}

function mapOrder(row: OrderRow): Order {
  const profile = Array.isArray(row.rs_profiles) ? row.rs_profiles[0] : row.rs_profiles;
  const ink = row.ink_color_count;
  const inkColorCount: InkColorCount = ink === 2 || ink === 3 ? ink : 1;
  const isGuest = row.user_id == null;
  return {
    id: row.id,
    orderYear: row.order_year,
    orderSeq: row.order_seq,
    userId: row.user_id,
    customerEmail: isGuest ? (row.guest_email ?? "") : (profile?.email ?? ""),
    contactEmail: row.contact_email ?? null,
    customerName: isGuest ? (row.guest_name ?? "訪客") : (profile?.display_name ?? "顧客"),
    customerPhone: isGuest ? (row.guest_phone ?? null) : (profile?.phone ?? null),
    guestAccessTokenHash: row.guest_access_token_hash,
    fulfillmentMethod: row.fulfillment_method === "meetup" || row.fulfillment_method === "pickup" || row.fulfillment_method === "mail" ? row.fulfillment_method : null,
    fulfillAddress: typeof row.fulfill_address === "string" ? row.fulfill_address : null,
    fulfillAt: typeof row.fulfill_at === "string" ? row.fulfill_at : null,
    paperSize: row.paper_size,
    widthMm: mapMillimeters(row.width_mm),
    heightMm: mapMillimeters(row.height_mm),
    inkColorCount,
    inkColorIds: [],
    copyQuantity: row.copy_quantity,
    r2ObjectKey: row.r2_object_key,
    fileName: row.file_name,
    paymentProofObjectKey: typeof row.payment_proof_object_key === "string" ? row.payment_proof_object_key : null,
    paymentProofFileName: typeof row.payment_proof_file_name === "string" ? row.payment_proof_file_name : null,
    status: row.status,
    paymentStatus: row.payment_status,
    stripeSessionId: row.stripe_session_id,
    revenueCents: row.revenue_cents,
    inkCostCents: row.ink_cost_cents,
    paperCostCents: row.paper_cost_cents,
    otherCostCents: row.other_cost_cents,
    inkCostSource: row.ink_cost_source === "usage" || row.ink_cost_source === "manual" ? row.ink_cost_source : "pending",
    paperCostSource: row.paper_cost_source === "usage" || row.paper_cost_source === "manual" ? row.paper_cost_source : "pending",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function insertOrderInkColors(
  client: SupabaseClient,
  orderId: string,
  colorIds: InkColorId[],
  plates: OrderInkPlate[],
): Promise<void> {
  if (colorIds.length === 0) return;
  const plateByColor = new Map(plates.map((plate) => [plate.colorId, plate]));
  const { error } = await client.from("rs_order_ink_colors").upsert(
    colorIds.map((colorId, index) => {
      const plate = plateByColor.get(colorId);
      return {
        order_id: orderId,
        color_id: colorId,
        position: plate?.position ?? index + 1,
        r2_object_key: plate?.r2ObjectKey ?? null,
        file_name: plate?.fileName ?? null,
      };
    }),
    { onConflict: "order_id,color_id", ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
}

async function attachInkColors(orders: Order[]): Promise<Order[]> {
  if (orders.length === 0) return orders;
  const { data, error } = await serviceClient()
    .from("rs_order_ink_colors")
    .select("order_id, color_id, position, r2_object_key, file_name")
    .in(
      "order_id",
      orders.map((order) => order.id),
    )
    .order("position", { ascending: true });
  if (error) throw new Error(error.message);
  const colors = new Map<string, InkColorId[]>();
  const plates = new Map<string, OrderInkPlate[]>();
  for (const row of data ?? []) {
    const orderId = String(row.order_id);
    const ids = colors.get(orderId) ?? [];
    ids.push(...readInkColorIds([row.color_id]));
    colors.set(orderId, readInkColorIds(ids));
    const list = plates.get(orderId) ?? [];
    const colorId = readInkColorIds([row.color_id])[0];
    if (colorId) {
      list.push({
        colorId,
        position: typeof row.position === "number" ? row.position : list.length + 1,
        r2ObjectKey: typeof row.r2_object_key === "string" ? row.r2_object_key : null,
        fileName: typeof row.file_name === "string" ? row.file_name : null,
      });
      plates.set(orderId, list);
    }
  }
  return orders.map((order) => {
    const colorIds = colors.get(order.id) ?? [];
    const inkPlates = normalizeInkPlates(plates.get(order.id) ?? [], colorIds).map((plate, index) => {
      // Legacy single-file orders: primary artwork still lives on rs_orders.
      if (index === 0 && !plate.r2ObjectKey && order.r2ObjectKey) {
        return {
          ...plate,
          r2ObjectKey: order.r2ObjectKey,
          fileName: plate.fileName ?? order.fileName,
        };
      }
      return plate;
    });
    return {
      ...order,
      inkColorIds: colorIds,
      inkPlates,
    };
  });
}
