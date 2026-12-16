import { exampleInkUnitPriceCents } from "@/lib/example-unit-prices";
import { INK_COLOR_IDS, type InkColorId } from "@/lib/ink-colors";
import type { PrintStatus } from "@/lib/types";

/** Approximate starter usage: 1 ml per selected color per printed copy. */
export const INK_USAGE_ML_PER_COLOR_PER_COPY = 1;

/** A typical Risograph ink bottle is 1000 ml; used as the inbound shortcut. */
export const INK_BOTTLE_ML = 1000;

export const DEFAULT_LOW_STOCK_THRESHOLD_ML = 200;
export const MAX_INK_QUANTITY_ML = 100_000;

export type InkStockFlag = "ok" | "low" | "out";

export type InkStockRecord = {
  colorId: InkColorId;
  hasDrum: boolean;
  remainingMl: number;
  lowStockThresholdMl: number;
  /** Example unit price per ml in HKD cents; null means auto-cost is not possible. */
  unitPriceCents: number | null;
  updatedAt: string;
};

export type InkDeductionRecord = {
  orderId: string;
  deductedAt: string;
  usageMlPerColor: number;
  statusAtDeduction: "printing" | "completed";
  colorIds: InkColorId[];
};

export type InkMovement = {
  id: string;
  colorId: InkColorId;
  kind: "in" | "out";
  quantityMl: number;
  orderId: string | null;
  note: string | null;
  createdAt: string;
  createdBy: string | null;
};

export type InkStockView = InkStockRecord & {
  flag: InkStockFlag;
  name: string;
};

export type InkDeductionResult =
  | {
      deducted: true;
      usageMlPerColor: number;
      colorIds: InkColorId[];
      remainingMl: Partial<Record<InkColorId, number>>;
    }
  | {
      deducted: false;
      reason: "already_deducted" | "no_colors" | "status_not_stocked_out";
    };

/**
 * Stock-out rule: the first time an order becomes 「印製中」 or 「完成」,
 * deduct once. Later status changes, including a return to 「待印」, do not
 * invent stock back and do not deduct again. If a cancelled job must be
 * restocked, use manual inbound.
 */
export function shouldStockOut(status: PrintStatus, alreadyDeducted: boolean): boolean {
  if (alreadyDeducted) return false;
  return status === "printing" || status === "completed";
}

export function usageMlPerColor(copyQuantity: number): number {
  return copyQuantity * INK_USAGE_ML_PER_COLOR_PER_COPY;
}

export function inkStockFlag(record: Pick<InkStockRecord, "remainingMl" | "lowStockThresholdMl">): InkStockFlag {
  if (record.remainingMl <= 0) return "out";
  if (record.remainingMl <= record.lowStockThresholdMl) return "low";
  return "ok";
}

export function inkStockFlagLabel(flag: InkStockFlag): string {
  switch (flag) {
    case "out":
      return "缺色";
    case "low":
      return "將盡";
    case "ok":
      return "充足";
    default: {
      const exhaustive: never = flag;
      return exhaustive;
    }
  }
}

export function parsePositiveMl(value: unknown, label: string): { ok: true; value: number } | { ok: false; error: string } {
  if (typeof value === "string" && value.trim() === "") {
    return { ok: false, error: `${label}必須是正整數毫升。` };
  }
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_INK_QUANTITY_ML) {
    return { ok: false, error: `${label}必須是 1 到 ${MAX_INK_QUANTITY_ML} 的整數毫升。` };
  }
  return { ok: true, value: amount };
}

export function parseThresholdMl(value: unknown): { ok: true; value: number } | { ok: false; error: string } {
  if (typeof value === "string" && value.trim() === "") {
    return { ok: false, error: "低庫存門檻必須是 0 或正整數毫升。" };
  }
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(amount) || amount < 0 || amount > MAX_INK_QUANTITY_ML) {
    return { ok: false, error: `低庫存門檻必須是 0 到 ${MAX_INK_QUANTITY_ML} 的整數毫升。` };
  }
  return { ok: true, value: amount };
}

export function emptyInkStock(now: string): Record<InkColorId, InkStockRecord> {
  const stock = {} as Record<InkColorId, InkStockRecord>;
  for (const colorId of INK_COLOR_IDS) {
    stock[colorId] = {
      colorId,
      hasDrum: false,
      remainingMl: 0,
      lowStockThresholdMl: DEFAULT_LOW_STOCK_THRESHOLD_ML,
      unitPriceCents: exampleInkUnitPriceCents(colorId),
      updatedAt: now,
    };
  }
  return stock;
}

/** Varied demo quantities so low-stock and out flags are visible in the shop admin. */
export function demoSeedInkStock(now: string): Record<InkColorId, InkStockRecord> {
  const base = emptyInkStock(now);
  const seed: Record<InkColorId, Pick<InkStockRecord, "hasDrum" | "remainingMl">> = {
    black: { hasDrum: true, remainingMl: 800 },
    pink: { hasDrum: true, remainingMl: 150 },
    blue: { hasDrum: true, remainingMl: 600 },
    yellow: { hasDrum: true, remainingMl: 0 },
    green: { hasDrum: false, remainingMl: 0 },
    red: { hasDrum: true, remainingMl: 200 },
    orange: { hasDrum: false, remainingMl: 1000 },
    purple: { hasDrum: true, remainingMl: 1000 },
  };
  for (const colorId of INK_COLOR_IDS) {
    base[colorId] = { ...base[colorId], ...seed[colorId], updatedAt: now };
  }
  return base;
}
