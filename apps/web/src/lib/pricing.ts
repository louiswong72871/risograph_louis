import {
  ORDERABLE_PAPER_SIZES,
  PAPER_SIZES,
  type InkColorCount,
  type OrderablePaperSize,
  type PaperSize,
} from "@/lib/types";

/**
 * Server-side price list in HKD cents (1 元 = 100).
 * Stripe charges HKD as a two-decimal currency.
 * Converted from TWD at 1 TWD = 0.2375 HKD (2026-11-29), rounded half-up to the nearest cent.
 * Keep these numbers in sync with `rs_enforce_order_insert()` in
 * `supabase/migrations/20261129143000_rs_orders_hkd_prices.sql`.
 * Apply that migration only after `20261129120000_rs_orders_paper_sizes.sql`.
 * Do not edit or re-run `20261128140000_init_rs_risograph.sql`.
 * The shared Supabase project uses the prefixed function, not `enforce_order_insert()`.
 */
export const SETUP_FEE_CENTS = 2_850;
export const MIN_COPIES = 10;
export const MAX_COPIES = 500;
export const INK_PRICE_PER_COLOR_PER_COPY_CENTS = 83;
/** @deprecated Legacy charge ratios; not used as recorded or displayed cost. */
export const SUGGESTED_PAPER_COST_RATIO = 0.45;
/** @deprecated Legacy charge ratios; not used as recorded or displayed cost. */
export const SUGGESTED_INK_COST_RATIO = 0.4;
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
export const CUSTOM_MIN_SIDE_MM = 50;
export const CUSTOM_MAX_SHORT_SIDE_MM = 297;
export const CUSTOM_MAX_LONG_SIDE_MM = 420;

const A4_AREA_MM = A4_WIDTH_MM * A4_HEIGHT_MM;

export const PAPER_PRICE_PER_COPY_CENTS: Record<Exclude<PaperSize, "custom">, number> = {
  A6: 48,
  A5: 71,
  B5: 95, // legacy sizes: price old orders only, not offered on the new form
  A4: 119,
  B4: 166, // legacy sizes: price old orders only, not offered on the new form
  A3: 190,
};

export type QuoteInput = {
  paperSize: PaperSize;
  inkColorCount: InkColorCount;
  copyQuantity: number;
  widthMm: number | null;
  heightMm: number | null;
};

export type Quote = {
  setupFeeCents: number;
  paperChargeCents: number;
  inkChargeCents: number;
  revenueCents: number;
};

const PAPER_SIZE_SET: ReadonlySet<string> = new Set(PAPER_SIZES);
const ORDERABLE_PAPER_SIZE_SET: ReadonlySet<string> = new Set(ORDERABLE_PAPER_SIZES);

export function isPaperSize(value: unknown): value is PaperSize {
  return typeof value === "string" && PAPER_SIZE_SET.has(value);
}

export function isOrderablePaperSize(value: unknown): value is OrderablePaperSize {
  return typeof value === "string" && ORDERABLE_PAPER_SIZE_SET.has(value);
}

export function isInkColorCount(value: unknown): value is InkColorCount {
  return value === 1 || value === 2 || value === 3;
}

export function customSizeError(widthMm: number, heightMm: number): string | null {
  if (widthMm < CUSTOM_MIN_SIDE_MM || heightMm < CUSTOM_MIN_SIDE_MM) {
    return `自訂尺寸每邊至少 ${CUSTOM_MIN_SIDE_MM} mm，短邊最多 ${CUSTOM_MAX_SHORT_SIDE_MM} mm，長邊最多 ${CUSTOM_MAX_LONG_SIDE_MM} mm。`;
  }
  const shortSide = Math.min(widthMm, heightMm);
  const longSide = Math.max(widthMm, heightMm);
  if (shortSide > CUSTOM_MAX_SHORT_SIDE_MM || longSide > CUSTOM_MAX_LONG_SIDE_MM) {
    return `自訂尺寸每邊至少 ${CUSTOM_MIN_SIDE_MM} mm，短邊最多 ${CUSTOM_MAX_SHORT_SIDE_MM} mm，長邊最多 ${CUSTOM_MAX_LONG_SIDE_MM} mm。`;
  }
  return null;
}

