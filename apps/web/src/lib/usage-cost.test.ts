import { describe, expect, it } from "vitest";

import { DEMO_PAPER_STOCK_IDS } from "@/lib/paper-inventory";
import { quoteOrder } from "@/lib/pricing";
import {
  exampleInkUnitPriceCents,
  examplePaperUnitPriceCents,
  inkUsageCost,
  paperUsageCost,
  roundHalfUpToCent,
} from "@/lib/usage-cost";

describe("roundHalfUpToCent", () => {
  it("rounds halves up to the next cent", () => {
    expect(roundHalfUpToCent(0)).toBe(0);
    expect(roundHalfUpToCent(10)).toBe(10);
    expect(roundHalfUpToCent(2.5)).toBe(3);
    expect(roundHalfUpToCent(1.5)).toBe(2);
  });
});

describe("example unit prices", () => {
  it("uses the published 例子價 defaults and does not invent a silent paper price", () => {
    expect(exampleInkUnitPriceCents("black")).toBe(8);
    expect(exampleInkUnitPriceCents("pink")).toBe(12);
    expect(exampleInkUnitPriceCents("orange")).toBe(11);
    expect(examplePaperUnitPriceCents({ size: "A4", gsm: 80, colorType: "白" })).toBe(40);
    expect(examplePaperUnitPriceCents({ size: "A4", gsm: 80, colorType: "牛皮" })).toBe(55);
    expect(examplePaperUnitPriceCents({ size: "A4", gsm: 120, colorType: "白" })).toBe(60);
    expect(examplePaperUnitPriceCents({ size: "A3", gsm: 80, colorType: "白" })).toBe(70);
    expect(examplePaperUnitPriceCents({ size: "B4", gsm: 80, colorType: "白" })).toBeNull();
  });
});

describe("usage-based 例子 costs from Louis's examples", () => {
  const inkPrices = {
    black: exampleInkUnitPriceCents("black"),
    pink: exampleInkUnitPriceCents("pink"),
    blue: exampleInkUnitPriceCents("blue"),
    orange: exampleInkUnitPriceCents("orange"),
  };

  it("costs A4 50 黑+螢光粉 on A4 80白 with 5 waste sheets as paper 22.00, ink 10.00, revenue 171.00", () => {
    const ink = inkUsageCost({
      colorIds: ["black", "pink"],
      copyQuantity: 50,
      unitPriceCentsByColor: inkPrices,
    });
    const paper = paperUsageCost({
      copyQuantity: 50,
      wasteSheets: 5,
      unitPriceCents: examplePaperUnitPriceCents({ size: "A4", gsm: 80, colorType: "白" }),
    });
    const quote = quoteOrder({ paperSize: "A4", inkColorCount: 2, copyQuantity: 50, widthMm: null, heightMm: null });
    expect(ink.ok).toBe(true);
    if (ink.ok) {
      expect(ink.lines.map((line) => [line.colorId, line.usageMl, line.lineCostCents])).toEqual([
        ["black", 50, 400],
        ["pink", 50, 600],
      ]);
      expect(ink.totalCents).toBe(1_000);
    }
    expect(paper).toMatchObject({ ok: true, totalSheets: 55, totalCents: 2_200 });
    expect(quote.revenueCents).toBe(17_100);
  });

  it("uses the assigned stock price for 牛皮 and 120白 on the same A4 50 job", () => {
    expect(
      paperUsageCost({
        copyQuantity: 50,
        wasteSheets: 5,
        unitPriceCents: examplePaperUnitPriceCents({ size: "A4", gsm: 80, colorType: "牛皮" }),
      }),
    ).toMatchObject({ ok: true, totalCents: 3_025 });
    expect(
      paperUsageCost({
        copyQuantity: 50,
        wasteSheets: 5,
        unitPriceCents: examplePaperUnitPriceCents({ size: "A4", gsm: 120, colorType: "白" }),
      }),
    ).toMatchObject({ ok: true, totalCents: 3_300 });
  });

  it("costs A4 50 黑+藍 as ink 8.00 and 黑+橙 as ink 9.50", () => {
    const blackBlue = inkUsageCost({
      colorIds: ["black", "blue"],
      copyQuantity: 50,
      unitPriceCentsByColor: inkPrices,
    });
    const blackOrange = inkUsageCost({
      colorIds: ["black", "orange"],
      copyQuantity: 50,
      unitPriceCentsByColor: inkPrices,
    });
    expect(blackBlue).toMatchObject({ ok: true, totalCents: 800 });
    expect(blackOrange).toMatchObject({ ok: true, totalCents: 950 });
  });

  it("costs A3 100 黑 on A3 80白 with 8 waste sheets as paper 75.60, ink 8.00, revenue 301.50", () => {
    const ink = inkUsageCost({
      colorIds: ["black"],
      copyQuantity: 100,
      unitPriceCentsByColor: inkPrices,
    });
    const paper = paperUsageCost({
      copyQuantity: 100,
      wasteSheets: 8,
      unitPriceCents: examplePaperUnitPriceCents({ size: "A3", gsm: 80, colorType: "白" }),
    });
    const quote = quoteOrder({ paperSize: "A3", inkColorCount: 1, copyQuantity: 100, widthMm: null, heightMm: null });
    expect(ink).toMatchObject({ ok: true, totalCents: 800 });
    expect(paper).toMatchObject({ ok: true, totalSheets: 108, totalCents: 7_560 });
    expect(quote.revenueCents).toBe(30_150);
  });

  it("does not invent a paper cost before a stock is assigned or when the stock has no unit price", () => {
    expect(paperUsageCost({ copyQuantity: 50, wasteSheets: 5, unitPriceCents: undefined })).toEqual({
      ok: false,
      reason: "paper_unassigned",
    });
    expect(paperUsageCost({ copyQuantity: 50, wasteSheets: 5, unitPriceCents: null })).toMatchObject({
      ok: false,
      reason: "missing_unit_price",
      totalSheets: 55,
    });
    expect(
      inkUsageCost({
        colorIds: ["black", "pink"],
        copyQuantity: 50,
        unitPriceCentsByColor: { black: 8, pink: null },
      }),
    ).toMatchObject({ ok: false, reason: "missing_unit_price", missingColorIds: ["pink"] });
  });

  it("keeps demo seed ids aligned with the example paper SKUs", () => {
    expect(DEMO_PAPER_STOCK_IDS.a4White80).toBeDefined();
    expect(examplePaperUnitPriceCents({ size: "A5", gsm: 80, colorType: "白" })).toBe(25);
    expect(examplePaperUnitPriceCents({ size: "A6", gsm: 80, colorType: "白" })).toBe(15);
  });
});
