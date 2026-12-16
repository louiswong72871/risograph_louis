import type { InkColorId } from "@/lib/ink-colors";
import type { PaperSize } from "@/lib/types";

/**
 * Example unit prices (例子價) in HKD cents. These are not the studio's
 * real purchase prices; shop admin can replace the stored values later.
 */
export const EXAMPLE_INK_UNIT_PRICE_CENTS: Record<InkColorId, number> = {
  black: 8,
  blue: 8,
  yellow: 8,
  green: 8,
  red: 8,
  purple: 8,
  pink: 12,
  orange: 11,
};

export type ExamplePaperUnitPrice = {
  size: PaperSize;
  gsm: number;
  colorType: string;
  unitPriceCents: number;
};

export const EXAMPLE_PAPER_UNIT_PRICES: readonly ExamplePaperUnitPrice[] = [
  { size: "A3", gsm: 80, colorType: "白", unitPriceCents: 70 },
  { size: "A4", gsm: 80, colorType: "白", unitPriceCents: 40 },
  { size: "A4", gsm: 80, colorType: "牛皮", unitPriceCents: 55 },
  { size: "A4", gsm: 120, colorType: "白", unitPriceCents: 60 },
  { size: "A5", gsm: 80, colorType: "白", unitPriceCents: 25 },
  { size: "A6", gsm: 80, colorType: "白", unitPriceCents: 15 },
];

export function exampleInkUnitPriceCents(colorId: InkColorId): number {
  return EXAMPLE_INK_UNIT_PRICE_CENTS[colorId];
}

export function examplePaperUnitPriceCents(stock: {
  size: PaperSize;
  gsm: number;
  colorType: string;
}): number | null {
  const found = EXAMPLE_PAPER_UNIT_PRICES.find(
    (item) => item.size === stock.size && item.gsm === stock.gsm && item.colorType === stock.colorType,
  );
  return found ? found.unitPriceCents : null;
}
