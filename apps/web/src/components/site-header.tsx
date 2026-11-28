"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { useStudio } from "@/components/studio-provider";
import { STUDIO_EN, STUDIO_NAME } from "@/lib/brand";

export function SiteHeader() {
  const { user, logout } = useStudio();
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
    <header ref={headerRef} className="sticky top-0 z-20 border-b-2 border-foreground bg-background">
      <div className="bg-foreground text-background">
        <p className="mx-auto max-w-6xl px-6 py-3 text-center text-xs font-black tracking-[0.22em]">
          紙張 → 墨色 → 印量 → 稿件 → 付款
        </p>
      </div>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-6 py-5">
        <Link href="/" className="min-w-0">
          <span className="block text-[10px] font-black tracking-[0.28em]">{STUDIO_EN}</span>
          <span className="block truncate text-xl font-black">{STUDIO_NAME}</span>
        </Link>
        <nav className="flex flex-wrap items-center justify-end gap-5 text-sm font-black">
          <Link href="/">首頁</Link>
          <Link href="/guide">印刷說明</Link>
          <Link href="/about">關於</Link>
          <Link href="/orders/new">下單</Link>
          <Link href="/orders">訂單</Link>
          {user?.role === "admin" ? <Link href="/admin">店務</Link> : null}
          {user ? (
            <>
              <Link href="/member">{user.displayName}</Link>
              <button type="button" onClick={() => void logout()}>
                登出
              </button>
            </>
          ) : (
            <Button asChild size="sm" variant="accent">
              <Link href="/login">登入</Link>
            </Button>
          )}
        </nav>
      </div>
    </header>
  );
}
