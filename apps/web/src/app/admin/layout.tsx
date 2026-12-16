"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { useStudio } from "@/components/studio-provider";

const pages = [
  ["/admin", "店務看板"],
  ["/admin/orders", "訂單"],
  ["/admin/customers", "會員"],
  ["/admin/paper", "紙張"],
  ["/admin/ink", "油墨"],
  ["/admin/content", "網站內容"],
] as const;

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, loading } = useStudio();

  if (loading) return <main className="p-8" role="status">正在讀取店務頁面…</main>;
  if (user?.role !== "admin") {
    return <main className="p-8">需要店務管理員身分。 <Link className="underline" href="/login">登入</Link></main>;
  }
  return (
    <div className="mx-auto grid max-w-[96rem] md:grid-cols-[13rem_minmax(0,1fr)]">
      <aside className="border-b-2 border-foreground md:border-r-2 md:border-b-0">
        <nav aria-label="店務導覽" className="flex flex-wrap gap-1 p-4 md:sticky md:top-[var(--site-header,0px)] md:flex-col">
          {pages.map(([href, label]) => {
            const active = pathname === href || (href !== "/admin" && pathname.startsWith(href + "/"));
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={`px-3 py-2 text-sm font-black ${active ? "text-[#b60065]" : "hover:underline"}`}>
                {label}
              </Link>
            );
          })}
        </nav>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
