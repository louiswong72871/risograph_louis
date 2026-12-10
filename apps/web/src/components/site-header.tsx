"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
<<<<<<< HEAD
import { useLayoutEffect, useRef } from "react";
=======
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
>>>>>>> origin/main

import { useStudio } from "@/components/studio-provider";
import { STUDIO_EN, STUDIO_NAME } from "@/lib/brand";
import { ORDER_STEP_FLOW_LABEL } from "@/lib/order-steps";
import { getSiteNavItems, type SiteNavItem } from "@/lib/site-nav";
import { cn } from "@/lib/utils";

<<<<<<< HEAD
const LINKS = [
  { href: "/", label: "首頁" },
  { href: "/orders/new", label: "下單" },
] as const;

export function SiteHeader() {
=======
const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function getFocusable(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) => element.tabIndex !== -1 && !element.hasAttribute("disabled"),
  );
}

export function SiteHeader({ studioName = STUDIO_NAME }: { studioName?: string }) {
>>>>>>> origin/main
  const { user, logout } = useStudio();
  const pathname = usePathname();
  const headerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }
  const items = getSiteNavItems({ pathname, user });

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

  useEffect(() => {
    const onResize = () => {
      if (window.matchMedia("(min-width: 768px)").matches) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    const menuButton = menuButtonRef.current;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        return;
      }
      if (event.key !== "Tab") return;
      const root = drawerRef.current;
      if (!root) return;
      const focusable = getFocusable(root);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
      menuButton?.focus();
    };
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
<<<<<<< HEAD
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
=======
    <header ref={headerRef} className="sticky top-0 z-20 border-b-2 border-foreground bg-background">
      <div className="page-pad flex items-center justify-between gap-4 py-4">
        <Link href="/" className="min-w-0 text-primary">
          <span className="font-display block text-[11px] tracking-[0.18em] uppercase">{STUDIO_EN}</span>
          <span className="block truncate text-lg font-black sm:text-xl">{studioName}</span>
        </Link>
        <nav className="hidden flex-wrap items-center justify-end gap-x-1 gap-y-2 text-xs font-black tracking-wide md:flex" aria-label="主要導覽">
          <NavItems items={items} logout={logout} />
>>>>>>> origin/main
        </nav>
        <Button
          ref={menuButtonRef}
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 md:hidden"
          aria-expanded={menuOpen}
          aria-controls={menuId}
          aria-haspopup="dialog"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <MenuGlyph />
          選單
        </Button>
      </div>
      {pathname.startsWith("/orders/new") ? (
        <p className="page-pad border-t border-foreground/15 bg-muted py-1.5 text-center text-[10px] font-bold tracking-[0.28em]">
          {ORDER_STEP_FLOW_LABEL}
        </p>
      ) : null}
      {menuOpen ? (
        <div className="md:hidden">
          <button
            type="button"
            className="fixed inset-0 z-30 cursor-default bg-foreground/40 motion-safe:animate-[nav-backdrop-in_180ms_ease-out]"
            aria-label="關閉選單"
            tabIndex={-1}
            onClick={closeMenu}
          />
          <div
            ref={drawerRef}
            id={menuId}
            role="dialog"
            aria-modal="true"
            aria-label="網站選單"
            className="fixed inset-y-0 right-0 z-40 flex w-[min(20rem,88vw)] flex-col border-l-2 border-foreground bg-background motion-safe:animate-[nav-drawer-in_180ms_ease-out]"
          >
            <div className="flex items-center justify-between gap-3 border-b-2 border-foreground px-4 py-4">
              <span className="font-display text-[11px] tracking-[0.18em] text-primary uppercase">{STUDIO_EN}</span>
              <Button ref={closeButtonRef} type="button" variant="outline" size="sm" onClick={closeMenu}>
                關閉
              </Button>
            </div>
            <nav className="flex flex-1 flex-col gap-1 overflow-y-auto p-4 text-sm font-black tracking-wide" aria-label="主要導覽">
              <NavItems items={items} logout={logout} stacked onNavigate={closeMenu} />
            </nav>
          </div>
        </div>
      ) : null}
    </header>
  );
}

<<<<<<< HEAD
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
=======
function NavItems({
  items,
  logout,
  stacked = false,
  onNavigate,
}: {
  items: SiteNavItem[];
  logout: () => void | Promise<void>;
  stacked?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <>
      {items.map((item) => {
        if (item.kind === "action") {
          return (
            <button
              key={item.id}
              type="button"
              className={cn("px-2.5 py-1 text-left", stacked && "min-h-11 w-full px-3 py-3")}
              onClick={() => {
                onNavigate?.();
                void logout();
              }}
            >
              {item.label}
            </button>
          );
        }

        if (item.emphasis) {
          return (
            <Button key={item.href} asChild size={stacked ? "lg" : "sm"} className={cn(stacked ? "mt-2 w-full" : "ml-1")}>
              <Link
                href={item.href}
                aria-current={item.active ? "page" : undefined}
                onClick={onNavigate}
              >
                {item.label}
              </Link>
            </Button>
          );
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={item.active ? "page" : undefined}
            onClick={onNavigate}
            className={cn(
              item.active ? "bg-primary px-2.5 py-1 text-primary-foreground" : "px-2.5 py-1",
              stacked && "min-h-11 w-full px-3 py-3",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

function MenuGlyph() {
  return (
    <span className="flex h-3.5 w-4 flex-col justify-between" aria-hidden="true">
      <span className="block h-0.5 w-full bg-current" />
      <span className="block h-0.5 w-full bg-current" />
      <span className="block h-0.5 w-full bg-current" />
    </span>
  );
>>>>>>> origin/main
}
