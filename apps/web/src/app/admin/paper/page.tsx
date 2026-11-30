"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useStudio } from "@/components/studio-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PAPER_SIZES } from "@/lib/types";
import {
  DEFAULT_LOW_STOCK_THRESHOLD_SHEETS,
  paperStockFlagLabel,
  type PaperStockView,
} from "@/lib/paper-inventory";

const SIZE_OPTIONS = PAPER_SIZES;

export default function AdminPaperPage() {
  const { user, loading } = useStudio();
  const [stock, setStock] = useState<PaperStockView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (loading || user?.role !== "admin") return;
    let cancelled = false;
    fetch("/api/admin/paper")
      .then(async (response) => {
        const body = (await response.json()) as { stock?: PaperStockView[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "讀取紙張庫存失敗。");
        if (!cancelled) {
          setError(null);
          setStock(body.stock ?? []);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "讀取紙張庫存失敗。");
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
      <h1 className="mt-3 text-3xl font-black">紙張庫存</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6">
        這是小店用的張數紀錄，不是倉庫系統。紙品以尺寸、克重、紙色／紙種各記一筆。進貨在這裡入庫。訂單首次改為「印製中」或「完成」時，按印量扣張，並可記入過版／對位的額外張數；之後再改狀態不會重扣，改回「待印」也不會自動補回。若要補回，請用手動入庫。公開下單表不會要求選擇紙種。
      </p>
      {alerts.length > 0 ? (
        <div className="mt-6 border-2 border-foreground bg-accent p-4">
          <p className="font-black">缺紙或將盡</p>
          <ul className="mt-2 grid gap-1 text-sm">
            {alerts.map((item) => (
              <li key={item.id}>
                <strong>{item.label}</strong>
                {item.flag === "out" ? "：缺紙" : "：將盡"}
                {`，剩餘 ${item.remainingSheets} 張`}
                {item.active ? "" : "，已停用"}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {error ? <p className="mt-4 font-bold text-destructive">{error}</p> : null}
      {notice ? <p className="mt-4 text-sm font-bold">{notice}</p> : null}
      {stock === null && !error ? <p className="mt-6">正在讀取紙張庫存…</p> : null}
      {stock ? (
        <div className="mt-6 grid gap-4">
          <AddPaperCard
            busy={busyId === "create"}
            onBusy={setBusyId}
            onError={setError}
            onNotice={setNotice}
            onStock={setStock}
          />
          {stock.map((item) => (
            <PaperStockCard
              key={`${item.id}-${item.updatedAt}-${item.active}-${item.lowStockThresholdSheets}`}
              item={item}
              busy={busyId === item.id}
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

function AddPaperCard({
  busy,
  onBusy,
  onError,
  onNotice,
  onStock,
}: {
  busy: boolean;
  onBusy: (id: string | null) => void;
  onError: (message: string | null) => void;
  onNotice: (message: string | null) => void;
  onStock: (stock: PaperStockView[]) => void;
}) {
  const [size, setSize] = useState("A4");
  const [gsm, setGsm] = useState("80");
  const [colorType, setColorType] = useState("白");
  const [quantity, setQuantity] = useState("");
  const [threshold, setThreshold] = useState(String(DEFAULT_LOW_STOCK_THRESHOLD_SHEETS));

  async function create() {
    onBusy("create");
    onError(null);
    onNotice(null);
    try {
      const body: Record<string, unknown> = {
        size,
        gsm: Number(gsm),
        colorType,
        lowStockThresholdSheets: Number(threshold),
      };
      if (quantity.trim() !== "") body.remainingSheets = Number(quantity);
      const response = await fetch("/api/admin/paper", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as { stock?: PaperStockView[]; error?: string };
      if (!response.ok || !payload.stock) throw new Error(payload.error ?? "新增失敗。");
      onStock(payload.stock);
      onNotice("已新增紙張庫存項目。");
      setQuantity("");
    } catch (caught: unknown) {
      onError(caught instanceof Error ? caught.message : "新增失敗。");
    } finally {
      onBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">新增紙品</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          <label className="grid gap-1">
            <Label>尺寸</Label>
            <select
              className="h-10 rounded-md border-2 border-foreground bg-card px-3 text-sm"
              value={size}
              onChange={(event) => setSize(event.target.value)}
            >
              {SIZE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option === "custom" ? "自訂" : option}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            <Label>克重（gsm）</Label>
            <Input inputMode="numeric" value={gsm} onChange={(event) => setGsm(event.target.value)} />
          </label>
          <label className="grid gap-1">
            <Label>紙色／紙種</Label>
            <Input value={colorType} onChange={(event) => setColorType(event.target.value)} />
          </label>
          <label className="grid gap-1">
            <Label>初始張數（可留空）</Label>
            <Input inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </label>
          <label className="grid gap-1">
            <Label>低庫存門檻（張）</Label>
            <Input inputMode="numeric" value={threshold} onChange={(event) => setThreshold(event.target.value)} />
          </label>
        </div>
        <div>
          <Button type="button" size="sm" disabled={busy} onClick={() => void create()}>
            新增
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function PaperStockCard({
  item,
  busy,
  onBusy,
  onError,
  onNotice,
  onStock,
}: {
  item: PaperStockView;
  busy: boolean;
  onBusy: (id: string | null) => void;
  onError: (message: string | null) => void;
  onNotice: (message: string | null) => void;
  onStock: (stock: PaperStockView[]) => void;
}) {
  const [quantity, setQuantity] = useState("500");
  const [threshold, setThreshold] = useState(String(item.lowStockThresholdSheets));
  const [active, setActive] = useState(item.active);

  async function inbound(amount: number) {
    onBusy(item.id);
    onError(null);
    onNotice(null);
    try {
      const response = await fetch("/api/admin/paper", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paperStockId: item.id, quantitySheets: amount }),
      });
      const body = (await response.json()) as { stock?: PaperStockView[]; error?: string };
      if (!response.ok || !body.stock) throw new Error(body.error ?? "入庫失敗。");
      onStock(body.stock);
      onNotice(`已為${item.label}入庫 ${amount} 張。`);
    } catch (caught: unknown) {
      onError(caught instanceof Error ? caught.message : "入庫失敗。");
    } finally {
      onBusy(null);
    }
  }

  async function saveSettings() {
    onBusy(item.id);
    onError(null);
    onNotice(null);
    try {
      const response = await fetch("/api/admin/paper", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          paperStockId: item.id,
          active,
          lowStockThresholdSheets: Number(threshold),
        }),
      });
      const body = (await response.json()) as { stock?: PaperStockView[]; error?: string };
      if (!response.ok || !body.stock) throw new Error(body.error ?? "更新失敗。");
      onStock(body.stock);
      onNotice(`已更新${item.label}的設定。`);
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
          {item.label}
          <Badge variant={item.flag === "ok" ? "completed" : item.flag === "low" ? "printing" : "pending"}>
            {paperStockFlagLabel(item.flag)}
          </Badge>
          {item.active ? null : <Badge variant="pending">已停用</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <p>
          剩餘 <strong>{item.remainingSheets}</strong> 張
          {` · 門檻 ${item.lowStockThresholdSheets} 張`}
        </p>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="grid gap-1">
            <Label>入庫（張）</Label>
            <Input inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </label>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => {
              const amount = Number(quantity);
              if (!Number.isInteger(amount) || amount <= 0) {
                onError("入庫張數必須是正整數。");
                return;
              }
              void inbound(amount);
            }}
          >
            入庫
          </Button>
        </div>
        <div className="grid gap-2 sm:grid-cols-[auto_1fr_auto] sm:items-end">
          <label className="flex h-10 items-center gap-2 font-bold">
            <input
              type="checkbox"
              className="size-4 accent-foreground"
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
            />
            使用中
          </label>
          <label className="grid gap-1">
            <Label>低庫存門檻（張）</Label>
            <Input inputMode="numeric" value={threshold} onChange={(event) => setThreshold(event.target.value)} />
          </label>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void saveSettings()}>
            儲存設定
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
