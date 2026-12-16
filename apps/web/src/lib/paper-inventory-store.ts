import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { DemoOrderRepository } from "@/lib/demo-store";
import { integrationStatus, type IntegrationStatus } from "@/lib/env";
import { examplePaperUnitPriceCents } from "@/lib/example-unit-prices";
import { parseUnitPriceCents } from "@/lib/usage-cost";
import { getOrderRepository } from "@/lib/orders-repo";
import {
  DEFAULT_LOW_STOCK_THRESHOLD_SHEETS,
  matchPaperStock,
  paperChoiceError,
  paperStockLabel,
  parseColorType,
  parseGsm,
  parseOptionalBoolean,
  parseOptionalNote,
  parsePaperSizeValue,
  parsePositiveSheets,
  parseSourceNote,
  parseThresholdSheets,
  parseWasteSheets,
  printSheetsForOrder,
  shouldStockOut,
  toPaperStockView,
  totalSheetsForJob,
  type PaperAllocationView,
  type PaperDeductionRecord,
  type PaperDeductionResult,
  type PaperOrderLink,
  type PaperStockRecord,
  type PaperStockView,
} from "@/lib/paper-inventory";
import type { Order, PaperSize } from "@/lib/types";

export type { PaperDeductionResult };

export type PaperInventoryRepository = {
  listPaperStock(): Promise<PaperStockRecord[]>;
  createPaperStock(input: {
    size: PaperSize;
    gsm: number;
    colorType: string;
    remainingSheets: number;
    lowStockThresholdSheets: number;
    unitPriceCents?: number | null;
    createdBy: string | null;
    note?: string | null;
  }): Promise<PaperStockRecord>;
  receivePaperInbound(input: {
    paperStockId: string;
    quantitySheets: number;
    unitPriceCents?: number | null;
    note?: string | null;
    createdBy: string | null;
  }): Promise<PaperStockRecord>;
  updatePaperSettings(input: {
    paperStockId: string;
    lowStockThresholdSheets?: number;
    active?: boolean;
    unitPriceCents?: number | null;
  }): Promise<PaperStockRecord>;
  listPaperLinks(): Promise<PaperOrderLink[]>;
  listPaperDeductions(): Promise<PaperDeductionRecord[]>;
  assignPaperToOrder(input: PaperOrderLink): Promise<PaperOrderLink>;
  deductPaperForOrder(order: Order): Promise<PaperDeductionResult>;
};

type ServiceError = {
  ok: false;
  status: number;
  error: string;
  code?: "paper_choice_required";
  paperCandidates?: PaperStockView[];
};
type ServiceOk<T> = { ok: true; data: T };

function fail(
  status: number,
  error: string,
  extra?: { code?: "paper_choice_required"; paperCandidates?: PaperStockView[] },
): ServiceError {
  return { ok: false, status, error, ...extra };
}

export function toPaperStockViews(records: PaperStockRecord[]): PaperStockView[] {
  return [...records]
    .sort(comparePaperStock)
    .map((record) => toPaperStockView(record));
}

function comparePaperStock(left: PaperStockRecord, right: PaperStockRecord): number {
  if (left.size !== right.size) return left.size.localeCompare(right.size);
  if (left.gsm !== right.gsm) return left.gsm - right.gsm;
  return left.colorType.localeCompare(right.colorType, "zh-Hant");
}

export async function listPaperInventory(
  repo: PaperInventoryRepository = getPaperInventoryRepository(),
): Promise<PaperStockView[]> {
  return toPaperStockViews(await repo.listPaperStock());
}

export async function listPaperAllocations(
  repo: PaperInventoryRepository = getPaperInventoryRepository(),
): Promise<PaperAllocationView[]> {
  const [stocks, links, deductions] = await Promise.all([
    repo.listPaperStock(),
    repo.listPaperLinks(),
    repo.listPaperDeductions(),
  ]);
  const byId = new Map(stocks.map((item) => [item.id, item]));
  const deducted = new Set(deductions.map((item) => item.orderId));
  return links.map((link) => {
    const stock = byId.get(link.paperStockId);
    return {
      orderId: link.orderId,
      paperStockId: link.paperStockId,
      wasteSheets: link.wasteSheets,
      sourceNote: link.sourceNote,
      deducted: deducted.has(link.orderId),
      label: stock ? paperStockLabel(stock) : "（庫存已移除）",
    };
  });
}

