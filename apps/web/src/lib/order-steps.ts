import {
  fulfillmentNeedsAddress,
  fulfillmentNeedsCustomerTime,
  parseFulfillmentChoice,
  type FulfillmentMethod,
} from "@/lib/fulfill-choice";
import { parseFulfillAt } from "@/lib/fulfill-time";
import { INK_COLORS, parseInkColorIds, type InkColorId } from "@/lib/ink-colors";
import type { CheckoutMethod } from "@/lib/payme";
import { validateQuoteInput } from "@/lib/pricing";
import type { InkColorCount, OrderablePaperSize } from "@/lib/types";
import { validateUploadRequest } from "@/lib/upload-validation";

export const ORDER_STEP_IDS = [1, 2, 3] as const;
export type OrderStepId = (typeof ORDER_STEP_IDS)[number];

export const ORDER_STEPS = [
  { id: 1, title: "印刷條件" },
  { id: 2, title: "訂購資料" },
  { id: 3, title: "付款" },
] as const;

export const ORDER_STEP_FLOW_LABEL = "印刷規格 → 會員登入 → 付款";

export const COPY_QUANTITIES = [10, 50, 100] as const;

export const INK_COLOR_COUNTS = [1, 2, 3] as const;

export const PAPER_CHIP_SIZES = ["A3", "A4", "A5", "A6"] as const;
export type PaperChipSize = (typeof PAPER_CHIP_SIZES)[number];

export const STANDARD_PAPER_MM: Record<PaperChipSize, { width: number; height: number }> = {
  A3: { width: 297, height: 420 },
  A4: { width: 210, height: 297 },
  A5: { width: 148, height: 210 },
  A6: { width: 105, height: 148 },
};

export const CONFIGURATOR_SECTION_IDS = [
  "paper",
  "inks",
  "quantity",
  "artwork",
  "fulfillment",
  "details",
] as const;

export type ConfiguratorSectionId = (typeof CONFIGURATOR_SECTION_IDS)[number];

export const CONFIGURATOR_SECTIONS = [
  { id: "paper", title: "紙張。選擇尺寸。" },
  { id: "inks", title: "墨色。選擇專色。" },
  { id: "quantity", title: "印量。選擇張數。" },
  { id: "artwork", title: "稿件。每色一份。" },
  { id: "fulfillment", title: "交收。選擇方式和時間。" },
  { id: "details", title: "訂購資料。" },
] as const;

export type OrderArtworkInput = {
  fileName: string;
  contentType: string;
  sizeBytes: number;
};

export type OrderWizardDraft = {
  paperSize: OrderablePaperSize;
  customWidth: string;
  customHeight: string;
  inkColorCount: number;
  inkColorIds: InkColorId[];
  copyQuantity: number;
  artworkByColor: Partial<Record<InkColorId, OrderArtworkInput | null>>;
  signedIn: boolean;
  fulfillmentMethod: FulfillmentMethod | null;
  fulfillAddress: string;
  fulfillAt: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkoutMethod: CheckoutMethod;
};

export function isPaperChipSize(value: unknown): value is PaperChipSize {
  return value === "A3" || value === "A4" || value === "A5" || value === "A6";
}

export function isConfiguratorSectionId(value: unknown): value is ConfiguratorSectionId {
  return typeof value === "string" && (CONFIGURATOR_SECTION_IDS as readonly string[]).includes(value);
}

export function isCopyQuantity(value: unknown): value is (typeof COPY_QUANTITIES)[number] {
  return value === 10 || value === 50 || value === 100;
}

export function toInkColorCount(count: number): InkColorCount | null {
  switch (count) {
    case 1:
    case 2:
    case 3:
      return count;
    default:
      return null;
  }
}

export function paperSizeForDimensions(widthMm: string, heightMm: string): OrderablePaperSize {
  const width = Number(widthMm);
  const height = Number(heightMm);
  if (!Number.isInteger(width) || !Number.isInteger(height)) return "custom";
  for (const size of PAPER_CHIP_SIZES) {
    const mm = STANDARD_PAPER_MM[size];
    if (mm.width === width && mm.height === height) return size;
  }
  return "custom";
}

export function limitSelectedInks(selected: readonly InkColorId[], maxCount: number): InkColorId[] {
  const limit = toInkColorCount(maxCount) ?? 3;
  return selected.slice(0, limit);
}

export function toggleSelectedInk(
  selected: readonly InkColorId[],
  id: InkColorId,
  maxCount: number,
): { selected: InkColorId[]; error?: string } {
  if (selected.includes(id)) {
    return { selected: selected.filter((color) => color !== id) };
  }
  const limit = toInkColorCount(maxCount);
  if (!limit) {
    return { selected: [...selected], error: "請先選 1 到 3 色。" };
  }
  if (selected.length >= limit) {
    return { selected: [...selected], error: `最多 ${limit} 色。` };
  }
  return { selected: [...selected, id] };
}

export function artworkSlotsForColors(colorIds: readonly InkColorId[]): { id: InkColorId; name: string }[] {
  return colorIds.flatMap((id) => {
    const color = INK_COLORS.find((item) => item.id === id);
    return color ? [{ id: color.id, name: color.name }] : [];
  });
}

export function isPaperSectionComplete(paperSize: OrderablePaperSize): boolean {
  return isPaperChipSize(paperSize);
}

export function isInkSectionComplete(inkColorCount: number, inkColorIds: readonly InkColorId[]): boolean {
  const count = toInkColorCount(inkColorCount);
  return count != null && inkColorIds.length === count;
}

