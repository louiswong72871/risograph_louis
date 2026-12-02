import { parseFulfillmentChoice, type FulfillmentMethod } from "@/lib/fulfill-choice";
import { parseGuestContact } from "@/lib/guest-order";
import type { CheckoutMethod } from "@/lib/payme";
import { validateQuoteInput } from "@/lib/pricing";
import type { OrderablePaperSize } from "@/lib/types";
import { validateUploadRequest } from "@/lib/upload-validation";

export const ORDER_STEP_IDS = [1, 2, 3] as const;
export type OrderStepId = (typeof ORDER_STEP_IDS)[number];

export const ORDER_STEPS = [
  { id: 1, title: "印刷條件" },
  { id: 2, title: "訂購資料" },
  { id: 3, title: "付款" },
] as const;

export const ORDER_STEP_FLOW_LABEL = "印刷條件 → 訂購資料 → 付款";

export const COPY_QUANTITIES = [10, 50, 100] as const;

export type OrderArtworkInput = {
  fileName: string;
  contentType: string;
  sizeBytes: number;
};

export type OrderWizardDraft = {
  step: OrderStepId;
  paperSize: OrderablePaperSize;
  customWidth: string;
  customHeight: string;
  inkColorCount: number;
  copyQuantity: number;
  file: OrderArtworkInput | null;
  proofFile: OrderArtworkInput | null;
  signedIn: boolean;
  fulfillmentMethod: FulfillmentMethod | null;
  fulfillAddress: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  checkoutMethod: CheckoutMethod;
};

export function isOrderStepId(value: unknown): value is OrderStepId {
  return value === 1 || value === 2 || value === 3;
}

export function paymentControlsVisible(step: OrderStepId): boolean {
  return step === 3;
}

export function validatePrintConditions(
  input: Pick<
    OrderWizardDraft,
    "paperSize" | "customWidth" | "customHeight" | "inkColorCount" | "copyQuantity" | "file" | "proofFile"
  >,
): { ok: true } | { ok: false; error: string } {
  if (input.inkColorCount < 1 || input.inkColorCount > 3) {
    return { ok: false, error: "請選 1 到 3 色。" };
  }
  if (!input.file) return { ok: false, error: "請選擇分色稿（PDF 或 AI）。" };
  const upload = validateUploadRequest({
    fileName: input.file.fileName,
    contentType: input.file.contentType,
    sizeBytes: input.file.sizeBytes,
  });
  if (!upload.ok) return upload;
  if (!input.proofFile) return { ok: false, error: "請上傳完稿預覽 PNG，方便對照最終效果。" };
  const proof = validateUploadRequest(
    {
      fileName: input.proofFile.fileName,
      contentType: input.proofFile.contentType,
      sizeBytes: input.proofFile.sizeBytes,
    },
    "proof",
  );
  if (!proof.ok) return proof;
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
    "signedIn" | "fulfillmentMethod" | "fulfillAddress" | "guestName" | "guestEmail" | "guestPhone"
  >,
): { ok: true } | { ok: false; error: string } {
  const fulfillment = parseFulfillmentChoice({
    method: input.fulfillmentMethod,
    address: input.fulfillAddress,
  });
  if (!fulfillment.ok) return fulfillment;
  if (!input.signedIn) {
    const guest = parseGuestContact({
      name: input.guestName,
      email: input.guestEmail,
      phone: input.guestPhone,
    });
    if (!guest.ok) return guest;
  }
  return { ok: true };
}

export function goToNextOrderStep(
  draft: OrderWizardDraft,
): { ok: true; draft: OrderWizardDraft } | { ok: false; error: string } {
  if (draft.step === 1) {
    const check = validatePrintConditions(draft);
    if (!check.ok) return check;
    return { ok: true, draft: { ...draft, step: 2 } };
  }
  if (draft.step === 2) {
    const print = validatePrintConditions(draft);
    if (!print.ok) return print;
    const details = validateOrderDetails(draft);
    if (!details.ok) return details;
    return { ok: true, draft: { ...draft, step: 3 } };
  }
  return { ok: false, error: "已經是最後一步。" };
}

export function goToPreviousOrderStep(draft: OrderWizardDraft): OrderWizardDraft {
  if (draft.step === 1) return draft;
  return { ...draft, step: (draft.step - 1) as OrderStepId };
}

export function canStartCheckout(
  draft: OrderWizardDraft,
  paymeReady: boolean,
): { ok: true } | { ok: false; error: string } {
  if (draft.step !== 3) {
    return { ok: false, error: "請先完成前面的步驟，再到付款。" };
  }
  const print = validatePrintConditions(draft);
  if (!print.ok) return print;
  const details = validateOrderDetails(draft);
  if (!details.ok) return details;
  if (draft.checkoutMethod === "payme" && !paymeReady) {
    return { ok: false, error: "PayMe 尚未設定。不會把這張訂單標成已付款。" };
  }
  return { ok: true };
}