export async function getPaperAllocation(
  orderId: string,
  repo: PaperInventoryRepository = getPaperInventoryRepository(),
): Promise<PaperAllocationView | null> {
  const allocations = await listPaperAllocations(repo);
  return allocations.find((item) => item.orderId === orderId) ?? null;
}

export async function createPaperStockItem(
  body: unknown,
  createdBy: string | null,
  repo: PaperInventoryRepository = getPaperInventoryRepository(),
): Promise<ServiceOk<{ stock: PaperStockView[] }> | ServiceError> {
  const record = asRecord(body);
  if (!record) return fail(400, "請提供紙張尺寸、克重、紙色／紙種。");
  const size = parsePaperSizeValue(record.size);
  if (!size.ok) return fail(400, size.error);
  const gsm = parseGsm(record.gsm);
  if (!gsm.ok) return fail(400, gsm.error);
  const colorType = parseColorType(record.colorType);
  if (!colorType.ok) return fail(400, colorType.error);
  const threshold = record.lowStockThresholdSheets === undefined
    ? { ok: true as const, value: DEFAULT_LOW_STOCK_THRESHOLD_SHEETS }
    : parseThresholdSheets(record.lowStockThresholdSheets);
  if (!threshold.ok) return fail(400, threshold.error);
  let remaining = 0;
  if (record.remainingSheets !== undefined && record.remainingSheets !== null && record.remainingSheets !== "") {
    const parsed = parsePositiveSheets(record.remainingSheets, "初始張數");
    if (!parsed.ok) return fail(400, parsed.error);
    remaining = parsed.value;
  }
  const note = parseOptionalNote(record.note);
  if (!note.ok) return fail(400, note.error);
  const unitPrice = parseOptionalUnitPrice(record);
  if (!unitPrice.ok) return fail(400, unitPrice.error);
  const existing = await repo.listPaperStock();
  if (
    existing.some(
      (item) => item.size === size.value && item.gsm === gsm.value && item.colorType === colorType.value,
    )
  ) {
    return fail(409, "已經有相同尺寸、克重與紙色／紙種的庫存項目。");
  }
  await repo.createPaperStock({
    size: size.value,
    gsm: gsm.value,
    colorType: colorType.value,
    remainingSheets: remaining,
    lowStockThresholdSheets: threshold.value,
    unitPriceCents: "unitPriceCents" in record ? (unitPrice.value ?? null) : examplePaperUnitPriceCents({
      size: size.value,
      gsm: gsm.value,
      colorType: colorType.value,
    }),
    createdBy,
    note: note.value,
  });
  return { ok: true, data: { stock: await listPaperInventory(repo) } };
}

export async function receivePaperInbound(
  body: unknown,
  createdBy: string | null,
  repo: PaperInventoryRepository = getPaperInventoryRepository(),
): Promise<ServiceOk<{ stock: PaperStockView[] }> | ServiceError> {
  const record = asRecord(body);
  if (!record) return fail(400, "請提供要入庫的紙張與張數。");
  if (typeof record.paperStockId !== "string" || record.paperStockId.length === 0) {
    return fail(400, "請選擇要入庫的紙張。");
  }
  const quantity = parsePositiveSheets(record.quantitySheets, "入庫張數");
  if (!quantity.ok) return fail(400, quantity.error);
  const note = parseOptionalNote(record.note);
  if (!note.ok) return fail(400, note.error);
  const unitPrice = parseOptionalUnitPrice(record);
  if (!unitPrice.ok) return fail(400, unitPrice.error);
  try {
    await repo.receivePaperInbound({
      paperStockId: record.paperStockId,
      quantitySheets: quantity.value,
      unitPriceCents: unitPrice.value,
      note: note.value,
      createdBy,
    });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "入庫失敗。";
    if (message === "stock_missing") return fail(404, "找不到這個紙張庫存項目。");
    throw caught;
  }
  return { ok: true, data: { stock: await listPaperInventory(repo) } };
}

