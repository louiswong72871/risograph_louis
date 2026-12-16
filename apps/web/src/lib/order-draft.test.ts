import { describe, expect, it } from "vitest";
import { DRAFT_LIFETIME_MS, orderDraftHasChoices, parseOrderDraft, type OrderDraftInput } from "@/lib/order-draft";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-validation";

const now = 1_000_000_000;

function pdf(contents = "pdf contents") {
  return {
    bytes: new Blob([contents], { type: "application/pdf" }),
    name: "印稿.pdf",
    lastModified: now - 100,
    contentType: "application/pdf",
  };
}

function draft() {
  return {
    version: 2 as const,
    savedAt: now,
    paperSize: "custom" as const,
    customWidth: "123",
    customHeight: "234",
    inkColorCount: 2 as const,
    selectedColors: ["black", "pink"] as const,
    copyQuantity: 50 as const,
    fulfillmentMethod: "meetup" as const,
    fulfillAddress: "九龍例子 9 號",
    fulfillAtLocal: "2026-12-19T15:30",
    phase: "account" as const,
    artwork: {
      black: pdf(),
      pink: { ...pdf("pink plate"), name: "螢光粉.ai", contentType: "application/illustrator", bytes: new Blob(["pink plate"], { type: "" }) },
    },
  };
}

const emptyInput = (): OrderDraftInput => ({
  paperSize: "A4",
  customWidth: "210",
  customHeight: "297",
  inkColorCount: 2,
  selectedColors: [],
  copyQuantity: 50,
  fulfillmentMethod: null,
  fulfillAddress: "",
  fulfillAtLocal: "",
  guestName: "",
  guestEmail: "",
  guestPhone: "",
  orderId: null,
  orderRecordKey: "",
  phase: "specs",
  artwork: {},
});

describe("order draft restored after login or register", () => {
  it("preserves specs, fulfillment and file contents", async () => {
    const stored = structuredClone(draft());
    const restored = parseOrderDraft(stored, now + 100);
    expect(restored?.draft.customWidth).toBe("123");
    expect(restored?.draft.customHeight).toBe("234");
    expect(restored?.draft.selectedColors).toEqual(["black", "pink"]);
    expect(restored?.draft.fulfillmentMethod).toBe("meetup");
    expect(restored?.draft.fulfillAddress).toBe("九龍例子 9 號");
    expect(restored?.draft.fulfillAtLocal).toBe("2026-12-19T15:30");
    expect(restored?.draft.phase).toBe("account");
    expect(restored?.artworkDropped).toBe(false);
    expect(restored?.draft.artwork.black?.name).toBe("印稿.pdf");
    expect(await restored?.draft.artwork.black?.bytes.text()).toBe("pdf contents");
    expect(await restored?.draft.artwork.pink?.bytes.text()).toBe("pink plate");
    expect(restored?.draft.artwork.pink?.contentType).toBe("application/illustrator");
  });

  it("allows an incomplete selection without inventing a file", () => {
    const restored = parseOrderDraft({
      ...draft(),
      customWidth: "",
      customHeight: "",
      inkColorCount: 1,
      selectedColors: [],
      fulfillmentMethod: null,
      fulfillAddress: "",
      fulfillAtLocal: "",
      phase: "specs",
      artwork: {},
    }, now);
    expect(restored?.draft.selectedColors).toEqual([]);
    expect(restored?.draft.artwork).toEqual({});
    expect(restored?.draft.fulfillmentMethod).toBeNull();
    expect(restored?.artworkDropped).toBe(false);
  });

  it("rejects expired drafts, future timestamps and unsupported versions", () => {
    expect(parseOrderDraft(draft(), now + DRAFT_LIFETIME_MS)).toBeNull();
    expect(parseOrderDraft({ ...draft(), savedAt: now + 1 }, now)).toBeNull();
    expect(parseOrderDraft({ ...draft(), version: 1 }, now)).toBeNull();
  });

  it("rejects unknown sizes, duplicate inks, bad quantities, fulfillment and phase", () => {
    const invalids = [
      { paperSize: "B4" },
      { selectedColors: ["black", "black"] },
      { selectedColors: ["unknown"] },
      { selectedColors: ["black", "pink", "blue"] },
      { copyQuantity: 0 },
      { fulfillmentMethod: "unknown" },
      { fulfillAtLocal: "tomorrow" },
      { phase: "pay" },
      { fulfillAddress: "x".repeat(301) },
    ];
    for (const invalid of invalids) {
      expect(parseOrderDraft({ ...draft(), ...invalid }, now)).toBeNull();
    }
  });

  it("does not restore prices, a paid flag, identities, or an old order id", () => {
    const restored = parseOrderDraft({
      ...draft(),
      revenueCents: 1,
      paymentStatus: "paid",
      createdOrderId: "old",
      userId: "other",
      method: "stripe",
    }, now);
    expect(restored).not.toHaveProperty("revenueCents");
    expect(restored?.draft).not.toHaveProperty("revenueCents");
    expect(restored?.draft).not.toHaveProperty("paymentStatus");
    expect(restored?.draft).not.toHaveProperty("createdOrderId");
    expect(restored?.draft).not.toHaveProperty("userId");
    expect(restored?.draft).not.toHaveProperty("method");
  });

  it("drops a file that cannot be kept and still restores the other choices", () => {
    const restored = parseOrderDraft({
      ...draft(),
      artwork: {
        black: { ...pdf(), bytes: null },
        pink: pdf("kept"),
      },
    }, now);
    expect(restored?.artworkDropped).toBe(true);
    expect(restored?.draft.artwork.black).toBeUndefined();
    expect(restored?.draft.selectedColors).toEqual(["black", "pink"]);
    expect(restored?.draft.fulfillAddress).toBe("九龍例子 9 號");
  });

  it("drops spoofed file types and oversized stored files", () => {
    expect(parseOrderDraft({
      ...draft(),
      inkColorCount: 1,
      selectedColors: ["black"],
      artwork: { black: { ...pdf(), bytes: new Blob(["image"], { type: "image/png" }) } },
    }, now)?.draft.artwork.black).toBeUndefined();
    expect(parseOrderDraft({
      ...draft(),
      inkColorCount: 1,
      selectedColors: ["black"],
      artwork: { black: { ...pdf(), bytes: new Blob([new Uint8Array(MAX_UPLOAD_BYTES + 1)], { type: "application/pdf" }) } },
    }, now)?.artworkDropped).toBe(true);
  });

  it("treats an untouched form as empty and a real choice as worth saving", () => {
    expect(orderDraftHasChoices(emptyInput())).toBe(false);
    expect(orderDraftHasChoices({ ...emptyInput(), paperSize: "A3", selectedColors: ["blue"] })).toBe(true);
    expect(orderDraftHasChoices({ ...emptyInput(), fulfillmentMethod: "pickup", fulfillAtLocal: "2026-12-19T15:30" })).toBe(true);
  });
});
