import { paperStockLabel, type PaperStockRecord } from "@/lib/paper-inventory";
import type { OrderablePaperSize, PaperSize } from "@/lib/types";

/** Public catalog fields only — never include remaining sheets, thresholds, or unit costs. */
export type PublicPaperOption = {
  id: string;
  size: PaperSize;
  gsm: number;
  colorType: string;
  label: string;
};

export const NO_SELECTABLE_PAPER_MESSAGE = "目前沒有可選的紙種，暫時無法下單。";
export const SELECT_PAPER_REQUIRED_MESSAGE = "請選擇可選的紙種。";

const ORDER_FORM_PAPER_MM: Record<"A3" | "A4" | "A5" | "A6" | "B4" | "B5", { width: number; height: number }> = {
  A3: { width: 297, height: 420 },
  A4: { width: 210, height: 297 },
  A5: { width: 148, height: 210 },
  A6: { width: 105, height: 148 },
  /** ISO millimetres used only to fill the form when a non-A stock is chosen. */
  B4: { width: 250, height: 353 },
  B5: { width: 176, height: 250 },
};

export const LEGACY_PAPER_MM = {
  B4: ORDER_FORM_PAPER_MM.B4,
  B5: ORDER_FORM_PAPER_MM.B5,
} as const;

export function isSelectablePaperStock(
  stock: Pick<PaperStockRecord, "active" | "remainingSheets">,
): boolean {
  return stock.active && stock.remainingSheets > 0;
}

export function toPublicPaperOption(
  stock: Pick<PaperStockRecord, "id" | "size" | "gsm" | "colorType">,
): PublicPaperOption {
  return {
    id: stock.id,
    size: stock.size,
    gsm: stock.gsm,
    colorType: stock.colorType,
    label: paperStockLabel(stock),
  };
}

export function listPublicPaperOptions(
  stocks: Array<Pick<PaperStockRecord, "id" | "size" | "gsm" | "colorType" | "active" | "remainingSheets">>,
): PublicPaperOption[] {
  return stocks
    .filter((item) => isSelectablePaperStock(item))
    .map((item) => toPublicPaperOption(item))
    .sort((left, right) => {
      if (left.size !== right.size) return left.size.localeCompare(right.size);
      if (left.gsm !== right.gsm) return left.gsm - right.gsm;
      return left.colorType.localeCompare(right.colorType, "zh-Hant");
    });
}

export function quoteFieldsFromPaperStock(stock: Pick<PaperStockRecord, "size">): {
  paperSize: OrderablePaperSize;
  widthMm: string;
  heightMm: string;
} {
  if (stock.size === "A3" || stock.size === "A4" || stock.size === "A5" || stock.size === "A6") {
    const mm = ORDER_FORM_PAPER_MM[stock.size];
    return {
      paperSize: stock.size,
      widthMm: String(mm.width),
      heightMm: String(mm.height),
    };
  }
  if (stock.size === "B4" || stock.size === "B5") {
    const mm = ORDER_FORM_PAPER_MM[stock.size];
    return {
      paperSize: "custom",
      widthMm: String(mm.width),
      heightMm: String(mm.height),
    };
  }
  return { paperSize: "custom", widthMm: "", heightMm: "" };
}
