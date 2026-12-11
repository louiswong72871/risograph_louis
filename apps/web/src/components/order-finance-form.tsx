"use client";

import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type InkStockView } from "@/lib/ink-inventory";
import { centsToDollarInput, formatHkd, parseDollarInput } from "@/lib/money";
import { matchPaperStock, type PaperAllocationView, type PaperStockView } from "@/lib/paper-inventory";
import { grossProfitCents } from "@/lib/profit";
import type { CostSource, Order, PrintStatus } from "@/lib/types";
import { inkUsageCost, paperUsageCost } from "@/lib/usage-cost";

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
  const [inkStock, setInkStock] = useState<InkStockView[] | null>(null);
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
    Promise.all([
      fetch("/api/admin/paper").then(async (response) => {
        const body = (await response.json()) as {
          stock?: PaperStockView[];
          allocations?: PaperAllocationView[];
          error?: string;
        };
        if (!response.ok) throw new Error(body.error ?? "讀取紙張庫存失敗。");
        return body;
      }),
      fetch("/api/admin/ink").then(async (response) => {
        const body = (await response.json()) as { stock?: InkStockView[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "讀取油墨庫存失敗。");
        return body;
      }),
    ])
      .then(([paperBody, inkBody]) => {
        if (cancelled) return;
        setStock(paperBody.stock ?? []);
        setInkStock(inkBody.stock ?? []);
        const found = (paperBody.allocations ?? []).find((item) => item.orderId === order.id);
        if (found) {
          setAllocation(found);
          setPaperStockId((current) => current || found.paperStockId);
          setWasteSheets((current) => (current === "0" && found.wasteSheets ? String(found.wasteSheets) : current));
          setSourceNote((current) => current || found.sourceNote || "");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStock([]);
          setInkStock([]);
        }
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
  const selectedPaper = useMemo(() => {
    if (!stock) return null;
    if (paperStockId) return stock.find((item) => item.id === paperStockId) ?? null;
    if (allocation) return stock.find((item) => item.id === allocation.paperStockId) ?? null;
    if (match?.kind === "unique") return stock.find((item) => item.id === match.stock.id) ?? null;
    return null;
  }, [allocation, match, paperStockId, stock]);
  const parsedWaste = Number(wasteSheets);
  const wasteValue = Number.isInteger(parsedWaste) && parsedWaste >= 0 ? parsedWaste : 0;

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
          hint={costSourceHint("ink", order.inkCostSource)}
        />
        <MoneyField
          label="紙張成本 paper_cost（元）"
          value={paper}
          onChange={(value) => {
            setPaper(value);
            setPaperDirty(true);
          }}
          hint={costSourceHint("paper", order.paperCostSource)}
        />
        <MoneyField
          label="其他成本（元）"
          value={other}
          onChange={(value) => {
            setOther(value);
            setOtherDirty(true);
          }}
          hint="預設 0，只在店務輸入時記入。"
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
      <UsageCostBreakdown
        order={order}
        inkStock={inkStock}
        paperStock={selectedPaper}
        wasteSheets={wasteValue}
        paperAssigned={Boolean(selectedPaper) || Boolean(allocation)}
      />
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

function UsageCostBreakdown({
  order,
  inkStock,
  paperStock,
  wasteSheets,
  paperAssigned,
}: {
  order: Order;
  inkStock: InkStockView[] | null;
  paperStock: PaperStockView | null;
  wasteSheets: number;
  paperAssigned: boolean;
}) {
  const ink = inkUsageCost({
    colorIds: order.inkColorIds,
    copyQuantity: order.copyQuantity,
    unitPriceCentsByColor: Object.fromEntries((inkStock ?? []).map((item) => [item.colorId, item.unitPriceCents])),
  });
  const paper = paperUsageCost({
    copyQuantity: order.copyQuantity,
    wasteSheets,
    unitPriceCents: paperAssigned ? (paperStock?.unitPriceCents ?? null) : undefined,
  });

  return (
    <div className="grid gap-2 rounded-md border-2 border-foreground bg-muted p-3 text-sm">
      <p className="font-black">例子用量成本（自動計算）</p>
      <p className="text-muted-foreground leading-6">
        以下是按選色用量與指定紙張庫存算出的<strong>例子價</strong>，不是工作室真實進貨價，也不是價目收入。扣庫寫入成本時會用這些數字；若店務改過成本欄，不會在扣庫時自動改回。
      </p>
      <ul className="grid gap-1">
        {ink.lines.map((line) => (
          <li key={line.colorId}>
            {line.name} {line.usageMl} ml × 例子價{" "}
            {line.unitPriceCents === null ? "（尚未設定單價）" : formatHkd(line.unitPriceCents)}
            {line.lineCostCents === null ? "" : ` ＝ ${formatHkd(line.lineCostCents)}`}
          </li>
        ))}
        {ink.ok ? (
          <li>
            油墨合計 <strong>{formatHkd(ink.totalCents)}</strong>
          </li>
        ) : (
          <li className="font-bold">有墨色尚未設定例子單價，不能自動計算油墨成本。</li>
        )}
        {paper.ok ? (
          <li>
            {paperStock ? `${paperStock.label} ` : ""}
            {paper.totalSheets} 張（印量 {paper.printSheets}
            {paper.wasteSheets > 0 ? ` + 過版 ${paper.wasteSheets}` : ""}）× 例子價 {formatHkd(paper.unitPriceCents)} ＝{" "}
            <strong>{formatHkd(paper.totalCents)}</strong>
          </li>
        ) : paper.reason === "paper_unassigned" ? (
          <li className="font-bold">尚未指定要扣的紙張庫存，不能按用量計算紙張成本。</li>
        ) : (
          <li className="font-bold">
            {paperStock ? `${paperStock.label} ` : ""}尚未設定例子單價，不能自動計算紙張成本。
          </li>
        )}
      </ul>
    </div>
  );
}

function costSourceHint(kind: "ink" | "paper", source: CostSource | undefined): string {
  switch (source) {
    case "usage":
      return "已按用量以例子價寫入。改這個欄位並儲存即視為店務覆寫。";
    case "manual":
      return "店務已覆寫，扣庫時不會自動改回。";
    default:
      return kind === "paper"
        ? "尚未按用量計算（未指定紙張或尚未扣庫）。以下例子價只供對照，不是已入帳成本。"
        : "尚未按用量計算。扣庫後會按例子價寫入；在此改過並儲存則視為覆寫。";
  }
}

function MoneyField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
}) {
  return (
    <label className="grid gap-1">
      <Label>{label}</Label>
      <Input inputMode="decimal" value={value} onChange={(event) => onChange(event.target.value)} />
      {hint ? <span className="text-xs leading-5 text-muted-foreground">{hint}</span> : null}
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