export async function updatePaperSettings(
  body: unknown,
  repo: PaperInventoryRepository = getPaperInventoryRepository(),
): Promise<ServiceOk<{ stock: PaperStockView[] }> | ServiceError> {
  const record = asRecord(body);
  if (!record) return fail(400, "請提供要更新的欄位。");
  if (typeof record.paperStockId !== "string" || record.paperStockId.length === 0) {
    return fail(400, "請選擇要更新的紙張。");
  }
  const patch: { paperStockId: string; lowStockThresholdSheets?: number; active?: boolean; unitPriceCents?: number | null } = {
    paperStockId: record.paperStockId,
  };
  if ("lowStockThresholdSheets" in record) {
    const threshold = parseThresholdSheets(record.lowStockThresholdSheets);
    if (!threshold.ok) return fail(400, threshold.error);
    patch.lowStockThresholdSheets = threshold.value;
  }
  if ("active" in record) {
    const active = parseOptionalBoolean(record.active);
    if (active === "invalid" || active === undefined) return fail(400, "是否仍使用必須是是或否。");
    patch.active = active;
  }
  const unitPrice = parseOptionalUnitPrice(record);
  if (!unitPrice.ok) return fail(400, unitPrice.error);
  if ("unitPriceCents" in record) patch.unitPriceCents = unitPrice.value ?? null;
  if (patch.lowStockThresholdSheets === undefined && patch.active === undefined && patch.unitPriceCents === undefined) {
    return fail(400, "沒有可更新的欄位。");
  }
  try {
    await repo.updatePaperSettings(patch);
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "更新失敗。";
    if (message === "stock_missing") return fail(404, "找不到這個紙張庫存項目。");
    throw caught;
  }
  return { ok: true, data: { stock: await listPaperInventory(repo) } };
}

export type PaperAssignmentInput = {
  paperStockId?: string;
  wasteSheets?: number;
  sourceNote?: string | null;
};

