import { describe, expect, it } from "vitest";

import { getSiteNavItems } from "@/lib/site-nav";

describe("getSiteNavItems", () => {
  it.each(["/", "/login", "/member", "/admin"])("keeps the public menu fixed on %s", (pathname) => {
    expect(getSiteNavItems(pathname).map((item) => item.label)).toEqual(["首頁", "印刷與素材", "下單", "會員"]);
  });

  it.each([
    ["/", "/"],
    ["/risograph", "/risograph"],
    ["/orders/new", "/orders/new"],
    ["/orders/abc", "/member"],
    ["/orders/newspaper", "/member"],
    ["/orders", "/member"],
    ["/login", "/member"],
    ["/reset-password", "/member"],
    ["/member", "/member"],
    ["/admin", undefined],
  ])("marks the current section for %s", (pathname, href) => {
    expect(getSiteNavItems(pathname).filter((item) => item.active).map((item) => item.href))
      .toEqual(href ? [href] : []);
  });
});
