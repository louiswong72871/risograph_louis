"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { PngFrame } from "@/components/png-frame";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PrintStatusCounts } from "@/lib/admin-summary";
import { formatHkd } from "@/lib/money";
import type { FinanceTotals } from "@/lib/types";

type Summary = {
  realized: FinanceTotals;
  unpaidCount: number;
  awaitingPaymeCount: number;
  byStatus: PrintStatusCounts;
  allByStatus: PrintStatusCounts;
};

export default function AdminHomePage() {
  const { user, loading } = useStudio();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [excludeDemo, setExcludeDemo] = useState(false);

  useEffect(() => {
    if (loading || user?.role !== "admin") return;
    let cancelled = false;
    const query = new URLSearchParams();
    if (from) query.set("from", from);
    if (to) query.set("to", to);
    if (excludeDemo) query.set("excludeDemo", "true");
    fetch(`/api/admin/summary?${query.toString()}`)
      .then(async (response) => {
        const body = (await response.json()) as Summary & { error?: string };
        if (!response.ok) throw new Error(body.error ?? "讀取摘要失敗。");
        if (!cancelled) {
          setError(null);
          setSummary(body);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "讀取摘要失敗。");
      });
    return () => {
      cancelled = true;
    };
  }, [loading, user, from, to, excludeDemo]);

  if (!loading && user?.role !== "admin") {
    return (
      <main className="mx-auto max-w-lg px-6 py-12">
        <Card>
          <CardContent className="grid gap-4 pt-5">
            <PngFrame alt="店務看板" className="aspect-[4/3]" />
            <Button asChild>
              <Link href="/login">登入</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  const totals = summary?.realized;
  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">店務</h1>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/admin/orders">全部訂單</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/admin/content">網站內容</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/admin/customers">顧客</Link>
          </Button>
        </div>
      </div>
      <PngFrame alt="店務看板" className="mt-6 aspect-[4/3] max-w-xs" />
      <div className="mt-6 flex flex-wrap items-end gap-4">
        <label className="grid gap-1">
          <Label>起日（香港時間）</Label>
          <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className="grid gap-1">
          <Label>迄日（香港時間）</Label>
          <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </label>
        <label className="flex h-10 items-center gap-2 text-sm font-bold">
          <input
            type="checkbox"
            className="size-4 accent-foreground"
            checked={excludeDemo}
            onChange={(event) => setExcludeDemo(event.target.checked)}
          />
          排除示範入帳
        </label>
      </div>
      {error ? <p className="mt-4 font-bold text-destructive">{error}</p> : null}
      {!summary && !error ? <p className="mt-6">正在讀取摘要…</p> : null}
      {totals ? (
        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Metric title="已入帳訂單" value={String(totals.orderCount)} />
          <Metric title="營收" value={formatHkd(totals.revenueCents)} />
          <Metric title="墨水成本" value={formatHkd(totals.inkCostCents)} />
          <Metric title="毛利" value={formatHkd(totals.grossProfitCents)} emphasize />
        </section>
      ) : null}
      {summary ? (
        <div className="mt-6 grid gap-1 text-sm">
          <p>
            已入帳的印製狀態：{statusLine(summary.byStatus)}
            {totals ? ` · 紙張成本 ${formatHkd(totals.paperCostCents)} · 其他 ${formatHkd(totals.otherCostCents)}` : ""}
          </p>
          <p>
            全部訂單的印製狀態：{statusLine(summary.allByStatus)} · 未付款 {summary.unpaidCount} ·{" "}
            <Link href="/admin/orders?payment=awaiting_payme" className="font-bold underline underline-offset-2">
              PayMe 待確認 {summary.awaitingPaymeCount}
            </Link>
          </p>
        </div>
      ) : null}
    </main>
  );
}

function statusLine(counts: PrintStatusCounts): string {
  return `待印 ${counts.pending} · 印製中 ${counts.printing} · 完成 ${counts.completed}`;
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
