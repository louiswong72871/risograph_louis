import { describe, expect, it } from "vitest";

import {
  contentPathForPlate,
  inkPlatesFromColors,
  normalizeInkPlates,
  parseOrderArtwork,
  plateForColor,
} from "@/lib/order-plates";
import type { Order } from "@/lib/types";

function plateBody(colorId: string, fileName: string, objectKey: string) {
  return {
    colorId,
    fileName,
    contentType: "application/pdf",
    sizeBytes: 12_000,
    objectKey,
  };
}

describe("parseOrderArtwork", () => {
  it("requires one uploaded plate for every selected color when plates are sent", () => {
    const ok = parseOrderArtwork({
      inkColorIds: ["black", "pink"],
      plates: [
        plateBody("black", "black.pdf", "orders/user/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa-black.pdf"),
        plateBody("pink", "pink.pdf", "orders/user/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb-pink.pdf"),
      ],
      fileName: "black.pdf",
      contentType: "application/pdf",
      sizeBytes: 12_000,
      objectKey: "orders/user/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa-black.pdf",
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(ok.value.mode).toBe("plates");
    expect(ok.value.plates.map((plate) => plate.colorId)).toEqual(["black", "pink"]);
    expect(ok.value.primary.safeFileName).toBe("black.pdf");

    expect(
      parseOrderArtwork({
        inkColorIds: ["black", "pink"],
        plates: [plateBody("black", "black.pdf", "orders/user/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa-black.pdf")],
        fileName: "black.pdf",
        contentType: "application/pdf",
        sizeBytes: 12_000,
        objectKey: "orders/user/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa-black.pdf",
      }),
    ).toEqual({
      ok: false,
      error: "請為每個專色上傳稿件（PDF 或 AI）。",
    });
  });

  it("keeps the single-objectKey Expo path as a legacy first plate", () => {
    const parsed = parseOrderArtwork({
      inkColorIds: ["black", "pink"],
      plates: undefined,
      fileName: "only.pdf",
      contentType: "application/pdf",
      sizeBytes: 8_000,
      objectKey: "orders/user/cccccccc-cccc-4ccc-8ccc-cccccccccccc-only.pdf",
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.mode).toBe("legacy");
    expect(parsed.value.plates).toHaveLength(1);
    expect(parsed.value.primary.colorId).toBe("black");
    expect(inkPlatesFromColors(["black", "pink"], parsed.value)).toEqual([
      {
        colorId: "black",
        position: 1,
        r2ObjectKey: "orders/user/cccccccc-cccc-4ccc-8ccc-cccccccccccc-only.pdf",
        fileName: "only.pdf",
      },
      {
        colorId: "pink",
        position: 2,
        r2ObjectKey: null,
        fileName: null,
      },
    ]);
  });
});

describe("plate helpers", () => {
  it("normalizes stored plates and resolves content paths by color", () => {
    expect(
      normalizeInkPlates(
        [
          { colorId: "pink", position: 2, r2ObjectKey: "orders/u/p.pdf", fileName: "p.pdf" },
          { colorId: "black", position: 1, r2ObjectKey: "orders/u/b.pdf", fileName: "b.pdf" },
        ],
        ["black", "pink"],
      ),
    ).toEqual([
      { colorId: "black", position: 1, r2ObjectKey: "orders/u/b.pdf", fileName: "b.pdf" },
      { colorId: "pink", position: 2, r2ObjectKey: "orders/u/p.pdf", fileName: "p.pdf" },
    ]);
    expect(contentPathForPlate("order-1")).toBe("/api/orders/order-1/file/content");
    expect(contentPathForPlate("order-1", "pink")).toBe("/api/orders/order-1/file/content?color=pink");

    const order = {
      inkColorIds: ["black", "pink"],
      inkPlates: [
        { colorId: "black", position: 1, r2ObjectKey: "orders/u/b.pdf", fileName: "b.pdf" },
        { colorId: "pink", position: 2, r2ObjectKey: "orders/u/p.pdf", fileName: "p.pdf" },
      ],
      r2ObjectKey: "orders/u/b.pdf",
      fileName: "b.pdf",
    } as Pick<Order, "inkPlates" | "r2ObjectKey" | "fileName" | "inkColorIds">;
    expect(plateForColor(order, "pink")).toEqual({
      colorId: "pink",
      r2ObjectKey: "orders/u/p.pdf",
      fileName: "p.pdf",
    });
    expect(plateForColor(order, null)?.fileName).toBe("b.pdf");
  });
});
