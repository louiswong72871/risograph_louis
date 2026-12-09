"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, FileText } from "lucide-react";
import { MemberAuthForm } from "@/components/member-auth-form";
import { PaymentBadge, StatusBadge } from "@/components/status-badge";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { paperSizeLabel } from "@/lib/labels";
import { formatTwd } from "@/lib/money";
import type { Order } from "@/lib/types";

export default function MemberPage() {
  const { user, loading } = useStudio();
  const [result, setResult] = useState<{ userId: string; orders: Order[]; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const userId = user?.id;
  const current = result?.userId === userId ? result : null;

  useEffect(() => {
    if (loading || !userId) return;
    let cancelled = false;
    fetch("/api/orders")
      .then(async (response) => {
        const body = (await response.json()) as { orders?: Order[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "讀取訂單失敗。");
        if (!cancelled) setResult({ userId, orders: body.orders ?? [] });
      })
      .catch((caught: unknown) => {
        if (!cancelled) setResult({ userId, orders: [], error: caught instanceof Error ? caught.message : "讀取訂單失敗。" });
      });
    return () => { cancelled = true; };
  }, [loading, userId, attempt]);

  if (loading) return <main className="site-copy py-16"><p role="status">正在載入會員資料…</p></main>;
  if (!user) return <main className="mx-auto max-w-lg px-6 py-12"><MemberAuthForm returnTo="/member" /></main>;

  const orders = [...(current?.orders ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <main className="site-copy py-10 md:py-16">
      <header className="grid gap-5 border-b-2 border-foreground pb-8 md:grid-cols-[1fr_auto] md:items-end">
        <div className="grid min-w-0 gap-3"><h1 className="misregister text-4xl font-black md:text-6xl">會員</h1><p className="break-all text-lg font-bold">{user.displayName}</p><p className="break-all text-sm">{user.email}</p></div>
        <Link href="/orders/new" className="flex w-fit items-center gap-6 bg-secondary px-6 py-4 font-bold text-secondary-foreground">建立印單 <ArrowUpRight aria-hidden="true" size={20} /></Link>
      </header>
      <section className="grid gap-5 pt-8" aria-labelledby="orders-heading">
        <h2 id="orders-heading" className="text-2xl font-black">我的印單</h2>
        {!current ? <p role="status">正在讀取訂單…</p> : current.error ? (
          <div className="grid gap-3"><p role="alert" className="text-destructive">{current.error}</p><Button variant="outline" className="w-fit" onClick={() => { setResult(null); setAttempt((n) => n + 1); }}>重新讀取</Button></div>
        ) : orders.length === 0 ? (
          <div className="grid gap-3 border border-foreground/30 bg-card p-6"><FileText aria-hidden="true" size={32} /><p className="font-bold">目前沒有印單。</p><p>選擇紙張、墨色和印量，開始你的第一張印單。</p><Button asChild className="w-fit text-foreground"><Link href="/orders/new">開始下單</Link></Button></div>
        ) : (
          <ul className="divide-y divide-foreground/20 border-y border-foreground/30">
            {orders.map((order) => (
              <li key={order.id} className="grid min-w-0 gap-4 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="flex min-w-0 items-start gap-4">
                  <FileText size={26} className="mt-1 shrink-0" aria-hidden="true" />
                  <div className="grid min-w-0 gap-2">
                    <Link href={`/orders/${order.id}`} className="break-all text-base font-black underline-offset-4 hover:underline">{order.fileName ?? "未命名稿件"}</Link>
                    <p className="text-sm">{paperSizeLabel(order.paperSize, order)} · {order.inkColorCount} 色 · {order.copyQuantity} 張</p>
                    <p className="text-xs">{new Date(order.createdAt).toLocaleDateString("zh-Hant", { timeZone: "Asia/Hong_Kong" })} · {order.id.slice(0, 8).toUpperCase()}</p>
                    <div className="flex flex-wrap gap-2"><PaymentBadge status={order.paymentStatus} />{order.paymentStatus === "paid" || order.paymentStatus === "demo" ? <StatusBadge status={order.status} /> : null}</div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-4 sm:grid sm:justify-items-end">
                  <strong className="text-lg tabular-nums">{formatTwd(order.revenueCents)}</strong>
                  <Button asChild variant="outline"><Link href={`/orders/${order.id}`}>{order.paymentStatus === "unpaid" ? "查看及付款" : "查看印單"}</Link></Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
