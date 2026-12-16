"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState, type FormEvent } from "react";

import { OrderFinanceForm } from "@/components/order-finance-form";
import { artworkAlt, PngFrame } from "@/components/png-frame";
import { PaymentBadge, StatusBadge } from "@/components/status-badge";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  ADMIN_PAYMENT_FILTERS,
  adminPaymentFilterLabel,
  matchesOrderKeyword,
  matchesPaymentFilter,
  parseAdminPaymentFilter,
  type AdminPaymentFilter,
} from "@/lib/admin-orders";
import { OrderInkColors } from "@/components/order-ink-colors";
import { OrderInkPlates } from "@/components/order-ink-plates";
import { fulfillmentMethodLabel, fulfillmentNeedsAddress } from "@/lib/fulfill-choice";
import { formatHongKongDateTime } from "@/lib/fulfill-time";
import { paperSizeLabel } from "@/lib/labels";
import { formatHkd } from "@/lib/money";
import { orderDisplayRef } from "@/lib/order-ref";
import type { Order } from "@/lib/types";

type ListedOrder = Order & { grossProfitCents: number };

function OrderContact({ order, onUpdated }: { order: ListedOrder; onUpdated: (email: string) => void }) {
  const email = order.contactEmail ?? order.customerEmail;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const subject = encodeURIComponent(`訂單 ${orderDisplayRef(order)} 稿件跟進`);
  const recipient = encodeURIComponent(email).replace("%40", "@");

  async function saveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);
    const contactEmail = new FormData(event.currentTarget).get("contactEmail");
    try {
      const response = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ contactEmail }),
      });
      const result = (await response.json()) as { order?: Order; error?: string };
      if (!response.ok || !result.order?.contactEmail) throw new Error(result.error ?? "無法更新聯絡電郵。");
      onUpdated(result.order.contactEmail);
      setSaved(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "無法更新聯絡電郵。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-2 text-sm">
      <form className="flex flex-wrap items-end gap-2" onSubmit={saveContact}>
        <label className="grid min-w-0 flex-1 gap-1" htmlFor={`contact-email-${order.id}`}>
          訂單聯絡電郵
          <Input key={email} id={`contact-email-${order.id}`} name="contactEmail" type="email" defaultValue={email}
            required maxLength={200} disabled={saving} onChange={() => setSaved(false)} />
        </label>
        <Button size="sm" type="submit" disabled={saving}>{saving ? "儲存中…" : "儲存電郵"}</Button>
        {email ? <Button asChild size="sm" variant="outline">
          <a href={`mailto:${recipient}?subject=${subject}`}>電郵聯絡顧客</a>
        </Button> : null}
      </form>
      <p>核實顧客身分後才更正電郵。需要補稿時，請在電郵指明墨色及修改要求。</p>
      {saved ? <p role="status">已更新訂單聯絡電郵。</p> : null}
      {error ? <p role="alert" className="font-bold text-destructive">{error}</p> : null}
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-3xl px-6 py-12">正在讀取訂單…</main>}>
      <AdminOrders />
    </Suspense>
  );
}