export function isQuantitySectionComplete(copyQuantity: number): boolean {
  return isCopyQuantity(copyQuantity);
}

export function isArtworkSectionComplete(
  inkColorIds: readonly InkColorId[],
  artworkByColor: Partial<Record<InkColorId, OrderArtworkInput | null>>,
): boolean {
  if (inkColorIds.length === 0) return false;
  return inkColorIds.every((id) => {
    const file = artworkByColor[id];
    return Boolean(file && validateUploadRequest(file).ok);
  });
}

export function isFulfillmentSectionComplete(
  method: FulfillmentMethod | null,
  fulfillAt?: string | null,
): boolean {
  if (method === "mail") return true;
  if (!fulfillmentNeedsCustomerTime(method)) return false;
  return parseFulfillAt(fulfillAt).ok;
}

export function needsOrderDetailsSection(input: {
  signedIn: boolean;
  fulfillmentMethod: FulfillmentMethod | null;
}): boolean {
  if (!input.signedIn) return true;
  return fulfillmentNeedsAddress(input.fulfillmentMethod);
}

export function nextConfiguratorSection(
  current: ConfiguratorSectionId,
  context: { signedIn: boolean; fulfillmentMethod: FulfillmentMethod | null },
): ConfiguratorSectionId | null {
  const sections: ConfiguratorSectionId[] = ["paper", "inks", "quantity", "artwork", "fulfillment"];
  if (needsOrderDetailsSection(context)) sections.push("details");
  const index = sections.indexOf(current);
  if (index < 0 || index === sections.length - 1) return null;
  return sections[index + 1] ?? null;
}

export function shouldAutoAdvanceSection(input: {
  section: ConfiguratorSectionId;
  currentSection: ConfiguratorSectionId;
  wasComplete: boolean;
  isComplete: boolean;
}): boolean {
  return input.section === input.currentSection && !input.wasComplete && input.isComplete;
}

export function validatePrintConditions(
  input: Pick<
    OrderWizardDraft,
    "paperSize" | "customWidth" | "customHeight" | "inkColorCount" | "inkColorIds" | "copyQuantity" | "artworkByColor"
  >,
): { ok: true } | { ok: false; error: string } {
  if (input.inkColorCount < 1 || input.inkColorCount > 3) {
    return { ok: false, error: "請選 1 到 3 色。" };
  }
  const inkColors = parseInkColorIds(input.inkColorIds, input.inkColorCount);
  if (!inkColors.ok) return inkColors;
  if (inkColors.value.length === 0) {
    return { ok: false, error: "請選擇墨色。" };
  }
  for (const id of inkColors.value) {
    const file = input.artworkByColor[id];
    if (!file) return { ok: false, error: "請為每個專色上傳稿件（PDF 或 AI）。" };
    const upload = validateUploadRequest({
      fileName: file.fileName,
      contentType: file.contentType,
      sizeBytes: file.sizeBytes,
    });
    if (!upload.ok) return upload;
  }
  const quote = validateQuoteInput({
    paperSize: input.paperSize,
    inkColorCount: input.inkColorCount,
    copyQuantity: input.copyQuantity,
    widthMm: input.paperSize === "custom" ? input.customWidth : null,
    heightMm: input.paperSize === "custom" ? input.customHeight : null,
  });
  if (!quote.ok) return quote;
  return { ok: true };
}

export function validateOrderDetails(
  input: Pick<
    OrderWizardDraft,
    "signedIn" | "fulfillmentMethod" | "fulfillAddress" | "fulfillAt" | "guestName" | "guestEmail" | "guestPhone"
  >,
): { ok: true } | { ok: false; error: string } {
  const fulfillment = parseFulfillmentChoice({
    method: input.fulfillmentMethod,
    address: input.fulfillAddress,
  });
  if (!fulfillment.ok) return fulfillment;
  if (fulfillmentNeedsCustomerTime(fulfillment.method)) {
    const fulfillAt = parseFulfillAt(input.fulfillAt);
    if (!fulfillAt.ok) return fulfillAt;
  }
  if (!input.signedIn) {
    return { ok: false, error: "請先登入或註冊，才能建立訂單。" };
  }
  return { ok: true };
}

export function canLeaveSpecPage(
  input: Pick<
    OrderWizardDraft,
    | "paperSize"
    | "customWidth"
    | "customHeight"
    | "inkColorCount"
    | "inkColorIds"
    | "copyQuantity"
    | "artworkByColor"
    | "fulfillmentMethod"
    | "fulfillAt"
  >,
): { ok: true } | { ok: false; error: string } {
  const print = validatePrintConditions(input);
  if (!print.ok) return print;
  if (!input.fulfillmentMethod) return { ok: false, error: "請選擇交收方式。" };
  if (fulfillmentNeedsCustomerTime(input.fulfillmentMethod)) {
    const fulfillAt = parseFulfillAt(input.fulfillAt);
    if (!fulfillAt.ok) return fulfillAt;
  }
  return { ok: true };
}

export function canStartCheckout(
  draft: OrderWizardDraft,
  paymeReady: boolean,
): { ok: true } | { ok: false; error: string } {
  const print = validatePrintConditions(draft);
  if (!print.ok) return print;
  const details = validateOrderDetails(draft);
  if (!details.ok) return details;
  if (draft.checkoutMethod === "payme" && !paymeReady) {
    return { ok: false, error: "PayMe 尚未設定。不會把這張訂單標成已付款。" };
  }
  return { ok: true };
}
