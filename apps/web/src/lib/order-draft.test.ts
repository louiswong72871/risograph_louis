import { describe, expect, it } from "vitest";
import { DRAFT_LIFETIME_MS, parseOrderDraft } from "@/lib/order-draft";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-validation";

const now = 1_000_000_000;
const draft = () => ({
  version: 1, savedAt: now, paperSize: "custom", customWidth: "123", customHeight: "234",
  selectedColors: ["black"], copyQuantity: 50, method: "stripe",
  file: { bytes: new Blob(["pdf contents"], { type: "application/pdf" }), name: "印稿.pdf", lastModified: now - 100 },
});

describe("order draft restored after external login", () => {
  it("preserves custom dimensions and actual file contents through structured storage", async () => {
    const stored = structuredClone(draft());
    const restored = parseOrderDraft(stored, now + 100);
    expect(restored?.customWidth).toBe("123");
    expect(restored?.customHeight).toBe("234");
    expect(restored?.selectedColors).toEqual(["black"]);
    expect(restored?.file?.name).toBe("印稿.pdf");
    expect(await restored?.file?.bytes.text()).toBe("pdf contents");
    expect(restored?.file?.bytes.type).toBe("application/pdf");
  });

  it("allows an incomplete selection without inventing a file or completed dimensions", () => {
    const restored = parseOrderDraft({ ...draft(), customWidth: "", customHeight: "", selectedColors: [], file: null }, now);
    expect(restored?.selectedColors).toEqual([]);
    expect(restored?.file).toBeNull();
    expect(restored?.customWidth).toBe("");
  });

  it("rejects expired drafts, future timestamps and unsupported versions", () => {
    expect(parseOrderDraft(draft(), now + DRAFT_LIFETIME_MS)).toBeNull();
    expect(parseOrderDraft({ ...draft(), savedAt: now + 1 }, now)).toBeNull();
    expect(parseOrderDraft({ ...draft(), version: 2 }, now)).toBeNull();
  });

  it("rejects unknown sizes, duplicate or unknown inks, and unsupported quantities", () => {
    for (const invalid of [{ paperSize: "B4" }, { selectedColors: ["black", "black"] }, { selectedColors: ["unknown"] }, { copyQuantity: 0 }, { method: "unknown" }]) {
      expect(parseOrderDraft({ ...draft(), ...invalid }, now)).toBeNull();
    }
  });

  it("does not restore prices, a paid flag, identities, or an old order id", () => {
    const restored = parseOrderDraft({ ...draft(), revenueCents: 1, paymentStatus: "paid", createdOrderId: "old", userId: "other" }, now);
    expect(restored).not.toHaveProperty("revenueCents");
    expect(restored).not.toHaveProperty("paymentStatus");
    expect(restored).not.toHaveProperty("createdOrderId");
    expect(restored).not.toHaveProperty("userId");
  });

  it("rejects missing bytes, spoofed file types and oversized stored files", () => {
    expect(parseOrderDraft({ ...draft(), file: { ...draft().file, bytes: null } }, now)).toBeNull();
    expect(parseOrderDraft({ ...draft(), file: { ...draft().file, bytes: new Blob(["image"], { type: "image/png" }) } }, now)).toBeNull();
    expect(parseOrderDraft({ ...draft(), file: { ...draft().file, bytes: new Blob([new Uint8Array(MAX_UPLOAD_BYTES + 1)], { type: "application/pdf" }) } }, now)).toBeNull();
  });
});
