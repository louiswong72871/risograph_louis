import { describe, expect, it } from "vitest";

import {
  INK_PRICE_PER_COLOR_PER_COPY_CENTS,
  PAPER_PRICE_PER_COPY_CENTS,
  SUGGESTED_INK_COST_RATIO,
  SUGGESTED_PAPER_COST_RATIO,
} from "@/lib/pricing";
import { compareOrderCost } from "@/lib/profit";

describe("compareOrderCost", () => {
  it("compares recorded costs against the current price list for A3, two colors, 100 copies", () => {
    const copies = 100;
    const colors = 2;
    const suggestedPaper = Math.round(copies * PAPER_PRICE_PER_COPY_CENTS.A3 * SUGGESTED_PAPER_COST_RATIO);
    const suggestedInk = Math.round(copies * colors * INK_PRICE_PER_COLOR_PER_COPY_CENTS * SUGGESTED_INK_COST_RATIO);

    const comparison = compareOrderCost({
      paperSize: "A3",
      widthMm: null,
      heightMm: null,
      inkColorCount: colors,
      copyQuantity: copies,
      inkCostCents: 30_000,
      paperCostCents: 35_000,
      otherCostCents: 1_500,
    });

    expect(comparison).toEqual({
      suggested: { inkCostCents: suggestedInk, paperCostCents: suggestedPaper, otherCostCents: 0 },
      delta: {
        inkCostCents: 30_000 - suggestedInk,
        paperCostCents: 35_000 - suggestedPaper,
        otherCostCents: 1_500,
      },
    });
  });
});
