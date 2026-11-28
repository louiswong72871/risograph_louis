import { describe, expect, it } from "vitest";

import { formatTwd, parseDollarInput } from "@/lib/money";
import { grossProfitCents, summarizeOrders } from "@/lib/profit";
import { quoteOrder, validateQuoteInput } from "@/lib/pricing";

describe("pricing and gross profit", () => {
  it("quotes A4, one color, 20 copies from the server price list", () => {
    const parsed = validateQuoteInput({ paperSize: "A4", inkColorCount: 1, copyQuantity: 20 });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const quote = quoteOrder(parsed.value);
    expect(quote).toMatchObject({
      setupFeeCents: 12_000,
      paperChargeCents: 10_000,
      inkChargeCents: 7_000,
      revenueCents: 29_000,
      suggestedPaperCostCents: 4_500,
      suggestedInkCostCents: 2_800,
      suggestedOtherCostCents: 0,
    });
    expect(
      grossProfitCents({
        revenueCents: quote.revenueCents,
        inkCostCents: quote.suggestedInkCostCents,
        paperCostCents: quote.suggestedPaperCostCents,
        otherCostCents: 0,
      }),
    ).toBe(21_700);
  });

  it("rejects quantities and colors outside the risograph range", () => {
    expect(validateQuoteInput({ paperSize: "A5", inkColorCount: 1, copyQuantity: 20 }).ok).toBe(false);
    expect(validateQuoteInput({ paperSize: "A4", inkColorCount: 4, copyQuantity: 20 }).ok).toBe(false);
    expect(validateQuoteInput({ paperSize: "A4", inkColorCount: 1, copyQuantity: 9 }).ok).toBe(false);
    expect(validateQuoteInput({ paperSize: "A4", inkColorCount: 1, copyQuantity: 501 }).ok).toBe(false);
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

  it("formats and parses TWD amounts in cents", () => {
    expect(formatTwd(29_000)).toBe("NT$290.00");
    expect(formatTwd(-150)).toBe("-NT$1.50");
    expect(parseDollarInput("290")).toEqual({ ok: true, cents: 29_000 });
    expect(parseDollarInput("3.5")).toEqual({ ok: true, cents: 350 });
    expect(parseDollarInput("-1").ok).toBe(false);
  });
});
