export type SiteNavLink = {
  href: string;
  label: string;
  active: boolean;
};

function isSection(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function getSiteNavItems(pathname: string): SiteNavLink[] {
  const isNewOrder = isSection(pathname, "/orders/new");
  return [
    { href: "/", label: "首頁", active: pathname === "/" },
    { href: "/risograph", label: "印刷與素材", active: isSection(pathname, "/risograph") },
    { href: "/orders/new", label: "下單", active: isNewOrder },
    {
      href: "/member",
      label: "會員",
      active: isSection(pathname, "/member") || pathname === "/login" ||
        pathname === "/reset-password" || (isSection(pathname, "/orders") && !isNewOrder),
    },
  ];
}