export function paperPricePerCopyCents(
  input: Pick<QuoteInput, "paperSize" | "widthMm" | "heightMm">,
): number {
  switch (input.paperSize) {
    case "custom": {
      if (input.widthMm === null || input.heightMm === null) {
        throw new Error("custom paper requires width and height");
      }
      const areaCents = Math.round(
        (PAPER_PRICE_PER_COPY_CENTS.A4 * input.widthMm * input.heightMm) / A4_AREA_MM,
      );
      return Math.max(PAPER_PRICE_PER_COPY_CENTS.A6, areaCents);
    }
    case "A3":
    case "A4":
    case "A5":
    case "A6":
    case "B4":
    case "B5":
      return PAPER_PRICE_PER_COPY_CENTS[input.paperSize];
    default: {
      const exhaustive: never = input.paperSize;
      return exhaustive;
    }
  }
}

export function validateQuoteInput(input: {
  paperSize: unknown;
  inkColorCount: unknown;
  copyQuantity: unknown;
  widthMm?: unknown;
  heightMm?: unknown;
}): { ok: true; value: QuoteInput } | { ok: false; error: string } {
  if (!isOrderablePaperSize(input.paperSize)) {
    return { ok: false, error: "紙張尺寸必須是 A3、A4、A5、A6 或自訂。" };
  }
  const dimensions = readMillimeters(input.widthMm, input.heightMm, input.paperSize === "custom");
  if (!dimensions.ok) return dimensions;
  const inkColorCount = Number(input.inkColorCount);
  if (!isInkColorCount(inkColorCount)) {
    return { ok: false, error: "墨色數必須是 1、2 或 3。" };
  }
  const copyQuantity = Number(input.copyQuantity);
  if (!Number.isInteger(copyQuantity) || copyQuantity < MIN_COPIES || copyQuantity > MAX_COPIES) {
    return { ok: false, error: `印量必須是 ${MIN_COPIES} 到 ${MAX_COPIES} 的整數。` };
  }
  return {
    ok: true,
    value: {
      paperSize: input.paperSize,
      inkColorCount,
      copyQuantity,
      widthMm: dimensions.widthMm,
      heightMm: dimensions.heightMm,
    },
  };
}

export function quoteOrder(input: QuoteInput): Quote {
  const paperChargeCents = input.copyQuantity * paperPricePerCopyCents(input);
  const inkChargeCents =
    input.copyQuantity * input.inkColorCount * INK_PRICE_PER_COLOR_PER_COPY_CENTS;
  const revenueCents = SETUP_FEE_CENTS + paperChargeCents + inkChargeCents;
  return {
    setupFeeCents: SETUP_FEE_CENTS,
    paperChargeCents,
    inkChargeCents,
    revenueCents,
  };
}

function readMillimeters(
  width: unknown,
  height: unknown,
  required: boolean,
): { ok: true; widthMm: number | null; heightMm: number | null } | { ok: false; error: string } {
  const widthAbsent = absentMillimeter(width);
  const heightAbsent = absentMillimeter(height);
  if (!required && widthAbsent && heightAbsent) {
    return { ok: true, widthMm: null, heightMm: null };
  }
  if (!required) {
    return { ok: false, error: "只有自訂尺寸需要寬與高。" };
  }
  if (widthAbsent || heightAbsent) {
    return { ok: false, error: "自訂尺寸要填寬與高（毫米）。" };
  }
  const widthMm = parseMillimeter(width);
  const heightMm = parseMillimeter(height);
  if (widthMm === null || heightMm === null) {
    return { ok: false, error: "自訂寬與高必須是整數毫米。" };
  }
  const rangeError = customSizeError(widthMm, heightMm);
  if (rangeError) return { ok: false, error: rangeError };
  return { ok: true, widthMm, heightMm };
}

function absentMillimeter(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

function parseMillimeter(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^(0|[1-9]\d*)$/.test(value.trim())) return Number(value.trim());
  return null;
}
