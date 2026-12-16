import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { DemoOrderRepository } from "@/lib/demo-store";
import { integrationStatus, type IntegrationStatus } from "@/lib/env";
import { INK_COLORS, inkColorById, isInkColorId, type InkColorId } from "@/lib/ink-colors";
import {
  inkStockFlag,
  parsePositiveMl,
  parseThresholdMl,
  shouldStockOut,
  usageMlPerColor,
  type InkDeductionResult,
  type InkStockRecord,
  type InkStockView,
} from "@/lib/ink-inventory";

export type { InkDeductionResult };
import { getOrderRepository } from "@/lib/orders-repo";
import type { Order } from "@/lib/types";
import { parseUnitPriceCents } from "@/lib/usage-cost";

export type InkInventoryRepository = {
  listInkStock(): Promise<InkStockRecord[]>;
  receiveInkInbound(input: {
    colorId: InkColorId;
    quantityMl: number;
    hasDrum?: boolean;
    unitPriceCents?: number | null;
    note?: string | null;
    createdBy: string | null;
  }): Promise<InkStockRecord>;
  updateInkSettings(input: {
    colorId: InkColorId;
    hasDrum?: boolean;
    lowStockThresholdMl?: number;
    unitPriceCents?: number | null;
  }): Promise<InkStockRecord>;
  deductInkForOrder(order: Order): Promise<InkDeductionResult>;
};

type ServiceError = { ok: false; status: number; error: string };
type ServiceOk<T> = { ok: true; data: T };

function fail(status: number, error: string): ServiceError {
  return { ok: false, status, error };
}

export function toInkStockViews(records: InkStockRecord[]): InkStockView[] {
  const byId = new Map(records.map((record) => [record.colorId, record]));
  return INK_COLORS.map((color) => {
    const record = byId.get(color.id) ?? {
      colorId: color.id,
      hasDrum: false,
      remainingMl: 0,
      lowStockThresholdMl: 200,
      unitPriceCents: null,
      updatedAt: new Date(0).toISOString(),
    };
    return { ...record, flag: inkStockFlag(record), name: color.name };
  });
}

export async function listInkInventory(
  repo: InkInventoryRepository = getInkInventoryRepository(),
): Promise<InkStockView[]> {
  return toInkStockViews(await repo.listInkStock());
}

export async function receiveInkInbound(
  body: unknown,
  createdBy: string | null,
  repo: InkInventoryRepository = getInkInventoryRepository(),
): Promise<ServiceOk<{ stock: InkStockView[] }> | ServiceError> {
  const record = asRecord(body);
  if (!record) return fail(400, "請提供要入庫的墨色與數量。");
  if (!isInkColorId(record.colorId)) return fail(400, "墨色不在提供的八色之內。");
  const quantity = parsePositiveMl(record.quantityMl, "入庫數量");
  if (!quantity.ok) return fail(400, quantity.error);
  const hasDrum = parseOptionalBoolean(record.hasDrum);
  if (hasDrum === "invalid") return fail(400, "是否已有色鼓必須是是或否。");
  const note = parseOptionalNote(record.note);
  if (!note.ok) return fail(400, note.error);
  const unitPrice = parseOptionalUnitPrice(record);
  if (!unitPrice.ok) return fail(400, unitPrice.error);
  await repo.receiveInkInbound({
    colorId: record.colorId,
    quantityMl: quantity.value,
    hasDrum: hasDrum === undefined ? undefined : hasDrum,
    unitPriceCents: unitPrice.value,
    note: note.value,
    createdBy,
  });
  return { ok: true, data: { stock: await listInkInventory(repo) } };
}

export async function updateInkSettings(
  body: unknown,
  repo: InkInventoryRepository = getInkInventoryRepository(),
): Promise<ServiceOk<{ stock: InkStockView[] }> | ServiceError> {
  const record = asRecord(body);
  if (!record) return fail(400, "請提供要更新的欄位。");
  if (!isInkColorId(record.colorId)) return fail(400, "墨色不在提供的八色之內。");
  const patch: { colorId: InkColorId; hasDrum?: boolean; lowStockThresholdMl?: number; unitPriceCents?: number | null } = {
    colorId: record.colorId,
  };
  if ("hasDrum" in record) {
    const hasDrum = parseOptionalBoolean(record.hasDrum);
    if (hasDrum === "invalid" || hasDrum === undefined) return fail(400, "是否已有色鼓必須是是或否。");
    patch.hasDrum = hasDrum;
  }
  if ("lowStockThresholdMl" in record) {
    const threshold = parseThresholdMl(record.lowStockThresholdMl);
    if (!threshold.ok) return fail(400, threshold.error);
    patch.lowStockThresholdMl = threshold.value;
  }
  const unitPrice = parseOptionalUnitPrice(record);
  if (!unitPrice.ok) return fail(400, unitPrice.error);
  if ("unitPriceCents" in record) patch.unitPriceCents = unitPrice.value ?? null;
  if (patch.hasDrum === undefined && patch.lowStockThresholdMl === undefined && patch.unitPriceCents === undefined) {
    return fail(400, "沒有可更新的欄位。");
  }
  await repo.updateInkSettings(patch);
  return { ok: true, data: { stock: await listInkInventory(repo) } };
}