export async function resolveAndAssignPaper(
  order: Order,
  input: PaperAssignmentInput,
  options: { requireResolved: boolean; repo?: PaperInventoryRepository } = { requireResolved: false },
): Promise<ServiceOk<{ allocation: PaperAllocationView | null }> | ServiceError> {
  const repo = options.repo ?? getPaperInventoryRepository();
  const allocation = await getPaperAllocation(order.id, repo);
  if (allocation?.deducted) {
    return { ok: true, data: { allocation } };
  }

  const waste = parseWasteSheets(input.wasteSheets);
  if (!waste.ok) return fail(400, waste.error);
  const sourceNote = parseSourceNote(input.sourceNote);
  if (!sourceNote.ok) return fail(400, sourceNote.error);

  const stocks = await repo.listPaperStock();
  const chosenId = typeof input.paperStockId === "string" && input.paperStockId.length > 0 ? input.paperStockId : undefined;

  if (chosenId) {
    const chosen = stocks.find((item) => item.id === chosenId);
    if (!chosen) return fail(404, "找不到選用的紙張庫存。");
    if (!chosen.active) return fail(400, "選用的紙張庫存已停用，請另選一項。");
    const link = await repo.assignPaperToOrder({
      orderId: order.id,
      paperStockId: chosen.id,
      wasteSheets: input.wasteSheets === undefined && allocation ? allocation.wasteSheets : waste.value,
      sourceNote: input.sourceNote === undefined && allocation ? allocation.sourceNote : sourceNote.value,
      chosenAt: new Date().toISOString(),
    });
    return {
      ok: true,
      data: {
        allocation: {
          orderId: link.orderId,
          paperStockId: link.paperStockId,
          wasteSheets: link.wasteSheets,
          sourceNote: link.sourceNote,
          deducted: false,
          label: paperStockLabel(chosen),
        },
      },
    };
  }

  if (allocation) {
    if (input.wasteSheets !== undefined || input.sourceNote !== undefined) {
      const current = stocks.find((item) => item.id === allocation.paperStockId);
      if (!current) return fail(404, "找不到已選用的紙張庫存。");
      const link = await repo.assignPaperToOrder({
        orderId: order.id,
        paperStockId: allocation.paperStockId,
        wasteSheets: input.wasteSheets !== undefined ? waste.value : allocation.wasteSheets,
        sourceNote: input.sourceNote !== undefined ? sourceNote.value : allocation.sourceNote,
        chosenAt: new Date().toISOString(),
      });
      return {
        ok: true,
        data: {
          allocation: {
            orderId: link.orderId,
            paperStockId: link.paperStockId,
            wasteSheets: link.wasteSheets,
            sourceNote: link.sourceNote,
            deducted: false,
            label: paperStockLabel(current),
          },
        },
      };
    }
    return { ok: true, data: { allocation } };
  }

  const match = matchPaperStock(order, stocks);
  if (match.kind === "unique") {
    const wasteValue = waste.value;
    const link = await repo.assignPaperToOrder({
      orderId: order.id,
      paperStockId: match.stock.id,
      wasteSheets: wasteValue,
      sourceNote: sourceNote.value,
      chosenAt: new Date().toISOString(),
    });
    return {
      ok: true,
      data: {
        allocation: {
          orderId: link.orderId,
          paperStockId: link.paperStockId,
          wasteSheets: link.wasteSheets,
          sourceNote: link.sourceNote,
          deducted: false,
          label: paperStockLabel(match.stock),
        },
      },
    };
  }

  if (!options.requireResolved) {
    return { ok: true, data: { allocation: null } };
  }

  return fail(409, paperChoiceError(match.reason), {
    code: "paper_choice_required",
    paperCandidates: toPaperStockViews(match.candidates),
  });
}

export async function deductPaperForOrder(
  order: Order,
  repo: PaperInventoryRepository = getPaperInventoryRepository(),
): Promise<PaperDeductionResult> {
  if (!shouldStockOut(order.status, false)) {
    return { deducted: false, reason: "status_not_stocked_out" };
  }
  return repo.deductPaperForOrder(order);
}

export function paperDeductionMessage(result: PaperDeductionResult): string | null {
  if (result.deducted) {
    const wastePart = result.wasteSheets > 0 ? `，過版 ${result.wasteSheets} 張` : "";
    const notePart = result.sourceNote ? `；${result.sourceNote}` : "";
    return `已出庫：${result.label} ${result.totalSheets} 張（印量 ${result.printSheets} 張${wastePart}）${notePart}。同一張單不會再扣。`;
  }
  switch (result.reason) {
    case "already_deducted":
      return "此單已出過紙張庫存，不會再扣。改回待印也不會自動補回庫存。";
    case "no_paper_assigned":
      return "這張單尚未指定要扣的紙張，無法出庫。";
    case "stock_missing":
      return "找不到已選用的紙張庫存，無法出庫。";
    case "status_not_stocked_out":
      return null;
    default: {
      const exhaustive: never = result.reason;
      return exhaustive;
    }
  }
}

export type PaperInventoryStoreOptions = {
  status?: IntegrationStatus;
  demoRepository?: DemoOrderRepository;
  serviceClient?: () => SupabaseClient;
};

export function getPaperInventoryRepository(options: PaperInventoryStoreOptions = {}): PaperInventoryRepository {
  const status = options.status ?? integrationStatus();
  if (status.demoMode) {
    if (options.demoRepository) return options.demoRepository;
    const orders = getOrderRepository();
    if (orders instanceof DemoOrderRepository) return orders;
    throw new Error("示範模式找不到本地庫存資料。");
  }
  return new SupabasePaperInventoryRepository(options.serviceClient ?? defaultServiceClient);
}

