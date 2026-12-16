import { INK_COLORS } from "./ink-colors";
import { dimensions, printSpecs, quantities } from "./print-quote";
import type { OrderablePaperSize } from "./types";

export const draftKey = "riso.guestPrintSpecs.v1";

type Draft = {
  paperSize: OrderablePaperSize;
  customWidth: string;
  customHeight: string;
  selectedColors: string[];
  copyQuantity: number;
};

export function readDraft(raw: string | null): Draft | null {
  if (!raw) return null;
  try {
    const { paperSize, customWidth, customHeight, selectedColors, copyQuantity } = JSON.parse(raw);
    if (![...Object.keys(dimensions), "custom"].includes(paperSize)
      || typeof customWidth !== "string" || typeof customHeight !== "string"
      || !quantities.includes(copyQuantity) || !Array.isArray(selectedColors)
      || new Set(selectedColors).size !== selectedColors.length
      || !selectedColors.every(id => INK_COLORS.some(color => color.id === id))
      || !printSpecs(paperSize, customWidth, customHeight, selectedColors.length).input) return null;
    return { paperSize, customWidth: paperSize === "custom" ? customWidth.trim() : "",
      customHeight: paperSize === "custom" ? customHeight.trim() : "", selectedColors, copyQuantity };
  } catch {
    return null;
  }
}
