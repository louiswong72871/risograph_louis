"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { useStudio } from "@/components/studio-provider";
import { STUDIO_EN, STUDIO_NAME } from "@/lib/brand";

export function SiteHeader({ studioName = STUDIO_NAME }: { studioName?: string }) {
  const { user, logout } = useStudio();
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const apply = () => {
      document.documentElement.style.setProperty("--site-header", `${header.getBoundingClientRect().height}px`);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  const onOrders = pathname === "/orders" || (pathname.startsWith("/orders/") && !pathname.startsWith("/orders/new"));

  return (
    <header ref={headerRef} className="sticky top-0 z-20 border-b-2 border-foreground bg-background">
      <div className="page-pad flex items-center justify-between gap-4 py-4">
        <Link href="/" className="min-w-0 text-primary">
          <span className="font-display block text-[11px] tracking-[0.18em] uppercase">{STUDIO_EN}</span>
          <span className="block truncate text-lg font-black sm:text-xl">{studioName}</span>
        </Link>
        <nav className="flex flex-wrap items-center justify-end gap-x-1 gap-y-2 text-xs font-black tracking-wide">
          <NavLink href="/" active={pathname === "/"}>
            首頁
          </NavLink>
          <NavLink href="/guide" active={pathname.startsWith("/guide")}>
            印刷說明
          </NavLink>
          <NavLink href="/about" active={pathname.startsWith("/about")}>
            關於
          </NavLink>
          <NavLink href="/orders" active={onOrders}>
            訂單
          </NavLink>
          {user?.role === "admin" ? (
            <NavLink href="/admin" active={pathname.startsWith("/admin")}>
              店務
            </NavLink>
          ) : null}
          {user ? (
            <>
              <NavLink href="/member" active={pathname.startsWith("/member")}>
                {user.displayName}
              </NavLink>
              <button type="button" className="px-2.5 py-1" onClick={() => void logout()}>
                登出
              </button>
            </>
          ) : (
            <NavLink href="/login" active={pathname.startsWith("/login")}>
              登入
            </NavLink>
          )}
          <Button asChild size="sm" className="ml-1">
            <Link href="/orders/new" aria-current={pathname.startsWith("/orders/new") ? "page" : undefined}>
              下單
            </Link>
          </Button>
        </nav>
      </div>
      <p className="page-pad border-t border-foreground/15 bg-muted py-1.5 text-center text-[10px] font-bold tracking-[0.28em]">
        紙張 → 墨色 → 印量 → 稿件 → 付款
      </p>
    </header>
  );
}

function NavLink({ href, active, children }: { href: string; active: boolean; children: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={active ? "bg-primary px-2.5 py-1 text-primary-foreground" : "px-2.5 py-1"}
    >
      {children}
    </Link>
  );
}
