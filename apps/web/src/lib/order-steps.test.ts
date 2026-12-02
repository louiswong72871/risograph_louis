import { describe, expect, it } from "vitest";

import {
  canStartCheckout,
  goToNextOrderStep,
  goToPreviousOrderStep,
  paymentControlsVisible,
  validateOrderDetails,
  validatePrintConditions,
  type OrderWizardDraft,
} from "@/lib/order-steps";

function validArtwork() {
  return {
    fileName: "poster.pdf",
    contentType: "application/pdf",
    sizeBytes: 12_000,
  };
}

function validProof() {
  return {
    fileName: "final-view.png",
    contentType: "image/png",
    sizeBytes: 8_000,
  };
}

function baseDraft(overrides: Partial<OrderWizardDraft> = {}): OrderWizardDraft {
  return {
    step: 1,
    paperSize: "A4",
    customWidth: "",
    customHeight: "",
    inkColorCount: 2,
    copyQuantity: 50,
    file: validArtwork(),
    proofFile: validProof(),
    signedIn: false,
    fulfillmentMethod: "meetup",
    fulfillAddress: "某街 1 號",
    guestName: "林同學",
    guestEmail: "lin@example.com",
    guestPhone: "91234567",
    checkoutMethod: "stripe",
    ...overrides,
  };
}

describe("validatePrintConditions", () => {
  it("requires ink, artwork, and a valid custom size, and does not widen quantity choices", () => {
    expect(validatePrintConditions(baseDraft()).ok).toBe(true);
    expect(validatePrintConditions(baseDraft({ inkColorCount: 0 }))).toEqual({
      ok: false,
      error: "請選 1 到 3 色。",
    });
    expect(validatePrintConditions(baseDraft({ file: null }))).toEqual({
      ok: false,
      error: "請選擇分色稿（PDF 或 AI）。",
    });
    expect(validatePrintConditions(baseDraft({ proofFile: null }))).toEqual({
      ok: false,
      error: "請上傳完稿預覽 PNG，方便對照最終效果。",
    });
    expect(
      validatePrintConditions(
        baseDraft({ paperSize: "custom", customWidth: "10", customHeight: "10" }),
      ).ok,
    ).toBe(false);
    expect(validatePrintConditions(baseDraft({ copyQuantity: 50 })).ok).toBe(true);
  });
});

describe("validateOrderDetails", () => {
  it("keeps guest and member XOR and existing fulfillment rules", () => {
    expect(validateOrderDetails(baseDraft({ fulfillmentMethod: null })).ok).toBe(false);
    expect(validateOrderDetails(baseDraft({ fulfillmentMethod: "meetup", fulfillAddress: "" })).ok).toBe(
      false,
    );
    expect(validateOrderDetails(baseDraft({ signedIn: false, guestEmail: "not-an-email" })).ok).toBe(
      false,
    );
    expect(validateOrderDetails(baseDraft({ signedIn: false })).ok).toBe(true);
    expect(
      validateOrderDetails(
        baseDraft({
          signedIn: true,
          fulfillmentMethod: "pickup",
          guestName: "",
          guestEmail: "",
          guestPhone: "",
        }),
      ).ok,
    ).toBe(true);
  });
});

describe("order step navigation", () => {
  it("hides payment until step 3 and refuses checkout before then", () => {
    expect(paymentControlsVisible(1)).toBe(false);
    expect(paymentControlsVisible(2)).toBe(false);
    expect(paymentControlsVisible(3)).toBe(true);

    const step1 = baseDraft({ step: 1 });
    expect(canStartCheckout(step1, true)).toEqual({
      ok: false,
      error: "請先完成前面的步驟，再到付款。",
    });
    const step2 = baseDraft({ step: 2 });
    expect(canStartCheckout(step2, true)).toEqual({
      ok: false,
      error: "請先完成前面的步驟，再到付款。",
    });
    expect(canStartCheckout(baseDraft({ step: 3 }), true).ok).toBe(true);
    expect(canStartCheckout(baseDraft({ step: 3, checkoutMethod: "payme" }), false)).toEqual({
      ok: false,
      error: "PayMe 尚未設定。不會把這張訂單標成已付款。",
    });
  });

  it("blocks next until the current step is valid, and keeps entered values when going back", () => {
    const blocked = goToNextOrderStep(baseDraft({ step: 1, file: null }));
    expect(blocked.ok).toBe(false);
    expect(paymentControlsVisible(1)).toBe(false);

    const afterPrint = goToNextOrderStep(baseDraft({ step: 1, checkoutMethod: "payme" }));
    expect(afterPrint.ok).toBe(true);
    if (!afterPrint.ok) throw new Error("expected to advance");
    expect(afterPrint.draft.step).toBe(2);
    expect(afterPrint.draft.file?.fileName).toBe("poster.pdf");
    expect(afterPrint.draft.guestName).toBe("林同學");
    expect(afterPrint.draft.checkoutMethod).toBe("payme");
    expect(paymentControlsVisible(afterPrint.draft.step)).toBe(false);

    const blockedDetails = goToNextOrderStep({ ...afterPrint.draft, fulfillmentMethod: null });
    expect(blockedDetails.ok).toBe(false);

    const afterDetails = goToNextOrderStep(afterPrint.draft);
    expect(afterDetails.ok).toBe(true);
    if (!afterDetails.ok) throw new Error("expected to reach payment");
    expect(afterDetails.draft.step).toBe(3);
    expect(paymentControlsVisible(afterDetails.draft.step)).toBe(true);
    expect(canStartCheckout(afterDetails.draft, true).ok).toBe(true);

    const backToDetails = goToPreviousOrderStep(afterDetails.draft);
    expect(backToDetails.step).toBe(2);
    expect(backToDetails.guestName).toBe("林同學");
    expect(backToDetails.fulfillAddress).toBe("某街 1 號");
    expect(backToDetails.checkoutMethod).toBe("payme");
    expect(backToDetails.file?.fileName).toBe("poster.pdf");
    expect(paymentControlsVisible(backToDetails.step)).toBe(false);
    expect(canStartCheckout(backToDetails, true).ok).toBe(false);

    const backToPrint = goToPreviousOrderStep(backToDetails);
    expect(backToPrint.step).toBe(1);
    expect(backToPrint.copyQuantity).toBe(50);
    expect(backToPrint.guestName).toBe("林同學");
    expect(paymentControlsVisible(backToPrint.step)).toBe(false);
  });
});