export class SupabasePaperInventoryRepository implements PaperInventoryRepository {
  constructor(private readonly clientFactory: () => SupabaseClient) {}

  async listPaperStock(): Promise<PaperStockRecord[]> {
    const { data, error } = await this.clientFactory()
      .from("rs_paper_stock")
      .select(
        "id, paper_size, gsm, color_type, remaining_sheets, low_stock_threshold_sheets, active, unit_price_cents, created_at, updated_at",
      );
    if (error) throw new Error(error.message);
    return (data ?? []).flatMap((row) => {
      const mapped = mapStock(row);
      return mapped ? [mapped] : [];
    });
  }

  async createPaperStock(input: {
    size: PaperSize;
    gsm: number;
    colorType: string;
    remainingSheets: number;
    lowStockThresholdSheets: number;
    unitPriceCents?: number | null;
    createdBy: string | null;
    note?: string | null;
  }): Promise<PaperStockRecord> {
    const client = this.clientFactory();
    const now = new Date().toISOString();
    const unitPriceCents = input.unitPriceCents !== undefined
      ? input.unitPriceCents
      : examplePaperUnitPriceCents({ size: input.size, gsm: input.gsm, colorType: input.colorType });
    const { data, error } = await client
      .from("rs_paper_stock")
      .insert({
        paper_size: input.size,
        gsm: input.gsm,
        color_type: input.colorType,
        remaining_sheets: input.remainingSheets,
        low_stock_threshold_sheets: input.lowStockThresholdSheets,
        unit_price_cents: unitPriceCents,
        active: true,
        created_at: now,
        updated_at: now,
      })
      .select(
        "id, paper_size, gsm, color_type, remaining_sheets, low_stock_threshold_sheets, active, unit_price_cents, created_at, updated_at",
      )
      .single();
    if (error) throw new Error(error.message);
    const stock = mapStock(data);
    if (!stock) throw new Error("無法建立紙張庫存。");
    if (input.remainingSheets > 0) {
      const { error: movementError } = await client.from("rs_paper_stock_movements").insert({
        paper_stock_id: stock.id,
        kind: "in",
        quantity_sheets: input.remainingSheets,
        order_id: null,
        note: input.note,
        created_by: input.createdBy,
      });
      if (movementError) throw new Error(movementError.message);
    }
    return stock;
  }

  async receivePaperInbound(input: {
    paperStockId: string;
    quantitySheets: number;
    unitPriceCents?: number | null;
    note?: string | null;
    createdBy: string | null;
  }): Promise<PaperStockRecord> {
    const client = this.clientFactory();
    const current = await this.getStock(input.paperStockId);
    if (!current) throw new Error("stock_missing");
    const next: PaperStockRecord = {
      ...current,
      remainingSheets: current.remainingSheets + input.quantitySheets,
      unitPriceCents: input.unitPriceCents !== undefined ? input.unitPriceCents : current.unitPriceCents,
      updatedAt: new Date().toISOString(),
    };
    await this.writeStock(next);
    const { error } = await client.from("rs_paper_stock_movements").insert({
      paper_stock_id: input.paperStockId,
      kind: "in",
      quantity_sheets: input.quantitySheets,
      order_id: null,
      note: input.note,
      created_by: input.createdBy,
    });
    if (error) throw new Error(error.message);
    return next;
  }

  async updatePaperSettings(input: {
    paperStockId: string;
    lowStockThresholdSheets?: number;
    active?: boolean;
    unitPriceCents?: number | null;
  }): Promise<PaperStockRecord> {
    const current = await this.getStock(input.paperStockId);
    if (!current) throw new Error("stock_missing");
    const next: PaperStockRecord = {
      ...current,
      lowStockThresholdSheets: input.lowStockThresholdSheets ?? current.lowStockThresholdSheets,
      active: input.active ?? current.active,
      unitPriceCents: input.unitPriceCents !== undefined ? input.unitPriceCents : current.unitPriceCents,
      updatedAt: new Date().toISOString(),
    };
    await this.writeStock(next);
    return next;
  }

