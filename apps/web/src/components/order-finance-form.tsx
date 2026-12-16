"use client";

import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { centsToDollarInput, formatHkd, parseDollarInput } from "@/lib/money";
import { matchPaperStock, type PaperAllocationView, type PaperStockView } from "@/lib/paper-inventory";
import { grossProfitCents } from "@/lib/profit";
import type { Order, PrintStatus } from "@/lib/types";

const STATUSES: PrintStatus[] = ["pending", "printing", "completed"];

export function OrderFinanceForm({
  order,
  paperAllocation,
  onUpdated,
}: {
  order: Order;
  paperAllocation?: PaperAllocationView | null;
  onUpdated: (order: Order, extras?: { paperAllocation?: PaperAllocationView | null }) => void;
}) {
  const [status, setStatus] = useState<PrintStatus>(order.status);
  const [revenue, setRevenue] = useState(centsToDollarInput(order.revenueCents));
  const [ink, setInk] = useState(centsToDollarInput(order.inkCostCents));
  const [paper, setPaper] = useState(centsToDollarInput(order.paperCostCents));
  const [other, setOther] = useState(centsToDollarInput(order.otherCostCents));
  const [inkDirty, setInkDirty] = useState(false);
  const [paperDirty, setPaperDirty] = useState(false);
  const [otherDirty, setOtherDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [stock, setStock] = useState<PaperStockView[] | null>(null);
  const [allocation, setAllocation] = useState<PaperAllocationView | null>(paperAllocation ?? null);
  const [paperStockId, setPaperStockId] = useState(paperAllocation?.paperStockId ?? "");
  const [wasteSheets, setWasteSheets] = useState(String(paperAllocation?.wasteSheets ?? 0));
  const [sourceNote, setSourceNote] = useState(paperAllocation?.sourceNote ?? "");

  const orderVersion = JSON.stringify([
    order.id, order.updatedAt, order.status, order.revenueCents,
    order.inkCostCents, order.paperCostCents, order.otherCostCents,
  ]);
  const [previousOrderVersion, setPreviousOrderVersion] = useState(orderVersion);

  if (orderVersion !== previousOrderVersion) {
    setPreviousOrderVersion(orderVersion);
    setStatus(order.status);
    setRevenue(centsToDollarInput(order.revenueCents));
    setInk(centsToDollarInput(order.inkCostCents));
    setPaper(centsToDollarInput(order.paperCostCents));
    setOther(centsToDollarInput(order.otherCostCents));
    setInkDirty(false);
    setPaperDirty(false);
    setOtherDirty(false);
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/paper")
      .then(async (response) => {
        const body = (await response.json()) as {
          stock?: PaperStockView[];
          allocations?: PaperAllocationView[];
          error?: string;
        };
        if (!response.ok) throw new Error(body.error ?? "讀取紙張庫存失敗。");
        return body;
      })
      .then((paperBody) => {
        if (cancelled) return;
        setStock(paperBody.stock ?? []);
        const found = (paperBody.allocations ?? []).find((item) => item.orderId === order.id);
        if (found) {
          setAllocation(found);
          setPaperStockId((current) => current || found.paperStockId);
          setWasteSheets((current) => (current === "0" && found.wasteSheets ? String(found.wasteSheets) : current));
          setSourceNote((current) => current || found.sourceNote || "");
        }
      })
      .catch(() => {
        if (!cancelled) setStock([]);
      });
    return () => {
      cancelled = true;
    };
  }, [order.id]);

  const preview = previewProfit({ revenue, ink, paper, other });
  const willStockOut = status === "printing" || status === "completed";
  const match = useMemo(() => (stock ? matchPaperStock(order, stock) : null), [order, stock]);
  const candidates = useMemo(() => {
    if (!stock) return [];
    if (allocation) return stock.filter((item) => item.active || item.id === allocation.paperStockId);
    if (match?.kind === "choice_required") {
      const allowed = new Set(match.candidates.map((item) => item.id));
      return stock.filter((item) => allowed.has(item.id));
    }
    if (match?.kind === "unique") return stock.filter((item) => item.id === match.stock.id);
    return stock.filter((item) => item.active);
  }, [allocation, match, stock]);
  const locked = allocation?.deducted === true;
  const showPaperFields = willStockOut || Boolean(allocation);

  async function save() {
    setError(null);
    setNotice(null);
    const body: Record<string, number | PrintStatus | string | null> = { status };
    const revenueParsed = parseDollarInput(revenue);
    if (!revenueParsed.ok) {
      setError(revenueParsed.error);
      return;
    }
    body.revenueCents = revenueParsed.cents;
    const costFields = [
      ["inkCostCents", ink, "墨水成本", inkDirty],
      ["paperCostCents", paper, "紙張成本", paperDirty],
      ["otherCostCents", other, "其他成本", otherDirty],
    ] as const;
    for (const [key, value, , dirty] of costFields) {
      if (!dirty) continue;
      const parsed = parseDollarInput(value);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      body[key] = parsed.cents;
    }
    if (showPaperFields && !locked) {
      if (paperStockId) body.paperStockId = paperStockId;
      const waste = Number(wasteSheets);
      if (wasteSheets.trim() !== "") {
        if (!Number.isInteger(waste) || waste < 0) {
          setError("過版／對位張數必須是 0 或正整數。");
          return;
        }
        body.wasteSheets = waste;
      }
      if (sourceNote.trim()) body.sourceNote = sourceNote.trim();
    }
    setSaving(true);
    try {
      const response = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as {
        error?: string;
        order?: Order;
        inkDeductionMessage?: string | null;
        paperDeductionMessage?: string | null;
        paperAllocation?: PaperAllocationView | null;
        paperCandidates?: PaperStockView[];
      };
      if (!response.ok || !payload.order) {
        if (payload.paperCandidates) setStock(payload.paperCandidates);
        setError(payload.error ?? "儲存失敗。");
        return;
      }
      const messages = [payload.inkDeductionMessage, payload.paperDeductionMessage].filter(
        (item): item is string => Boolean(item),
      );
      if (messages.length > 0) setNotice(messages.join(" "));
      if (payload.paperAllocation) {
        setAllocation(payload.paperAllocation);
        setPaperStockId(payload.paperAllocation.paperStockId);
        setWasteSheets(String(payload.paperAllocation.wasteSheets));
        setSourceNote(payload.paperAllocation.sourceNote ?? "");
      }
      onUpdated(payload.order, { paperAllocation: payload.paperAllocation ?? allocation });
    } catch {
      setError("儲存失敗。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          <Label>印製狀態</Label>
          <select
            className="h-10 rounded-md border-2 border-foreground bg-card px-3 text-sm"
            value={status}
            onChange={(event) => setStatus(parseStatus(event.target.value))}
          >
            {STATUSES.map((item) => (
              <option key={item} value={item}>
                {item === "pending" ? "待印 / pending" : item === "printing" ? "印製中 / printing" : "完成 / completed"}
              </option>
            ))}
          </select>
        </label>
        <MoneyField label="營收 revenue（元）" value={revenue} onChange={setRevenue} />
        <MoneyField
          label="墨水成本 ink_cost（元）"
          value={ink}
          onChange={(value) => {
            setInk(value);
            setInkDirty(true);
          }}
        />
        <MoneyField
          label="紙張成本 paper_cost（元）"
          value={paper}
          onChange={(value) => {
            setPaper(value);
            setPaperDirty(true);
          }}
        />
        <MoneyField
          label="其他成本（元）"
          value={other}
          onChange={(value) => {
            setOther(value);
            setOtherDirty(true);
          }}
        />
      </div>
      {showPaperFields ? (
        <div className="grid gap-3 rounded-md border-2 border-foreground bg-muted p-3">
          <p className="font-black">紙張出庫</p>
          {locked && allocation ? (
            <p className="text-sm leading-6">
              已指定 {allocation.label}
              {allocation.wasteSheets > 0 ? `，過版／對位 ${allocation.wasteSheets} 張` : ""}
              {allocation.sourceNote ? `。${allocation.sourceNote}` : "。"}
              此單已出過庫，不會再扣。
            </p>
          ) : (
            <>
              <p className="text-sm leading-6">
                {match?.kind === "unique" && !allocation
                  ? `此尺寸只有一種庫存，將扣「${match.stock.size === "custom" ? "自訂" : match.stock.size} ${match.stock.gsm} gsm ${match.stock.colorType}」。可改選或記入過版張數。`
                  : order.paperSize === "custom"
                    ? "自訂尺寸請選擇要扣的庫存，並可註記從哪一種大紙裁切。公開下單不必選紙種。"
                    : "同一尺寸若有多種紙，請在出庫前選好。可同時記入過版／對位張數。"}
                {` 印量 ${order.copyQuantity} 張。`}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 sm:col-span-2">
                  <Label>要扣的紙張</Label>
                  <select
                    className="h-10 rounded-md border-2 border-foreground bg-card px-3 text-sm"
                    value={paperStockId}
                    onChange={(event) => setPaperStockId(event.target.value)}
                  >
                    <option value="">{match?.kind === "unique" ? "使用唯一相符的庫存" : "請選擇"}</option>
                    {candidates.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}（剩餘 {item.remainingSheets} 張
                        {item.flag === "ok" ? "" : item.flag === "low" ? "，將盡" : "，缺紙"}
                        {item.unitPriceCents === null ? "，未設定例子單價" : ""}）
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1">
                  <Label>過版／對位額外張數</Label>
                  <Input inputMode="numeric" value={wasteSheets} onChange={(event) => setWasteSheets(event.target.value)} />
                </label>
                <label className="grid gap-1">
                  <Label>裁切來源註記（選填）</Label>
                  <Input
                    value={sourceNote}
                    placeholder="例如：裁自 A3 80 gsm 白"
                    onChange={(event) => setSourceNote(event.target.value)}
                  />
                </label>
              </div>
            </>
          )}
        </div>
      ) : null}
      <p className="text-sm">
        毛利 gross profit：{" "}
        <strong className={preview !== null && preview < 0 ? "text-destructive" : ""}>
          {preview === null ? "—" : formatHkd(preview)}
        </strong>
        <span className="text-muted-foreground">（營收 − 墨水 − 紙張 − 其他，儲存後以伺服器結果為準）</span>
      </p>
      {notice ? <p className="text-sm font-bold">{notice}</p> : null}
      {error ? <p className="text-sm font-bold text-destructive">{error}</p> : null}
      <div>
        <Button type="submit" disabled={saving}>
          {saving ? "儲存中…" : "儲存成本與狀態"}
        </Button>
      </div>
    </form>
  );
}

function MoneyField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-1">
      <Label>{label}</Label>
      <Input inputMode="decimal" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function previewProfit(input: { revenue: string; ink: string; paper: string; other: string }) {
  const revenue = parseDollarInput(input.revenue);
  const ink = parseDollarInput(input.ink);
  const paper = parseDollarInput(input.paper);
  const other = parseDollarInput(input.other);
  if (!revenue.ok || !ink.ok || !paper.ok || !other.ok) return null;
  return grossProfitCents({
    revenueCents: revenue.cents,
    inkCostCents: ink.cents,
    paperCostCents: paper.cents,
    otherCostCents: other.cents,
  });
}

function parseStatus(value: string): PrintStatus {
  switch (value) {
    case "pending":
    case "printing":
    case "completed":
      return value;
    default:
      return "pending";
  }
}
