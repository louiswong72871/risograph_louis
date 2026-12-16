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
import { inkStockFlagLabel, type InkStockView } from "@/lib/ink-inventory";
import { paperStockFlagLabel, type PaperStockView } from "@/lib/paper-inventory";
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
  const [inkAlerts, setInkAlerts] = useState<InkStockView[] | null>(null);
  const [paperAlerts, setPaperAlerts] = useState<PaperStockView[] | null>(null);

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

  useEffect(() => {
    if (loading || user?.role !== "admin") return;
    let cancelled = false;
    fetch("/api/admin/ink")
      .then(async (response) => {
        const body = (await response.json()) as { stock?: InkStockView[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "讀取油墨庫存失敗。");
        if (!cancelled) setInkAlerts((body.stock ?? []).filter((item) => item.flag !== "ok"));
      })
      .catch(() => {
        if (!cancelled) setInkAlerts(null);
      });
    fetch("/api/admin/paper")
      .then(async (response) => {
        const body = (await response.json()) as { stock?: PaperStockView[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "讀取紙張庫存失敗。");
        if (!cancelled) setPaperAlerts((body.stock ?? []).filter((item) => item.flag !== "ok"));
      })
      .catch(() => {
        if (!cancelled) setPaperAlerts(null);
      });
    return () => {
      cancelled = true;
    };
  }, [loading, user]);

  if (loading) {
    return <main className="mx-auto max-w-lg px-6 py-12" role="status">正在確認店務權限…</main>;
  }

  if (user?.role !== "admin") {
    return (
      <main className="mx-auto max-w-lg px-6 py-12">
        <Card>
          <CardContent className="grid gap-4 pt-5">
            <PngFrame alt="店務看板" className="aspect-[4/3]" />
            {user ? (
              <p role="status">此帳戶沒有店務權限。</p>
            ) : (
              <Button asChild>
                <Link href="/login?next=%2Fadmin">登入</Link>
              </Button>
            )}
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
            <Link href="/admin/ink">油墨庫存</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/admin/paper">紙張庫存</Link>
          </Button>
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
      {(inkAlerts && inkAlerts.length > 0) || (paperAlerts && paperAlerts.length > 0) ? (
        <div className="mt-6 border-2 border-foreground bg-accent p-4">
          <p className="font-black">庫存提醒</p>
          {inkAlerts && inkAlerts.length > 0 ? (
            <p className="mt-2 text-sm">
              油墨：
              {inkAlerts.map((item) => `${item.name}（${inkStockFlagLabel(item.flag)}，剩餘 ${item.remainingMl} 毫升）`).join("、")}
              。
              <Link href="/admin/ink" className="font-bold underline underline-offset-2">
                前往油墨庫存
              </Link>
            </p>
          ) : null}
          {paperAlerts && paperAlerts.length > 0 ? (
            <p className="mt-2 text-sm">
              紙張：
              {paperAlerts.map((item) => `${item.label}（${paperStockFlagLabel(item.flag)}，剩餘 ${item.remainingSheets} 張）`).join("、")}
              。
              <Link href="/admin/paper" className="font-bold underline underline-offset-2">
                前往紙張庫存
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}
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
