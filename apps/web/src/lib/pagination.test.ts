import { describe, expect, it } from "vitest";

import { pageWindow } from "@/lib/pagination";

const items = Array.from({ length: 25 }, (_, index) => index + 1);

describe("pageWindow", () => {
  it("returns the requested page and the total page count", () => {
    const window = pageWindow(items, 2, 10);
    expect(window.page).toBe(2);
    expect(window.pageCount).toBe(3);
    expect(window.rows).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  });

  it("keeps the last page when the requested page is past the end", () => {
    const window = pageWindow(items, 9, 10);
    expect(window.page).toBe(3);
    expect(window.rows).toEqual([21, 22, 23, 24, 25]);
  });

  it("returns one empty page when there are no rows", () => {
    const window = pageWindow([], 4, 10);
    expect(window).toEqual({ page: 1, pageCount: 1, rows: [] });
  });
});
