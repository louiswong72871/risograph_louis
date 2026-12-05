import { describe, expect, it } from "vitest";

import {
  DEMO_PAPER_STOCK_IDS,
  demoSeedPaperStock,
} from "@/lib/paper-inventory";
import {
  LEGACY_PAPER_MM,
  NO_SELECTABLE_PAPER_MESSAGE,
  isSelectablePaperStock,
  listPublicPaperOptions,
  quoteFieldsFromPaperStock,
  toPublicPaperOption,
} from "@/lib/paper-catalog";

describe("public paper catalog", () => {
  it("exposes only selectable stock without remaining sheets or costs", () => {
    const seeded = demoSeedPaperStock("2026-12-05T00:00:00.000Z");
    const options = listPublicPaperOptions(seeded);
    expect(options.some((item) => item.id === DEMO_PAPER_STOCK_IDS.a4White120)).toBe(false);
    expect(options.some((item) => item.id === DEMO_PAPER_STOCK_IDS.a4White80)).toBe(true);
    expect(options[0]).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        size: expect.any(String),
        gsm: expect.any(Number),
        colorType: expect.any(String),
        label: expect.any(String),
      }),
    );
    for (const option of options) {
      expect(option).not.toHaveProperty("remainingSheets");
      expect(option).not.toHaveProperty("unitPriceCents");
      expect(option).not.toHaveProperty("lowStockThresholdSheets");
      expect(option).not.toHaveProperty("active");
    }
    expect(NO_SELECTABLE_PAPER_MESSAGE).toContain("可選的紙種");
  });

  it("treats active stock with remaining sheets as selectable", () => {
    expect(isSelectablePaperStock({ active: true, remainingSheets: 1 })).toBe(true);
    expect(isSelectablePaperStock({ active: true, remainingSheets: 0 })).toBe(false);
    expect(isSelectablePaperStock({ active: false, remainingSheets: 100 })).toBe(false);
  });

  it("fills order size fields from a chosen stock", () => {
    expect(quoteFieldsFromPaperStock({ size: "A4" })).toEqual({
      paperSize: "A4",
      widthMm: "210",
      heightMm: "297",
    });
    expect(quoteFieldsFromPaperStock({ size: "B4" })).toEqual({
      paperSize: "custom",
      widthMm: String(LEGACY_PAPER_MM.B4.width),
      heightMm: String(LEGACY_PAPER_MM.B4.height),
    });
    expect(toPublicPaperOption({ id: "x", size: "A5", gsm: 80, colorType: "白" }).label).toBe(
      "A5 80 gsm 白",
    );
  });
});
