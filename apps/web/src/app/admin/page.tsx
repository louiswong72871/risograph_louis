"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatTwd } from "@/lib/money";
import type { FinanceTotals } from "@/lib/types";

type Summary = {
  realized: FinanceTotals;
  unpaidCount: number;
  awaitingPaymeCount: number;
  byStatus: { pending: number; printing: number; completed: number };
};

export default function AdminHomePage() {
  const { user, loading } = useStudio();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading || user?.role !== "admin") return;
    let cancelled = false;
    fetch("/api/admin/summary")
      .then(async (response) => {
        const body = (await response.json()) as Summary & { error?: string };
        if (!response.ok) throw new Error(body.error ?? "讀取摘要失敗。");
        if (!cancelled) setSummary(body);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "讀取摘要失敗。");
      });
    return () => {
      cancelled = true;
    };
  }, [loading, user]);

  if (!loading && user?.role !== "admin") {
    return (
      <main className="mx-auto max-w-lg px-4 py-12">
        <Card>
          <CardContent className="pt-5">
            <p>需要店務管理員身分。示範模式請在登入頁選擇「以店務管理員身分繼續」。</p>
            <Button asChild className="mt-4">
              <Link href="/login">前往登入</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  const totals = summary?.realized;
  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">店務看板</h1>
          <p className="mt-1 text-sm text-muted-foreground">已入帳與示範入帳的訂單才計入營收與毛利。未付款另計。</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/admin/orders">全部訂單</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/admin/customers">顧客</Link>
          </Button>
        </div>
      </div>
      {error ? <p className="mt-4 font-bold text-destructive">{error}</p> : null}
      {!summary && !error ? <p className="mt-6">正在讀取摘要…</p> : null}
      {totals ? (
        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric title="已入帳訂單" value={String(totals.orderCount)} />
          <Metric title="營收" value={formatTwd(totals.revenueCents)} />
          <Metric title="墨水成本" value={formatTwd(totals.inkCostCents)} />
          <Metric title="毛利" value={formatTwd(totals.grossProfitCents)} emphasize />
        </section>
      ) : null}
      {summary ? (
        <p className="mt-6 text-sm">
          待印 {summary.byStatus.pending} · 印製中 {summary.byStatus.printing} · 完成 {summary.byStatus.completed} · 未付款 {summary.unpaidCount} · PayMe 待確認 {summary.awaitingPaymeCount}
          {totals ? ` · 紙張成本 ${formatTwd(totals.paperCostCents)} · 其他 ${formatTwd(totals.otherCostCents)}` : ""}
        </p>
      ) : null}
    </main>
  );
}

function Metric({ title, value, emphasize = false }: { title: string; value: string; emphasize?: boolean }) {
  return (
    <Card className={emphasize ? "bg-accent" : ""}>
      <CardHeader>
        <CardTitle className="text-sm font-bold text-muted-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="text-2xl font-black">{value}</CardContent>
    </Card>
  );
}
