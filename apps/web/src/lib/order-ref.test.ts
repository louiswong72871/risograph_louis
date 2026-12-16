import { describe, expect, it } from "vitest";

import { formatOrderRef, hongKongOrderYear, orderDisplayRef } from "@/lib/order-ref";

describe("hongKongOrderYear", () => {
  it("uses the Asia/Hong_Kong calendar year, not UTC", () => {
    // 2026-12-31 16:30 UTC is already 2027-01-01 in Hong Kong.
    expect(hongKongOrderYear("2026-12-31T16:30:00.000Z")).toBe(2027);
    expect(hongKongOrderYear("2026-12-31T15:59:59.000Z")).toBe(2026);
  });
});

describe("formatOrderRef", () => {
  it("pads to three digits and does not wrap after 999", () => {
    expect(formatOrderRef(1)).toBe("Or-001");
    expect(formatOrderRef(12)).toBe("Or-012");
    expect(formatOrderRef(999)).toBe("Or-999");
    expect(formatOrderRef(1000)).toBe("Or-1000");
    expect(formatOrderRef(10001)).toBe("Or-10001");
  });

  it("rejects non-positive sequences", () => {
    expect(() => formatOrderRef(0)).toThrow();
    expect(() => formatOrderRef(-1)).toThrow();
    expect(() => formatOrderRef(1.5)).toThrow();
  });
});

describe("orderDisplayRef", () => {
  it("formats from an order-shaped object", () => {
    expect(orderDisplayRef({ orderSeq: 3 })).toBe("Or-003");
  });
});
