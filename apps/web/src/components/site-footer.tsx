"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { isAdminPath } from "@/lib/site-nav";

export function SiteFooter({ studioName }: { studioName: string }) {
  const pathname = usePathname();
  const admin = isAdminPath(pathname);

  return (
    <footer className="bg-secondary text-secondary-foreground">
      <div className="page-pad flex w-full flex-wrap items-center justify-between gap-4 py-6 text-sm font-black">
        <span>{studioName}</span>
        <span className="max-w-md text-xs font-medium">
          實體印刷品依 Apple App Store 3.1.3(e)，付款使用 Stripe 或 PayMe。
        </span>
        {admin ? null : <Link href="/orders/new">建立印單 →</Link>}
      </div>
    </footer>
  );
}
