import { describe, expect, it } from "vitest";

import type { InkColorId } from "@/lib/ink-colors";
import {
  artworkSlotsForColors,
  canLeaveSpecPage,
  canStartCheckout,
  isArtworkSectionComplete,
  isFulfillmentSectionComplete,
  isInkSectionComplete,
  isPaperSectionComplete,
  isQuantitySectionComplete,
  limitSelectedInks,
  needsOrderDetailsSection,
  nextConfiguratorSection,
  paperSizeForDimensions,
  shouldAutoAdvanceSection,
  toggleSelectedInk,
  validateOrderDetails,
  validatePrintConditions,
  type OrderWizardDraft,
} from "@/lib/order-steps";

function validArtwork(fileName = "poster.pdf") {
  return {
    fileName,
    contentType: "application/pdf",
    sizeBytes: 12_000,
  };
}

function baseDraft(overrides: Partial<OrderWizardDraft> = {}): OrderWizardDraft {
  return {
    paperSize: "A4",
    customWidth: "210",
    customHeight: "297",
    inkColorCount: 2,
    inkColorIds: ["black", "pink"],
    copyQuantity: 50,
    artworkByColor: {
      black: validArtwork("black.pdf"),
      pink: validArtwork("pink.pdf"),
    },
    signedIn: true,
    fulfillmentMethod: "meetup",
    fulfillAddress: "某街 1 號",
    fulfillAt: "2099-01-15T10:00:00.000Z",
    guestName: "林同學",
    guestEmail: "lin@example.com",
    guestPhone: "91234567",
    checkoutMethod: "stripe",
    ...overrides,
  };
}

