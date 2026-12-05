import type { Actor } from "@/lib/types";

export type SiteNavLink = {
  kind: "link";
  href: string;
  label: string;
  active: boolean;
  emphasis?: boolean;
};

export type SiteNavAction = {
  kind: "action";
  id: "logout";
  label: string;
};

export type SiteNavItem = SiteNavLink | SiteNavAction;

export function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

export function isOrdersListPath(pathname: string): boolean {
  return pathname === "/orders" || (pathname.startsWith("/orders/") && !pathname.startsWith("/orders/new"));
}

export function getSiteNavItems(input: { pathname: string; user: Actor | null }): SiteNavItem[] {
  const { pathname, user } = input;
  const items: SiteNavItem[] = [
    { kind: "link", href: "/", label: "首頁", active: pathname === "/" },
    { kind: "link", href: "/risograph", label: "什麼是孔版", active: pathname.startsWith("/risograph") },
    { kind: "link", href: "/about", label: "關於", active: pathname.startsWith("/about") },
    { kind: "link", href: "/orders", label: "訂單", active: isOrdersListPath(pathname) },
  ];

  if (user) {
    items.push({
      kind: "link",
      href: "/member",
      label: user.displayName,
      active: pathname.startsWith("/member"),
    });
    items.push({ kind: "action", id: "logout", label: "登出" });
  } else {
    items.push({ kind: "link", href: "/login", label: "登入", active: pathname.startsWith("/login") });
  }

  items.push({
    kind: "link",
    href: "/orders/new",
    label: "下單",
    active: pathname.startsWith("/orders/new"),
    emphasis: true,
  });

  return items;
}

export function getAdminNavItems(input: { pathname: string; user: Actor | null }): SiteNavItem[] {
  const { pathname, user } = input;
  const items: SiteNavItem[] = [
    { kind: "link", href: "/admin", label: "看板", active: pathname === "/admin" },
    { kind: "link", href: "/admin/ink", label: "油墨庫存", active: pathname.startsWith("/admin/ink") },
    { kind: "link", href: "/admin/paper", label: "紙張庫存", active: pathname.startsWith("/admin/paper") },
    { kind: "link", href: "/admin/orders", label: "全部訂單", active: pathname.startsWith("/admin/orders") },
    { kind: "link", href: "/admin/content", label: "網站內容", active: pathname.startsWith("/admin/content") },
    { kind: "link", href: "/admin/customers", label: "顧客", active: pathname.startsWith("/admin/customers") },
  ];

  if (user) {
    items.push({ kind: "action", id: "logout", label: "登出" });
  } else {
    items.push({ kind: "link", href: "/login", label: "登入", active: pathname.startsWith("/login") });
  }

  return items;
}