function AdminOrders() {
  const { user, loading } = useStudio();
  const router = useRouter();
  const search = useSearchParams();
  const paymentFilter = parseAdminPaymentFilter(search.get("payment"));
  const [orders, setOrders] = useState<ListedOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const [keyword, setKeyword] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (loading || user?.role !== "admin") return;
    let cancelled = false;
    fetch("/api/admin/orders")
      .then(async (response) => {
        const body = (await response.json()) as { orders?: ListedOrder[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "讀取訂單失敗。");
        if (!cancelled) setOrders(body.orders ?? []);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "讀取訂單失敗。");
      });
    return () => {
      cancelled = true;
    };
  }, [loading, user]);

  const visible = useMemo(() => {
    return (orders ?? []).filter(
      (order) => matchesPaymentFilter(order.paymentStatus, paymentFilter) && matchesOrderKeyword(order, keyword),
    );
  }, [orders, paymentFilter, keyword]);

  function setPaymentFilter(next: AdminPaymentFilter) {
    const params = new URLSearchParams(search.toString());
    if (next === "all") params.delete("payment");
    else params.set("payment", next);
    const query = params.toString();
    router.replace(query ? `/admin/orders?${query}` : "/admin/orders", { scroll: false });
  }

  async function download(id: string) {
    setFileNote(null);
    const response = await fetch(`/api/orders/${id}/file`);
    const body = (await response.json()) as {
      error?: string;
      contentPath?: string | null;
      hasStoredFile?: boolean;
      message?: string;
    };
    if (!response.ok) {
      setFileNote(body.error ?? "無法取得檔案。");
      return;
    }
    if (body.hasStoredFile && body.contentPath) {
      window.open(`${body.contentPath}?download=1`, "_blank", "noopener,noreferrer");
      return;
    }
    setFileNote(body.message ?? "目前沒有可開啟的檔案。");
  }

  async function reviewPayment(order: ListedOrder, paymentStatus: "paid" | "unpaid") {
    const amount = formatHkd(order.revenueCents);
    const confirmed =
      paymentStatus === "paid"
        ? window.confirm(`請核對 PayMe 實際到帳金額是否為 ${amount}。不相符就不要確認。確定已到帳？`)
        : window.confirm(`要把這張單退回未付款嗎？應付金額為 ${amount}。`);
    if (!confirmed) return;
    setActionError(null);
    setBusyId(order.id);
    try {
      const response = await fetch(`/api/admin/orders/${order.id}/payment`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ paymentStatus, paymentProofObjectKey: order.paymentProofObjectKey ?? null }),
      });
      const payload = (await response.json()) as { error?: string; order?: Order; grossProfitCents?: number };
      if (!response.ok || !payload.order) {
        setActionError(payload.error ?? "更新付款狀態失敗。");
        return;
      }
      const updated = payload.order;
      setOrders(
        (current) =>
          current?.map((item) =>
            item.id === updated.id
              ? {
                  ...updated,
                  grossProfitCents:
                    payload.grossProfitCents ??
                    updated.revenueCents - updated.inkCostCents - updated.paperCostCents - updated.otherCostCents,
                }
              : item,
          ) ?? null,
      );
    } catch {
      setActionError("更新付款狀態失敗。");
    } finally {
      setBusyId(null);
    }
  }

  if (!loading && user?.role !== "admin") {
    return (
      <main className="mx-auto max-w-lg px-6 py-12">
        <p>需要店務管理員身分。</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Button asChild variant="ghost" size="sm">
        <Link href="/admin">回店務看板</Link>
      </Button>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-black">全部訂單</h1>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/ink">油墨庫存</Link>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/paper">紙張庫存</Link>
          </Button>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-end gap-4">
        <label className="grid gap-1">
          <Label>付款狀態</Label>
          <select
            className="h-10 rounded-md border-2 border-foreground bg-card px-3 text-sm"
            value={paymentFilter}
            onChange={(event) => setPaymentFilter(parseAdminPaymentFilter(event.target.value))}
          >
            {ADMIN_PAYMENT_FILTERS.map((filter) => (
              <option key={filter} value={filter}>
                {adminPaymentFilterLabel(filter)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-56 flex-1 gap-1">
          <Label>關鍵字</Label>
          <Input
            value={keyword}
            placeholder="姓名、電郵、檔名或訂單編號"
            onChange={(event) => setKeyword(event.target.value)}
          />
        </label>
      </div>
      {error ? <p className="mt-4 font-bold text-destructive">{error}</p> : null}
      {fileNote ? <p className="mt-4 text-sm">{fileNote}</p> : null}
      {actionError ? <p className="mt-4 font-bold text-destructive">{actionError}</p> : null}
      {orders === null && !error ? <p className="mt-6">正在讀取訂單…</p> : null}
      {orders?.length === 0 ? <p className="mt-6">還沒有訂單。</p> : null}
      {orders && orders.length > 0 && visible.length === 0 ? <p className="mt-6">沒有符合篩選的訂單。</p> : null}
      <div className="mt-6 grid gap-4">
        {visible.map((order) => (
          <Card key={order.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                <span className="font-mono">{orderDisplayRef(order)}</span>
                {order.customerName}
                <StatusBadge status={order.status} />
                <PaymentBadge status={order.paymentStatus} />
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <PngFrame alt={artworkAlt(order.fileName)} className="aspect-[4/3] max-w-xs" />
              <OrderInkPlates orderId={order.id} plates={order.inkPlates} showDownloads />
              <p className="text-sm leading-6">
                訂單編號 {orderDisplayRef(order)}
                <br />
                {order.customerPhone ? `${order.customerPhone} · ` : ""}
                {order.userId ? "" : "未註冊訪客 · "}
                {order.fileName} · {paperSizeLabel(order.paperSize, order)} · {order.inkColorCount} 色（
                <OrderInkColors colorIds={order.inkColorIds} />） ·{" "}
                {order.copyQuantity} 張
                <br />
                {order.fulfillmentMethod
                  ? `交收 ${fulfillmentMethodLabel(order.fulfillmentMethod)}${fulfillmentNeedsAddress(order.fulfillmentMethod) && order.fulfillAddress ? ` · ${order.fulfillAddress}` : ""}${formatHongKongDateTime(order.fulfillAt) ? ` · ${order.fulfillmentMethod === "mail" ? "寄出 " : ""}${formatHongKongDateTime(order.fulfillAt)}` : ""}`
                  : formatHongKongDateTime(order.fulfillAt)
                    ? `交收時間 ${formatHongKongDateTime(order.fulfillAt)}`
                    : "交收未填"}
                <br />
                物件鍵 {order.r2ObjectKey ?? "無"} · 目前毛利 {formatHkd(order.grossProfitCents)}
                {order.paymentStatus === "awaiting_payme"
                  ? ` · PayMe 待確認，應付 ${formatHkd(order.revenueCents)}。工作室核對到帳後，這張單才計入營收。`
                  : ""}
              </p>
              <OrderContact order={order} onUpdated={(contactEmail) => {
                setOrders((current) => current?.map((item) => item.id === order.id ? { ...item, contactEmail } : item) ?? null);
              }} />
              {order.paymentStatus === "awaiting_payme" ? (
                <div className="grid gap-2 rounded-md border-2 border-foreground bg-muted p-3">
                  <p className="text-sm font-bold">應付金額 {formatHkd(order.revenueCents)}</p>
                  <p className="text-sm">請先核對 PayMe 實際到帳金額是否與此相符，並查看顧客上傳的付款截圖。不相符就不要確認。</p>
                  {order.paymentProofFileName ? (
                    <img
                      src={`/api/orders/${order.id}/payment-proof`}
                      alt="顧客 PayMe 付款截圖"
                      className="aspect-[4/3] max-w-xs border-2 border-foreground bg-card object-contain"
                    />
                  ) : (
                    <p className="text-sm">顧客尚未上傳付款截圖。</p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      disabled={busyId === order.id}
                      onClick={() => void reviewPayment(order, "paid")}
                    >
                      確認已到帳
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === order.id}
                      onClick={() => void reviewPayment(order, "unpaid")}
                    >
                      退回未付款
                    </Button>
                  </div>
                </div>
              ) : null}
              <Button variant="outline" size="sm" onClick={() => void download(order.id)}>
                授權下載連結
              </Button>
              {order.status === "pending" ? <p className="text-sm">確認已收款及稿件合格後，才更新為「印製中」。</p> : null}
              <OrderFinanceForm
                order={order}
                onUpdated={(updated) => {
                  setOrders(
                    (current) =>
                      current?.map((item) =>
                        item.id === updated.id
                          ? {
                              ...updated,
                              grossProfitCents:
                                updated.revenueCents -
                                updated.inkCostCents -
                                updated.paperCostCents -
                                updated.otherCostCents,
                            }
                          : item,
                      ) ?? null,
                  );
                }}
              />
            </CardContent>
          </Card>
        ))}
      </div>
    </main>
  );
}
