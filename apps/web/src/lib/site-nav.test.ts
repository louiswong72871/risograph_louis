import { describe, expect, it } from "vitest";

import { getAdminNavItems, getSiteNavItems, isAdminPath, isOrdersListPath } from "@/lib/site-nav";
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

const PUBLIC_PATHS = ["/", "/risograph", "/about", "/orders", "/orders/new", "/member"] as const;

function labels(pathname: string, user: Actor | null) {
  return getSiteNavItems({ pathname, user }).map((item) => item.label);
}

function hrefs(items: { kind: string; href?: string }[]) {
  return items.filter((item) => item.kind === "link").map((item) => item.href);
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

describe("isAdminPath", () => {
  it("matches the shop admin section only", () => {
    expect(isAdminPath("/admin")).toBe(true);
    expect(isAdminPath("/admin/orders")).toBe(true);
    expect(isAdminPath("/admin/customers/abc")).toBe(true);
    expect(isAdminPath("/")).toBe(false);
    expect(isAdminPath("/orders")).toBe(false);
    expect(isAdminPath("/administrator")).toBe(false);
  });
});

describe("getSiteNavItems", () => {
  it("lists public destinations plus login and the order button for a guest", () => {
    expect(labels("/", null)).toEqual(["首頁", "什麼是孔版", "關於", "訂單", "登入", "下單"]);
  });

  it("replaces login with the member name and logout when signed in", () => {
    expect(labels("/member", member)).toEqual(["首頁", "什麼是孔版", "關於", "訂單", "林同學", "登出", "下單"]);
  });

  it("never includes 店務 or /admin, even for a signed-in shop admin", () => {
    for (const user of [null, member, admin]) {
      const items = getSiteNavItems({ pathname: "/", user });
      expect(items.some((item) => item.kind === "link" && item.href === "/admin")).toBe(false);
      expect(items.some((item) => item.label === "店務")).toBe(false);
      expect(hrefs(items).some((href) => href === "/admin" || href?.startsWith("/admin/"))).toBe(false);
    }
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

describe("getAdminNavItems", () => {
  it("lists shop tools plus login when signed out, or logout when signed in", () => {
    expect(getAdminNavItems({ pathname: "/admin", user: null }).map((item) => item.label)).toEqual([
      "看板",
      "油墨庫存",
      "紙張庫存",
      "全部訂單",
      "網站內容",
      "顧客",
      "登入",
    ]);
    expect(getAdminNavItems({ pathname: "/admin", user: admin }).map((item) => item.label)).toEqual([
      "看板",
      "油墨庫存",
      "紙張庫存",
      "全部訂單",
      "網站內容",
      "顧客",
      "登出",
    ]);
  });

  it("does not include public visitor destinations or a member-page link", () => {
    const items = getAdminNavItems({ pathname: "/admin/orders", user: admin });
    for (const href of PUBLIC_PATHS) {
      expect(hrefs(items)).not.toContain(href);
    }
    expect(items.some((item) => item.label === "店務")).toBe(false);
  });

  it("marks the current shop tool, and only the dashboard on /admin itself", () => {
    const dashboard = getAdminNavItems({ pathname: "/admin", user: admin }).find(
      (item) => item.kind === "link" && item.href === "/admin",
    );
    const ordersOnDashboard = getAdminNavItems({ pathname: "/admin", user: admin }).find(
      (item) => item.kind === "link" && item.href === "/admin/orders",
    );
    const orders = getAdminNavItems({ pathname: "/admin/orders", user: admin }).find(
      (item) => item.kind === "link" && item.href === "/admin/orders",
    );
    const customers = getAdminNavItems({ pathname: "/admin/customers/abc", user: admin }).find(
      (item) => item.kind === "link" && item.href === "/admin/customers",
    );
    expect(dashboard && dashboard.kind === "link" && dashboard.active).toBe(true);
    expect(ordersOnDashboard && ordersOnDashboard.kind === "link" && ordersOnDashboard.active).toBe(false);
    expect(orders && orders.kind === "link" && orders.active).toBe(true);
    expect(customers && customers.kind === "link" && customers.active).toBe(true);
  });
});