export async function deductInkForOrder(
  order: Order,
  repo: InkInventoryRepository = getInkInventoryRepository(),
): Promise<InkDeductionResult> {
  if (!shouldStockOut(order.status, false)) {
    return { deducted: false, reason: "status_not_stocked_out" };
  }
  return repo.deductInkForOrder(order);
}

export function inkDeductionMessage(result: InkDeductionResult): string | null {
  if (result.deducted) {
    const names = result.colorIds.map((id) => inkColorById(id).name).join("、");
    return `已出庫：${names} 各 ${result.usageMlPerColor} 毫升。同一張單不會再扣。`;
  }
  switch (result.reason) {
    case "already_deducted":
      return "此單已出過庫，不會再扣。改回待印也不會自動補回庫存。";
    case "no_colors":
      return "這張單沒有記錄所選墨色，無法按色出庫。";
    case "status_not_stocked_out":
      return null;
    default: {
      const exhaustive: never = result.reason;
      return exhaustive;
    }
  }
}

export type InkInventoryStoreOptions = {
  status?: IntegrationStatus;
  demoRepository?: DemoOrderRepository;
  serviceClient?: () => SupabaseClient;
};

export function getInkInventoryRepository(options: InkInventoryStoreOptions = {}): InkInventoryRepository {
  const status = options.status ?? integrationStatus();
  if (status.demoMode) {
    if (options.demoRepository) return options.demoRepository;
    const orders = getOrderRepository();
    if (orders instanceof DemoOrderRepository) return orders;
    throw new Error("示範模式找不到本地庫存資料。");
  }
  return new SupabaseInkInventoryRepository(options.serviceClient ?? defaultServiceClient);
}

export class SupabaseInkInventoryRepository implements InkInventoryRepository {
  constructor(private readonly clientFactory: () => SupabaseClient) {}

  async listInkStock(): Promise<InkStockRecord[]> {
    const { data, error } = await this.clientFactory()
      .from("rs_ink_stock")
      .select("color_id, has_drum, remaining_ml, low_stock_threshold_ml, unit_price_cents, updated_at");
    if (error) throw new Error(error.message);
    return (data ?? []).flatMap((row) => {
      const mapped = mapStock(row);
      return mapped ? [mapped] : [];
    });
  }

  async receiveInkInbound(input: {
    colorId: InkColorId;
    quantityMl: number;
    hasDrum?: boolean;
    unitPriceCents?: number | null;
    note?: string | null;
    createdBy: string | null;
  }): Promise<InkStockRecord> {
    const client = this.clientFactory();
    const current = await this.getStock(input.colorId);
    if (!current) throw new Error("找不到這個墨色的庫存紀錄。");
    const next: InkStockRecord = {
      ...current,
      remainingMl: current.remainingMl + input.quantityMl,
      hasDrum: input.hasDrum ?? current.hasDrum,
      unitPriceCents: input.unitPriceCents !== undefined ? input.unitPriceCents : current.unitPriceCents,
      updatedAt: new Date().toISOString(),
    };
    await this.writeStock(next);
    const { error } = await client.from("rs_ink_stock_movements").insert({
      color_id: input.colorId,
      kind: "in",
      quantity_ml: input.quantityMl,
      order_id: null,
      note: input.note,
      created_by: input.createdBy,
    });
    if (error) throw new Error(error.message);
    return next;
  }

  async updateInkSettings(input: {
    colorId: InkColorId;
    hasDrum?: boolean;
    lowStockThresholdMl?: number;
    unitPriceCents?: number | null;
  }): Promise<InkStockRecord> {
    const current = await this.getStock(input.colorId);
    if (!current) throw new Error("找不到這個墨色的庫存紀錄。");
    const next: InkStockRecord = {
      ...current,
      hasDrum: input.hasDrum ?? current.hasDrum,
      lowStockThresholdMl: input.lowStockThresholdMl ?? current.lowStockThresholdMl,
      unitPriceCents: input.unitPriceCents !== undefined ? input.unitPriceCents : current.unitPriceCents,
      updatedAt: new Date().toISOString(),
    };
    await this.writeStock(next);
    return next;
  }

