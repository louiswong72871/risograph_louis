import type { InkColorCount, PaperSize } from "@/lib/types";

/**
 * Server-side price list in TWD cents (1 元 = 100).
 * Stripe charges TWD as a two-decimal currency.
 * Keep these numbers in sync with `rs_enforce_order_insert()` in
 * `supabase/migrations/20261128140000_init_rs_risograph.sql`.
 * The shared Supabase project uses that prefixed function, not `enforce_order_insert()`.
 */
export const SETUP_FEE_CENTS = 12_000;
export const MIN_COPIES = 10;
export const MAX_COPIES = 500;
export const INK_PRICE_PER_COLOR_PER_COPY_CENTS = 350;
export const SUGGESTED_PAPER_COST_RATIO = 0.45;
export const SUGGESTED_INK_COST_RATIO = 0.4;

export const PAPER_PRICE_PER_COPY_CENTS: Record<PaperSize, number> = {
  B5: 400,
  A4: 500,
  B4: 700,
  A3: 800,
};

export type QuoteInput = {
  paperSize: PaperSize;
  inkColorCount: InkColorCount;
  copyQuantity: number;
};

export type Quote = {
  setupFeeCents: number;
  paperChargeCents: number;
  inkChargeCents: number;
  revenueCents: number;
  suggestedPaperCostCents: number;
  suggestedInkCostCents: number;
  suggestedOtherCostCents: number;
};

export function isPaperSize(value: unknown): value is PaperSize {
  return value === "A3" || value === "A4" || value === "B4" || value === "B5";
}

export function isInkColorCount(value: unknown): value is InkColorCount {
  return value === 1 || value === 2 || value === 3;
}

export function validateQuoteInput(input: {
  paperSize: unknown;
  inkColorCount: unknown;
  copyQuantity: unknown;
}): { ok: true; value: QuoteInput } | { ok: false; error: string } {
  if (!isPaperSize(input.paperSize)) {
    return { ok: false, error: "紙張尺寸必須是 A3、A4、B4 或 B5。" };
  }
  const inkColorCount = Number(input.inkColorCount);
  if (!isInkColorCount(inkColorCount)) {
    return { ok: false, error: "墨色數必須是 1、2 或 3。" };
  }
  const copyQuantity = Number(input.copyQuantity);
  if (!Number.isInteger(copyQuantity) || copyQuantity < MIN_COPIES || copyQuantity > MAX_COPIES) {
    return { ok: false, error: `印量必須是 ${MIN_COPIES} 到 ${MAX_COPIES} 的整數。` };
  }
  return { ok: true, value: { paperSize: input.paperSize, inkColorCount, copyQuantity } };
}

export function quoteOrder(input: QuoteInput): Quote {
  const paperChargeCents = input.copyQuantity * PAPER_PRICE_PER_COPY_CENTS[input.paperSize];
  const inkChargeCents =
    input.copyQuantity * input.inkColorCount * INK_PRICE_PER_COLOR_PER_COPY_CENTS;
  const revenueCents = SETUP_FEE_CENTS + paperChargeCents + inkChargeCents;
  return {
    setupFeeCents: SETUP_FEE_CENTS,
    paperChargeCents,
    inkChargeCents,
    revenueCents,
    suggestedPaperCostCents: Math.round(paperChargeCents * SUGGESTED_PAPER_COST_RATIO),
    suggestedInkCostCents: Math.round(inkChargeCents * SUGGESTED_INK_COST_RATIO),
    suggestedOtherCostCents: 0,
  };
}
