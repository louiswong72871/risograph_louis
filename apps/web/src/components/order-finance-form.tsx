"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { centsToDollarInput, formatHkd, parseDollarInput } from "@/lib/money";
import { compareOrderCost, grossProfitCents } from "@/lib/profit";
import type { Order, PrintStatus } from "@/lib/types";

const STATUSES: PrintStatus[] = ["pending", "printing", "completed"];

export function OrderFinanceForm({
  order,
  onUpdated,
}: {
  order: Order;
  onUpdated: (order: Order) => void;
}) {
  const [status, setStatus] = useState<PrintStatus>(order.status);
  const [revenue, setRevenue] = useState(centsToDollarInput(order.revenueCents));
  const [ink, setInk] = useState(centsToDollarInput(order.inkCostCents));
  const [paper, setPaper] = useState(centsToDollarInput(order.paperCostCents));
  const [other, setOther] = useState(centsToDollarInput(order.otherCostCents));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const preview = previewProfit({ revenue, ink, paper, other });

  async function save() {
    setError(null);
    setNotice(null);
    const fields = [
      ["revenueCents", revenue, "營收"],
      ["inkCostCents", ink, "墨水成本"],
      ["paperCostCents", paper, "紙張成本"],
      ["otherCostCents", other, "其他成本"],
    ] as const;
    const body: Record<string, number | PrintStatus> = { status };
    for (const [key, value] of fields) {
      const parsed = parseDollarInput(value);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      body[key] = parsed.cents;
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
      };
      if (!response.ok || !payload.order) {
        setError(payload.error ?? "儲存失敗。");
        return;
      }
      if (payload.inkDeductionMessage) setNotice(payload.inkDeductionMessage);
      onUpdated(payload.order);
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
        <MoneyField label="墨水成本 ink_cost（元）" value={ink} onChange={setInk} />
        <MoneyField label="紙張成本 paper_cost（元）" value={paper} onChange={setPaper} />
        <MoneyField label="其他成本（元）" value={other} onChange={setOther} />
      </div>
      <p className="text-sm">
        毛利 gross profit：{" "}
        <strong className={preview !== null && preview < 0 ? "text-destructive" : ""}>
          {preview === null ? "—" : formatHkd(preview)}
        </strong>
        <span className="text-muted-foreground">（營收 − 墨水 − 紙張 − 其他，儲存後以伺服器結果為準）</span>
      </p>
      <CostComparisonTable order={order} />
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

function CostComparisonTable({ order }: { order: Order }) {
  const comparison = compareOrderCost(order);
  const rows = [
    ["墨水成本", "inkCostCents"],
    ["紙張成本", "paperCostCents"],
    ["其他成本", "otherCostCents"],
  ] as const;
  return (
    <div className="grid gap-1 text-sm">
      <table className="w-full text-left">
        <thead>
          <tr className="text-muted-foreground">
            <th className="font-bold">項目</th>
            <th className="font-bold">建議</th>
            <th className="font-bold">已儲存</th>
            <th className="font-bold">差額</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, key]) => (
            <tr key={key}>
              <td>{label}</td>
              <td>{formatHkd(comparison.suggested[key])}</td>
              <td>{formatHkd(order[key])}</td>
              <td className={comparison.delta[key] > 0 ? "font-bold text-destructive" : ""}>
                {comparison.delta[key] > 0 ? "+" : ""}
                {formatHkd(comparison.delta[key])}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-muted-foreground">對照的是現行價目，不是下單當下的快照。</p>
    </div>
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
