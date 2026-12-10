import { describe, expect, it } from "vitest";

import { getSiteNavItems, isOrdersListPath } from "@/lib/site-nav";
import type { Actor } from "@/lib/types";

const member: Actor = {
  id: "user-1",
  email: "member@example.com",
  displayName: "林同學",
  role: "customer",
  source: "demo",
};

const admin: Actor = {
  ...member,
  id: "admin-1",
  email: "admin@example.com",
  displayName: "店長",
  role: "admin",
};

function labels(pathname: string, user: Actor | null) {
  return getSiteNavItems({ pathname, user }).map((item) => item.label);
}

function link(pathname: string, href: string, user: Actor | null = null) {
  const item = getSiteNavItems({ pathname, user }).find((entry) => entry.kind === "link" && entry.href === href);
  if (!item || item.kind !== "link") {
    throw new Error(`missing link ${href}`);
  }
  return item;
}

describe("isOrdersListPath", () => {
  it("treats order list and detail paths as orders, but not the new-order form", () => {
    expect(isOrdersListPath("/orders")).toBe(true);
    expect(isOrdersListPath("/orders/abc")).toBe(true);
    expect(isOrdersListPath("/orders/new")).toBe(false);
    expect(isOrdersListPath("/orders/new/preview")).toBe(false);
    expect(isOrdersListPath("/")).toBe(false);
  });
});

describe("getSiteNavItems", () => {
  it("lists public destinations plus login and the order button for a guest", () => {
    expect(labels("/", null)).toEqual(["首頁", "什麼是孔版", "關於", "訂單", "登入", "下單"]);
  });

  it("replaces login with the member name and logout when signed in", () => {
    expect(labels("/member", member)).toEqual(["首頁", "什麼是孔版", "關於", "訂單", "林同學", "登出", "下單"]);
  });

  it("adds the shop admin link only for admins", () => {
    expect(labels("/admin", admin)).toEqual(["首頁", "什麼是孔版", "關於", "訂單", "店務", "店長", "登出", "下單"]);
  });

  it("marks the current page, and keeps 下單 distinct from the orders list", () => {
    expect(link("/", "/").active).toBe(true);
    expect(link("/orders/new", "/orders").active).toBe(false);
    const orderCta = link("/orders/new", "/orders/new");
    expect(orderCta.active).toBe(true);
    expect(orderCta.emphasis).toBe(true);
    expect(link("/orders/abc", "/orders", member).active).toBe(true);
    expect(link("/risograph", "/risograph").active).toBe(true);
    expect(link("/", "/risograph").active).toBe(false);
  });
});