  async deductInkForOrder(order: Order): Promise<InkDeductionResult> {
    const client = this.clientFactory();
    if (order.status !== "printing" && order.status !== "completed") {
      return { deducted: false, reason: "status_not_stocked_out" };
    }
    if (order.inkColorIds.length === 0) {
      return { deducted: false, reason: "no_colors" };
    }
    const usage = usageMlPerColor(order.copyQuantity);
    const { error: inserted } = await client.from("rs_ink_order_deductions").insert({
      order_id: order.id,
      usage_ml_per_color: usage,
      status_at_deduction: order.status,
    });
    if (inserted) {
      if (inserted.code === "23505") return { deducted: false, reason: "already_deducted" };
      throw new Error(inserted.message);
    }
    const remainingMl: Partial<Record<InkColorId, number>> = {};
    const now = new Date().toISOString();
    for (const colorId of order.inkColorIds) {
      const current = await this.getStock(colorId);
      if (!current) throw new Error("找不到這個墨色的庫存紀錄。");
      const next: InkStockRecord = {
        ...current,
        remainingMl: current.remainingMl - usage,
        updatedAt: now,
      };
      await this.writeStock(next);
      remainingMl[colorId] = next.remainingMl;
      const { error } = await client.from("rs_ink_stock_movements").insert({
        color_id: colorId,
        kind: "out",
        quantity_ml: usage,
        order_id: order.id,
        note: null,
        created_by: null,
      });
      if (error) throw new Error(error.message);
    }
    return { deducted: true, usageMlPerColor: usage, colorIds: order.inkColorIds, remainingMl };
  }

  private async getStock(colorId: InkColorId): Promise<InkStockRecord | null> {
    const { data, error } = await this.clientFactory()
      .from("rs_ink_stock")
      .select("color_id, has_drum, remaining_ml, low_stock_threshold_ml, unit_price_cents, updated_at")
      .eq("color_id", colorId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapStock(data) : null;
  }

  private async writeStock(stock: InkStockRecord): Promise<void> {
    const { error } = await this.clientFactory()
      .from("rs_ink_stock")
      .update({
        has_drum: stock.hasDrum,
        remaining_ml: stock.remainingMl,
        low_stock_threshold_ml: stock.lowStockThresholdMl,
        unit_price_cents: stock.unitPriceCents,
        updated_at: stock.updatedAt,
      })
      .eq("color_id", stock.colorId);
    if (error) throw new Error(error.message);
  }
}

let sharedClient: SupabaseClient | null = null;

function defaultServiceClient(): SupabaseClient {
  const status = integrationStatus();
  if (!status.supabaseUrl || !status.serviceRoleKey) {
    throw new Error("Supabase service role is not configured.");
  }
  if (!sharedClient) {
    sharedClient = createClient(status.supabaseUrl, status.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return sharedClient;
}

function mapStock(row: unknown): InkStockRecord | null {
  if (!row || typeof row !== "object") return null;
  const record = row as {
    color_id?: unknown;
    has_drum?: unknown;
    remaining_ml?: unknown;
    low_stock_threshold_ml?: unknown;
    unit_price_cents?: unknown;
    updated_at?: unknown;
  };
  if (!isInkColorId(record.color_id) || typeof record.remaining_ml !== "number" || typeof record.low_stock_threshold_ml !== "number") {
    return null;
  }
  return {
    colorId: record.color_id,
    hasDrum: record.has_drum === true,
    remainingMl: record.remaining_ml,
    lowStockThresholdMl: record.low_stock_threshold_ml,
    unitPriceCents: parseStoredUnitPrice(record.unit_price_cents),
    updatedAt: typeof record.updated_at === "string" ? record.updated_at : new Date(0).toISOString(),
  };
}
function parseOptionalUnitPrice(
  record: Record<string, unknown>,
): { ok: true; value?: number | null } | { ok: false; error: string } {
  if (!("unitPriceCents" in record)) return { ok: true };
  return parseUnitPriceCents(record.unitPriceCents, "例子單價");
}

function parseStoredUnitPrice(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}

function parseOptionalBoolean(value: unknown): boolean | undefined | "invalid" {
  if (value === undefined) return undefined;
  if (value === true || value === false) return value;
  return "invalid";
}

function parseOptionalNote(value: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: "備註必須是文字。" };
  if (value.length > 200) return { ok: false, error: "備註最多 200 字。" };
  return { ok: true, value: value };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}