  async listPaperLinks(): Promise<PaperOrderLink[]> {
    const { data, error } = await this.clientFactory()
      .from("rs_paper_order_links")
      .select("order_id, paper_stock_id, waste_sheets, source_note, chosen_at");
    if (error) throw new Error(error.message);
    return (data ?? []).flatMap((row) => {
      const mapped = mapLink(row);
      return mapped ? [mapped] : [];
    });
  }

  async listPaperDeductions(): Promise<PaperDeductionRecord[]> {
    const { data, error } = await this.clientFactory()
      .from("rs_paper_order_deductions")
      .select(
        "order_id, paper_stock_id, deducted_at, print_sheets, waste_sheets, total_sheets, status_at_deduction, source_note",
      );
    if (error) throw new Error(error.message);
    return (data ?? []).flatMap((row) => {
      const mapped = mapDeduction(row);
      return mapped ? [mapped] : [];
    });
  }

  async assignPaperToOrder(input: PaperOrderLink): Promise<PaperOrderLink> {
    const { error } = await this.clientFactory().from("rs_paper_order_links").upsert(
      {
        order_id: input.orderId,
        paper_stock_id: input.paperStockId,
        waste_sheets: input.wasteSheets,
        source_note: input.sourceNote,
        chosen_at: input.chosenAt,
      },
      { onConflict: "order_id" },
    );
    if (error) throw new Error(error.message);
    return input;
  }

  async deductPaperForOrder(order: Order): Promise<PaperDeductionResult> {
    const client = this.clientFactory();
    if (order.status !== "printing" && order.status !== "completed") {
      return { deducted: false, reason: "status_not_stocked_out" };
    }
    const { data: linkRow, error: linkError } = await client
      .from("rs_paper_order_links")
      .select("order_id, paper_stock_id, waste_sheets, source_note, chosen_at")
      .eq("order_id", order.id)
      .maybeSingle();
    if (linkError) throw new Error(linkError.message);
    const link = linkRow ? mapLink(linkRow) : null;
    if (!link) return { deducted: false, reason: "no_paper_assigned" };
    const printSheets = printSheetsForOrder(order.copyQuantity);
    const totalSheets = totalSheetsForJob(printSheets, link.wasteSheets);
    const { error: inserted } = await client.from("rs_paper_order_deductions").insert({
      order_id: order.id,
      paper_stock_id: link.paperStockId,
      print_sheets: printSheets,
      waste_sheets: link.wasteSheets,
      total_sheets: totalSheets,
      status_at_deduction: order.status,
      source_note: link.sourceNote,
    });
    if (inserted) {
      if (inserted.code === "23505") return { deducted: false, reason: "already_deducted" };
      throw new Error(inserted.message);
    }
    const current = await this.getStock(link.paperStockId);
    if (!current) return { deducted: false, reason: "stock_missing" };
    const next: PaperStockRecord = {
      ...current,
      remainingSheets: current.remainingSheets - totalSheets,
      updatedAt: new Date().toISOString(),
    };
    await this.writeStock(next);
    const { error } = await client.from("rs_paper_stock_movements").insert({
      paper_stock_id: link.paperStockId,
      kind: "out",
      quantity_sheets: totalSheets,
      order_id: order.id,
      note: link.sourceNote,
      created_by: null,
    });
    if (error) throw new Error(error.message);
    return {
      deducted: true,
      paperStockId: current.id,
      label: paperStockLabel(current),
      printSheets,
      wasteSheets: link.wasteSheets,
      totalSheets,
      remainingSheets: next.remainingSheets,
      sourceNote: link.sourceNote,
    };
  }