describe("validatePrintConditions", () => {
  it("allows guest specifications before artwork but requires files for checkout", () => {
    const guest = baseDraft({ signedIn: false, artworkByColor: {} });
    expect(canLeaveSpecPage(guest).ok).toBe(true);
    expect(canLeaveSpecPage({ ...guest, inkColorIds: [] }).ok).toBe(false);
    expect(canStartCheckout(guest, true).ok).toBe(false);
    expect(canStartCheckout({ ...guest, signedIn: true }, true).ok).toBe(false);
  });
  it("requires ink count, matching inks, a file for each colour, and a valid custom size, and does not widen quantity choices", () => {
    expect(validatePrintConditions(baseDraft()).ok).toBe(true);
    expect(validatePrintConditions(baseDraft({ inkColorCount: 0 }))).toEqual({
      ok: false,
      error: "請選 1 到 3 色。",
    });
    expect(validatePrintConditions(baseDraft({ inkColorIds: ["black"], artworkByColor: { black: validArtwork() } }))).toEqual({
      ok: false,
      error: "所選墨色數量必須與色數相同。",
    });
    expect(
      validatePrintConditions(
        baseDraft({
          artworkByColor: { black: validArtwork("black.pdf"), pink: null },
        }),
      ),
    ).toEqual({
      ok: false,
      error: "請為每個專色上傳稿件（PDF 或 AI）。",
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
  it("requires a signed-in member and existing fulfillment rules, including a handover time", () => {
    expect(validateOrderDetails(baseDraft({ fulfillmentMethod: null })).ok).toBe(false);
    expect(validateOrderDetails(baseDraft({ fulfillmentMethod: "meetup", fulfillAddress: "" })).ok).toBe(
      false,
    );
    expect(validateOrderDetails(baseDraft({ fulfillAt: "" }))).toEqual({
      ok: false,
      error: "請選擇交收時間。",
    });
    expect(validateOrderDetails(baseDraft({ fulfillAt: "2020-01-01T00:00:00.000Z" }))).toEqual({
      ok: false,
      error: "請選擇尚未過去的交收時間。",
    });
    expect(
      validateOrderDetails(
        baseDraft({
          fulfillmentMethod: "mail",
          fulfillAddress: "九龍某道 1 號",
          fulfillAt: "",
        }),
      ).ok,
    ).toBe(true);
    expect(
      validateOrderDetails(baseDraft({ fulfillmentMethod: "mail", fulfillAddress: "", fulfillAt: "" })),
    ).toEqual({ ok: false, error: "請填寫郵寄地址。" });
    expect(validateOrderDetails(baseDraft({ signedIn: false, guestEmail: "not-an-email" }))).toEqual({
      ok: false,
      error: "請先登入或註冊。",
    });
    expect(validateOrderDetails(baseDraft({ signedIn: false, guestName: "", guestEmail: "", guestPhone: "" }))).toEqual({
      ok: false,
      error: "請先登入或註冊。",
    });
    expect(validateOrderDetails(baseDraft({ signedIn: false })).ok).toBe(false);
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

describe("canStartCheckout", () => {
  it("gates pay on print conditions and order details, not on a wizard step", () => {
    expect(canStartCheckout(baseDraft(), true).ok).toBe(true);
    expect(canStartCheckout(baseDraft({ inkColorIds: ["black"] }), true).ok).toBe(false);
    expect(canStartCheckout(baseDraft({ fulfillmentMethod: null }), true).ok).toBe(false);
    expect(canStartCheckout(baseDraft({ fulfillAt: "" }), true).ok).toBe(false);
    expect(canStartCheckout(baseDraft({ signedIn: false, guestName: "", guestEmail: "", guestPhone: "" }), true)).toEqual({
      ok: false,
      error: "請先登入或註冊。",
    });
    expect(canStartCheckout(baseDraft({ signedIn: false }), true).ok).toBe(false);
    expect(canLeaveSpecPage(baseDraft({ signedIn: false, guestName: "", guestEmail: "", guestPhone: "" })).ok).toBe(
      true,
    );
    expect(canLeaveSpecPage(baseDraft({ fulfillmentMethod: null })).ok).toBe(true);
    expect(canStartCheckout(baseDraft({ checkoutMethod: "payme" }), false)).toEqual({
      ok: false,
      error: "PayMe 尚未設定。不會把這張訂單標成已付款。",
    });
    expect(canStartCheckout(baseDraft({ checkoutMethod: "payme" }), true).ok).toBe(true);
  });
});

describe("ink count limits and artwork slots", () => {
  it("limits how many inks can be selected and trims extras when the count drops", () => {
    const picked: InkColorId[] = ["black", "pink"];
    const blocked = toggleSelectedInk(picked, "blue", 2);
    expect(blocked.selected).toEqual(["black", "pink"]);
    expect(blocked.error).toBe("最多 2 色。");

    const added = toggleSelectedInk(picked, "blue", 3);
    expect(added.selected).toEqual(["black", "pink", "blue"]);
    expect(added.error).toBeUndefined();

    expect(limitSelectedInks(["black", "pink", "blue"], 2)).toEqual(["black", "pink"]);
    expect(limitSelectedInks(["black", "pink"], 1)).toEqual(["black"]);
    expect(isInkSectionComplete(2, ["black"])).toBe(false);
    expect(isInkSectionComplete(2, ["black", "pink"])).toBe(true);
    expect(isInkSectionComplete(2, [])).toBe(false);
  });

  it("builds one artwork slot per selected ink", () => {
    expect(artworkSlotsForColors([])).toEqual([]);
    expect(artworkSlotsForColors(["black", "pink"])).toEqual([
      { id: "black", name: "黑" },
      { id: "pink", name: "螢光粉" },
    ]);
    expect(artworkSlotsForColors(["yellow"]).map((slot) => slot.id)).toEqual(["yellow"]);
    expect(
      isArtworkSectionComplete(["black", "pink"], {
        black: validArtwork("black.pdf"),
        pink: validArtwork("pink.pdf"),
      }),
    ).toBe(true);
    expect(
      isArtworkSectionComplete(["black", "pink"], {
        black: validArtwork("black.pdf"),
      }),
    ).toBe(false);
    expect(isArtworkSectionComplete([], {})).toBe(false);
  });
});

describe("auto-advance conditions", () => {
  it("completes paper only when an A3–A6 chip is chosen, not from custom millimetres alone", () => {
    expect(isPaperSectionComplete("A3")).toBe(true);
    expect(isPaperSectionComplete("A4")).toBe(true);
    expect(isPaperSectionComplete("A5")).toBe(true);
    expect(isPaperSectionComplete("A6")).toBe(true);
    expect(isPaperSectionComplete("custom")).toBe(false);
    expect(paperSizeForDimensions("210", "297")).toBe("A4");
    expect(paperSizeForDimensions("211", "297")).toBe("custom");
  });

  it("does not treat choosing 1/2/3 colours as completing the ink section", () => {
    expect(isInkSectionComplete(1, [])).toBe(false);
    expect(isInkSectionComplete(2, ["black"])).toBe(false);
    expect(isInkSectionComplete(3, ["black", "pink"])).toBe(false);
    expect(isInkSectionComplete(1, ["black"])).toBe(true);
  });

  it("completes quantity only on the existing 10 / 50 / 100 options", () => {
    expect(isQuantitySectionComplete(10)).toBe(true);
    expect(isQuantitySectionComplete(50)).toBe(true);
    expect(isQuantitySectionComplete(100)).toBe(true);
    expect(isQuantitySectionComplete(49)).toBe(false);
  });

  it("advances only when the current section becomes complete, and not when editing an already complete one", () => {
    expect(
      shouldAutoAdvanceSection({
        section: "paper",
        currentSection: "paper",
        wasComplete: false,
        isComplete: true,
      }),
    ).toBe(true);
    expect(
      shouldAutoAdvanceSection({
        section: "paper",
        currentSection: "paper",
        wasComplete: true,
        isComplete: true,
      }),
    ).toBe(false);
    expect(
      shouldAutoAdvanceSection({
        section: "inks",
        currentSection: "paper",
        wasComplete: false,
        isComplete: true,
      }),
    ).toBe(false);
    expect(
      shouldAutoAdvanceSection({
        section: "quantity",
        currentSection: "quantity",
        wasComplete: false,
        isComplete: false,
      }),
    ).toBe(false);
    expect(
      shouldAutoAdvanceSection({
        section: "inks",
        currentSection: "inks",
        wasComplete: true,
        isComplete: false,
      }),
    ).toBe(false);
    expect(
      shouldAutoAdvanceSection({
        section: "artwork",
        currentSection: "artwork",
        wasComplete: false,
        isComplete: true,
      }),
    ).toBe(true);
  });

  it("moves from fulfillment into order details only when contact or address fields are still required", () => {
    expect(isFulfillmentSectionComplete(null, "2099-01-15T10:00:00.000Z")).toBe(false);
    expect(isFulfillmentSectionComplete("pickup", "")).toBe(false);
    expect(isFulfillmentSectionComplete("pickup", "2020-01-01T00:00:00.000Z")).toBe(false);
    expect(isFulfillmentSectionComplete("pickup", "2099-01-15T10:00:00.000Z")).toBe(true);
    expect(isFulfillmentSectionComplete("meetup", "2099-01-15T10:00:00.000Z")).toBe(true);
    expect(isFulfillmentSectionComplete("mail", "")).toBe(true);
    expect(needsOrderDetailsSection({ signedIn: false, fulfillmentMethod: "pickup" })).toBe(true);
    expect(needsOrderDetailsSection({ signedIn: false, fulfillmentMethod: "meetup" })).toBe(true);
    expect(needsOrderDetailsSection({ signedIn: true, fulfillmentMethod: "pickup" })).toBe(false);
    expect(needsOrderDetailsSection({ signedIn: true, fulfillmentMethod: "meetup" })).toBe(true);
    expect(needsOrderDetailsSection({ signedIn: true, fulfillmentMethod: "mail" })).toBe(true);
    expect(nextConfiguratorSection("fulfillment", { signedIn: true, fulfillmentMethod: "pickup" })).toBe(null);
    expect(nextConfiguratorSection("fulfillment", { signedIn: true, fulfillmentMethod: "meetup" })).toBe(null);
    expect(nextConfiguratorSection("fulfillment", { signedIn: true, fulfillmentMethod: "mail" })).toBe(null);
    expect(nextConfiguratorSection("fulfillment", { signedIn: false, fulfillmentMethod: "pickup" })).toBe(null);
    expect(nextConfiguratorSection("details", { signedIn: false, fulfillmentMethod: "meetup" })).toBe(null);
    expect(nextConfiguratorSection("artwork", { signedIn: true, fulfillmentMethod: "pickup" })).toBe(null);
  });
});
