"use client";

import Link from "next/link";

import { Button } from "@/components/ui/button";
import { useStudio } from "@/components/studio-provider";
import { STUDIO_EN, STUDIO_NAME } from "@/lib/brand";

export function SiteHeader() {
  const { user, logout } = useStudio();
  return (
    <header className="sticky top-0 z-20 border-b-2 border-foreground bg-[#fffaf2]/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="min-w-0">
          <span className="block text-[10px] font-bold tracking-[0.22em] text-secondary">{STUDIO_EN}</span>
          <span className="block truncate text-lg font-black">{STUDIO_NAME}</span>
        </Link>
        <nav className="flex flex-wrap items-center justify-end gap-2">
          <Button asChild variant="ghost" size="sm">
            <Link href="/orders/new">下單</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/orders">我的訂單</Link>
          </Button>
          {user?.role === "admin" ? (
            <Button asChild variant="outline" size="sm">
              <Link href="/admin">店務</Link>
            </Button>
          ) : null}
          {user ? (
            <Button variant="secondary" size="sm" onClick={() => void logout()}>
              登出
            </Button>
          ) : (
            <Button asChild size="sm">
              <Link href="/login">登入</Link>
            </Button>
          )}
        </nav>
      </div>
    </header>
  );
}
