import { describe, expect, it } from "vitest";

import { formatHkd, parseDollarInput } from "@/lib/money";
import { grossProfitCents, summarizeOrders } from "@/lib/profit";
import { paperPricePerCopyCents, quoteOrder, validateQuoteInput } from "@/lib/pricing";

describe("pricing and gross profit", () => {
  it("quotes A4, one color, 20 copies from the server price list", () => {
    const parsed = validateQuoteInput({ paperSize: "A4", inkColorCount: 1, copyQuantity: 20 });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const quote = quoteOrder(parsed.value);
    expect(quote).toMatchObject({
      setupFeeCents: 2_850,
      paperChargeCents: 2_380,
      inkChargeCents: 1_660,
      revenueCents: 6_890,
    });
    // Recorded costs are usage-based 例子價, written at stock-out, not a ratio of the price list.
    expect(
      grossProfitCents({
        revenueCents: quote.revenueCents,
        inkCostCents: 0,
        paperCostCents: 0,
        otherCostCents: 0,
      }),
    ).toBe(6_890);
  });

  it("rejects quantities and colors outside the risograph range", () => {
    expect(validateQuoteInput({ paperSize: "B5", inkColorCount: 1, copyQuantity: 20 }).ok).toBe(false);
    expect(validateQuoteInput({ paperSize: "B4", inkColorCount: 1, copyQuantity: 20 }).ok).toBe(false);
    expect(validateQuoteInput({ paperSize: "A4", inkColorCount: 4, copyQuantity: 20 }).ok).toBe(false);
    expect(validateQuoteInput({ paperSize: "A4", inkColorCount: 1, copyQuantity: 9 }).ok).toBe(false);
    expect(validateQuoteInput({ paperSize: "A4", inkColorCount: 1, copyQuantity: 501 }).ok).toBe(false);
    expect(validateQuoteInput({ paperSize: "A4", inkColorCount: 1, copyQuantity: 20, widthMm: 100, heightMm: 100 }).ok).toBe(
      false,
    );
  });

  it("quotes A5, A6, and custom area with an A6 floor", () => {
    const a5 = validateQuoteInput({ paperSize: "A5", inkColorCount: 1, copyQuantity: 20 });
    const a6 = validateQuoteInput({ paperSize: "A6", inkColorCount: 1, copyQuantity: 20 });
    const sameAsA4 = validateQuoteInput({
      paperSize: "custom",
      inkColorCount: 1,
      copyQuantity: 20,
      widthMm: "210",
      heightMm: 297,
    });
    expect(a5.ok && a6.ok && sameAsA4.ok).toBe(true);
    if (!a5.ok || !a6.ok || !sameAsA4.ok) return;
    expect(quoteOrder(a5.value).paperChargeCents).toBe(1_420);
    expect(quoteOrder(a6.value).paperChargeCents).toBe(960);
    expect(quoteOrder(sameAsA4.value).paperChargeCents).toBe(2_380);
    expect(paperPricePerCopyCents({ paperSize: "custom", widthMm: 50, heightMm: 50 })).toBe(48);
    expect(paperPricePerCopyCents({ paperSize: "custom", widthMm: 297, heightMm: 200 })).toBe(113);
    expect(paperPricePerCopyCents({ paperSize: "custom", widthMm: 420, heightMm: 297 })).toBe(238);
    expect(paperPricePerCopyCents({ paperSize: "custom", widthMm: 297, heightMm: 420 })).toBe(238);
    expect(validateQuoteInput({ paperSize: "custom", inkColorCount: 1, copyQuantity: 20, widthMm: 49, heightMm: 100 }).ok).toBe(
      false,
    );
    expect(validateQuoteInput({ paperSize: "custom", inkColorCount: 1, copyQuantity: 20, widthMm: 298, heightMm: 400 }).ok).toBe(
      false,
    );
    expect(validateQuoteInput({ paperSize: "custom", inkColorCount: 1, copyQuantity: 20, widthMm: 100, heightMm: 421 }).ok).toBe(
      false,
    );
    expect(validateQuoteInput({ paperSize: "custom", inkColorCount: 1, copyQuantity: 20, widthMm: 100.5, heightMm: 100 }).ok).toBe(
      false,
    );
    expect(validateQuoteInput({ paperSize: "custom", inkColorCount: 1, copyQuantity: 20, widthMm: 100 }).ok).toBe(false);
    expect(
      validateQuoteInput({ paperSize: "custom", inkColorCount: 1, copyQuantity: 20, widthMm: 50, heightMm: 420 }).ok,
    ).toBe(true);
  });

  it("still prices legacy B5 and B4 sheets for existing orders", () => {
    expect(
      quoteOrder({ paperSize: "B5", inkColorCount: 1, copyQuantity: 10, widthMm: null, heightMm: null }).paperChargeCents,
    ).toBe(950);
    expect(
      quoteOrder({ paperSize: "B4", inkColorCount: 1, copyQuantity: 10, widthMm: null, heightMm: null }).paperChargeCents,
    ).toBe(1_660);
  });

  it("lets a costly job show a negative gross profit and sums the dashboard", () => {
    const orders = [
      { revenueCents: 10_000, inkCostCents: 8_000, paperCostCents: 3_000, otherCostCents: 500 },
      { revenueCents: 20_000, inkCostCents: 1_000, paperCostCents: 1_000, otherCostCents: 0 },
    ];
    expect(grossProfitCents(orders[0]!)).toBe(-1_500);
    expect(summarizeOrders(orders)).toMatchObject({
      orderCount: 2,
      revenueCents: 30_000,
      inkCostCents: 9_000,
      paperCostCents: 4_000,
      otherCostCents: 500,
      grossProfitCents: 16_500,
    });
  });

  it("formats and parses HKD amounts in cents", () => {
    expect(formatHkd(29_000)).toBe("HK$290.00");
    expect(formatHkd(-150)).toBe("-HK$1.50");
    expect(parseDollarInput("290")).toEqual({ ok: true, cents: 29_000 });
    expect(parseDollarInput("3.5")).toEqual({ ok: true, cents: 350 });
    expect(parseDollarInput("-1").ok).toBe(false);
  });
});