  private async getStock(id: string): Promise<PaperStockRecord | null> {
    const { data, error } = await this.clientFactory()
      .from("rs_paper_stock")
      .select(
        "id, paper_size, gsm, color_type, remaining_sheets, low_stock_threshold_sheets, active, unit_price_cents, created_at, updated_at",
      )
      .eq("id", id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? mapStock(data) : null;
  }

  private async writeStock(stock: PaperStockRecord): Promise<void> {
    const { error } = await this.clientFactory()
      .from("rs_paper_stock")
      .update({
        remaining_sheets: stock.remainingSheets,
        low_stock_threshold_sheets: stock.lowStockThresholdSheets,
        active: stock.active,
        unit_price_cents: stock.unitPriceCents,
        updated_at: stock.updatedAt,
      })
      .eq("id", stock.id);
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

function mapStock(row: unknown): PaperStockRecord | null {
  if (!row || typeof row !== "object") return null;
  const record = row as {
    id?: unknown;
    paper_size?: unknown;
    gsm?: unknown;
    color_type?: unknown;
    remaining_sheets?: unknown;
    low_stock_threshold_sheets?: unknown;
    active?: unknown;
    unit_price_cents?: unknown;
    created_at?: unknown;
    updated_at?: unknown;
  };
  const size = parsePaperSizeValue(record.paper_size);
  if (
    !size.ok ||
    typeof record.id !== "string" ||
    typeof record.gsm !== "number" ||
    typeof record.color_type !== "string" ||
    typeof record.remaining_sheets !== "number" ||
    typeof record.low_stock_threshold_sheets !== "number"
  ) {
    return null;
  }
  return {
    id: record.id,
    size: size.value,
    gsm: record.gsm,
    colorType: record.color_type,
    remainingSheets: record.remaining_sheets,
    lowStockThresholdSheets: record.low_stock_threshold_sheets,
    active: record.active !== false,
    unitPriceCents: parseStoredUnitPrice(record.unit_price_cents),
    createdAt: typeof record.created_at === "string" ? record.created_at : new Date(0).toISOString(),
    updatedAt: typeof record.updated_at === "string" ? record.updated_at : new Date(0).toISOString(),
  };
}

function mapLink(row: unknown): PaperOrderLink | null {
  if (!row || typeof row !== "object") return null;
  const record = row as {
    order_id?: unknown;
    paper_stock_id?: unknown;
    waste_sheets?: unknown;
    source_note?: unknown;
    chosen_at?: unknown;
  };
  if (typeof record.order_id !== "string" || typeof record.paper_stock_id !== "string") return null;
  if (typeof record.waste_sheets !== "number" || !Number.isInteger(record.waste_sheets) || record.waste_sheets < 0) {
    return null;
  }
  return {
    orderId: record.order_id,
    paperStockId: record.paper_stock_id,
    wasteSheets: record.waste_sheets,
    sourceNote: typeof record.source_note === "string" ? record.source_note : null,
    chosenAt: typeof record.chosen_at === "string" ? record.chosen_at : new Date(0).toISOString(),
  };
}

function mapDeduction(row: unknown): PaperDeductionRecord | null {
  if (!row || typeof row !== "object") return null;
  const record = row as {
    order_id?: unknown;
    paper_stock_id?: unknown;
    deducted_at?: unknown;
    print_sheets?: unknown;
    waste_sheets?: unknown;
    total_sheets?: unknown;
    status_at_deduction?: unknown;
    source_note?: unknown;
  };
  const status =
    record.status_at_deduction === "completed"
      ? "completed"
      : record.status_at_deduction === "printing"
        ? "printing"
        : null;
  if (
    !status ||
    typeof record.order_id !== "string" ||
    typeof record.paper_stock_id !== "string" ||
    typeof record.print_sheets !== "number" ||
    typeof record.waste_sheets !== "number" ||
    typeof record.total_sheets !== "number"
  ) {
    return null;
  }
  return {
    orderId: record.order_id,
    paperStockId: record.paper_stock_id,
    deductedAt: typeof record.deducted_at === "string" ? record.deducted_at : new Date(0).toISOString(),
    printSheets: record.print_sheets,
    wasteSheets: record.waste_sheets,
    totalSheets: record.total_sheets,
    statusAtDeduction: status,
    sourceNote: typeof record.source_note === "string" ? record.source_note : null,
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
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
