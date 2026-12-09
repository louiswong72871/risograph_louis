"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

import { useStudio } from "@/components/studio-provider";
import { STUDIO_EN, STUDIO_NAME } from "@/lib/brand";

const LINKS = [
  { href: "/", label: "首頁" },
  { href: "/orders/new", label: "下單" },
] as const;

export function SiteHeader() {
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

  return (
    <header ref={headerRef} className="sticky top-0 z-20 border-b border-foreground/15 bg-background">
      <div className="flex flex-wrap items-center justify-between gap-3 px-[clamp(1rem,4vw,4rem)] py-3 md:py-4">
        <Link href="/" className="shrink-0 text-primary" aria-label={`${STUDIO_NAME}首頁`}>
          <span className="font-latin block text-[10px]">{STUDIO_EN}</span>
          <span className="block text-base font-black sm:text-xl">{STUDIO_NAME}</span>
        </Link>
        <nav className="flex flex-wrap items-center gap-1 text-sm font-bold md:gap-3" aria-label="主要導覽">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} aria-current={isCurrent(pathname, link.href) ? "page" : undefined} className={linkClass(isCurrent(pathname, link.href))}>
              {link.label}
            </Link>
          ))}
          {user?.role === "admin" ? (
            <Link href="/admin" aria-current={isCurrent(pathname, "/admin") ? "page" : undefined} className={linkClass(isCurrent(pathname, "/admin"))}>
              店務
            </Link>
          ) : null}
          {user ? (
            <>
              <Link href="/member" aria-current={isCurrent(pathname, "/member") ? "page" : undefined} className={linkClass(isCurrent(pathname, "/member"))}>
                會員
              </Link>
              <button type="button" className="px-3 py-2" onClick={() => void logout()}>
                登出
              </button>
            </>
          ) : (
            <Link href="/login" aria-current={isCurrent(pathname, "/login") ? "page" : undefined} className={linkClass(isCurrent(pathname, "/login"))}>
              登入
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

function linkClass(active: boolean) {
  return active ? "px-3 py-2 text-[#bc1465]" : "px-3 py-2 hover:text-[#bc1465]";
}

function isCurrent(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  if (href === "/member") {
    return pathname === "/member" || (pathname.startsWith("/orders/") && !pathname.startsWith("/orders/new"));
  }
  if (href === "/login") return pathname === "/login" || pathname === "/reset-password";
  return pathname === href || pathname.startsWith(`${href}/`);
}
