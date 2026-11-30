"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useStudio } from "@/components/studio-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inkColorById } from "@/lib/ink-colors";
import {
  INK_BOTTLE_ML,
  INK_USAGE_ML_PER_COLOR_PER_COPY,
  inkStockFlagLabel,
  type InkStockView,
} from "@/lib/ink-inventory";

export default function AdminInkPage() {
  const { user, loading } = useStudio();
  const [stock, setStock] = useState<InkStockView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (loading || user?.role !== "admin") return;
    let cancelled = false;
    fetch("/api/admin/ink")
      .then(async (response) => {
        const body = (await response.json()) as { stock?: InkStockView[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "讀取油墨庫存失敗。");
        if (!cancelled) {
          setError(null);
          setStock(body.stock ?? []);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "讀取油墨庫存失敗。");
      });
    return () => {
      cancelled = true;
    };
  }, [loading, user]);

  if (!loading && user?.role !== "admin") {
    return (
      <main className="mx-auto max-w-lg px-6 py-12">
        <p>需要店務管理員身分。</p>
        <Button asChild className="mt-4">
          <Link href="/login">登入</Link>
        </Button>
      </main>
    );
  }

  const alerts = (stock ?? []).filter((item) => item.flag !== "ok");

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <Button asChild variant="ghost" size="sm">
        <Link href="/admin">回店務看板</Link>
      </Button>
      <h1 className="mt-3 text-3xl font-black">油墨庫存</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6">
        這是小店用的約略餘量，不是倉庫系統。進貨在這裡入庫。訂單首次改為「印製中」或「完成」時，每色按印量扣除{" "}
        {INK_USAGE_ML_PER_COLOR_PER_COPY} 毫升／張；之後再改狀態不會重扣，改回「待印」也不會自動補回。若要補回，請用手動入庫。
      </p>
      {alerts.length > 0 ? (
        <div className="mt-6 border-2 border-foreground bg-accent p-4">
          <p className="font-black">缺色或將盡</p>
          <ul className="mt-2 grid gap-1 text-sm">
            {alerts.map((item) => (
              <li key={item.colorId}>
                <strong>{item.name}</strong>
                {item.flag === "out" ? "：缺色" : "：將盡"}
                {`，剩餘 ${item.remainingMl} 毫升`}
                {item.hasDrum ? "" : "，尚未有色鼓"}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {error ? <p className="mt-4 font-bold text-destructive">{error}</p> : null}
      {notice ? <p className="mt-4 text-sm font-bold">{notice}</p> : null}
      {stock === null && !error ? <p className="mt-6">正在讀取油墨庫存…</p> : null}
      {stock ? (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {stock.map((item) => (
            <InkStockCard
              key={`${item.colorId}-${item.updatedAt}-${item.hasDrum}-${item.lowStockThresholdMl}`}
              item={item}
              busy={busyId === item.colorId}
              onBusy={setBusyId}
              onError={setError}
              onNotice={setNotice}
              onStock={setStock}
            />
          ))}
        </div>
      ) : null}
    </main>
  );
}

function InkStockCard({
  item,
  busy,
  onBusy,
  onError,
  onNotice,
  onStock,
}: {
  item: InkStockView;
  busy: boolean;
  onBusy: (id: string | null) => void;
  onError: (message: string | null) => void;
  onNotice: (message: string | null) => void;
  onStock: (stock: InkStockView[]) => void;
}) {
  const [quantity, setQuantity] = useState(String(INK_BOTTLE_ML));
  const [threshold, setThreshold] = useState(String(item.lowStockThresholdMl));
  const [hasDrum, setHasDrum] = useState(item.hasDrum);

  async function inbound(amount: number) {
    onBusy(item.colorId);
    onError(null);
    onNotice(null);
    try {
      const response = await fetch("/api/admin/ink", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ colorId: item.colorId, quantityMl: amount }),
      });
      const body = (await response.json()) as { stock?: InkStockView[]; error?: string };
      if (!response.ok || !body.stock) throw new Error(body.error ?? "入庫失敗。");
      onStock(body.stock);
      onNotice(`已為${item.name}入庫 ${amount} 毫升。`);
    } catch (caught: unknown) {
      onError(caught instanceof Error ? caught.message : "入庫失敗。");
    } finally {
      onBusy(null);
    }
  }

  async function saveSettings() {
    onBusy(item.colorId);
    onError(null);
    onNotice(null);
    try {
      const response = await fetch("/api/admin/ink", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          colorId: item.colorId,
          hasDrum,
          lowStockThresholdMl: Number(threshold),
        }),
      });
      const body = (await response.json()) as { stock?: InkStockView[]; error?: string };
      if (!response.ok || !body.stock) throw new Error(body.error ?? "更新失敗。");
      onStock(body.stock);
      onNotice(`已更新${item.name}的色鼓與門檻。`);
    } catch (caught: unknown) {
      onError(caught instanceof Error ? caught.message : "更新失敗。");
    } finally {
      onBusy(null);
    }
  }

  return (
    <Card className={item.flag === "ok" ? "" : "bg-accent"}>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <span
            className="inline-block size-5 border-2 border-foreground"
            style={{ backgroundColor: inkColorById(item.colorId).hex }}
            aria-hidden
          />
          {item.name}
          <Badge variant={item.flag === "ok" ? "completed" : item.flag === "low" ? "printing" : "pending"}>
            {inkStockFlagLabel(item.flag)}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <p>
          剩餘約 <strong>{item.remainingMl}</strong> 毫升
          {item.hasDrum ? " · 已有色鼓" : " · 尚未有色鼓"}
          {` · 門檻 ${item.lowStockThresholdMl} 毫升`}
        </p>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <label className="grid gap-1">
            <Label>入庫（毫升）</Label>
            <Input
              inputMode="numeric"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </label>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => {
              const amount = Number(quantity);
              if (!Number.isInteger(amount) || amount <= 0) {
                onError("入庫數量必須是正整數毫升。");
                return;
              }
              void inbound(amount);
            }}
          >
            入庫
          </Button>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void inbound(INK_BOTTLE_ML)}>
            入一瓶（{INK_BOTTLE_ML} 毫升）
          </Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-[auto_1fr_auto] sm:items-end">
          <label className="flex h-10 items-center gap-2 font-bold">
            <input
              type="checkbox"
              className="size-4 accent-foreground"
              checked={hasDrum}
              onChange={(event) => setHasDrum(event.target.checked)}
            />
            已有色鼓
          </label>
          <label className="grid gap-1">
            <Label>低庫存門檻（毫升）</Label>
            <Input
              inputMode="numeric"
              value={threshold}
              onChange={(event) => setThreshold(event.target.value)}
            />
          </label>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void saveSettings()}>
            儲存設定
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
