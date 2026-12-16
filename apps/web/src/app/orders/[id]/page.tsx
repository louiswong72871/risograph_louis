"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { OrderFinanceForm } from "@/components/order-finance-form";
import { PaymentProofForm } from "@/components/payment-proof-form";
import { UnpaidOrderActions } from "@/components/unpaid-order-actions";
import { artworkAlt, PngFrame } from "@/components/png-frame";
import { PaymentBadge, StatusBadge } from "@/components/status-badge";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OrderInkColors } from "@/components/order-ink-colors";
import { OrderInkPlates } from "@/components/order-ink-plates";
import { fulfillmentMethodLabel, fulfillmentNeedsAddress } from "@/lib/fulfill-choice";
import { formatHongKongDateTime } from "@/lib/fulfill-time";
import { paperSizeLabel } from "@/lib/labels";
import { formatHkd } from "@/lib/money";
import { orderDisplayRef } from "@/lib/order-ref";
import { checkoutDestination, type CheckoutMethod } from "@/lib/payme";
import { PAYMENT_POLL_INTERVAL_MS, shouldPollPayment } from "@/lib/payment-poll";
import { grossProfitCents } from "@/lib/profit";
import { guestOrderHeaders, rememberGuestOrderToken } from "@/lib/guest-access-client";
import type { Order, OrderFileAccess } from "@/lib/types";

export default function OrderDetailPage() {
  return (
    <Suspense fallback={<main className="px-4 py-10">訂單</main>}>
      <OrderDetail />
    </Suspense>
  );
}

function OrderDetail() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const { user, loading, config } = useStudio();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileMessage, setFileMessage] = useState<string | null>(null);
  const [fileInfo, setFileInfo] = useState<OrderFileAccess | null>(null);
  const checkout = search.get("checkout");
  const access = search.get("access");
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  async function startPayment(id: string, method: CheckoutMethod) {
    setPaying(true);
    setPaymentError("");
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { ...guestOrderHeaders(id, access), "content-type": "application/json" },
        body: JSON.stringify({ orderId: id, method }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "未能繼續付款。");
      if (result.order) setOrder(result.order);
      const url = checkoutDestination(result);
      if (url) window.location.assign(url);
      else if (!result.order || result.order.paymentStatus === "unpaid") setPaymentError("請重新整理訂單確認付款狀態。");
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : "未能繼續付款。");
    } finally { setPaying(false); }
  }
  const [waitingForPayment, setWaitingForPayment] = useState(checkout === "success");

  useEffect(() => {
    if (loading || !params.id) return;
    if (access) rememberGuestOrderToken(params.id, access);
    const headers = guestOrderHeaders(params.id, access);
    let cancelled = false;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function load(force: boolean) {
      const elapsedMs = Date.now() - started;
      if (!force && !shouldPollPayment({ checkout, paymentStatus: "unpaid", elapsedMs })) {
        if (!cancelled) setWaitingForPayment(false);
        return;
      }
      try {
        const response = await fetch(`/api/orders/${params.id}`, { headers });
        const body = (await response.json()) as { order?: Order; error?: string };
        if (!response.ok || !body.order) throw new Error(body.error ?? "讀取訂單失敗。");
        if (cancelled) return;
        setOrder(body.order);
        setError(null);
        if (force) {
          const fileResponse = await fetch(`/api/orders/${params.id}/file`, { headers });
          const fileBody = (await fileResponse.json()) as OrderFileAccess & { error?: string };
          if (!cancelled) {
            if (fileResponse.ok) {
              setFileInfo(fileBody);
              setFileMessage(fileBody.hasStoredFile ? null : (fileBody.message ?? null));
            } else if (fileResponse.status === 404) {
              setFileInfo(null);
              setFileMessage(fileBody.error ?? "這張訂單沒有稿件。");
            } else {
              setFileInfo(null);
              setFileMessage(fileBody.error ?? "無法取得稿件資料。");
            }
          }
        }
        const keepPolling = shouldPollPayment({
          checkout,
          paymentStatus: body.order.paymentStatus,
          elapsedMs: Date.now() - started,
        });
        setWaitingForPayment(keepPolling);
        if (keepPolling) {
          timer = setTimeout(() => {
            void load(false);
          }, PAYMENT_POLL_INTERVAL_MS);
        }
      } catch (caught: unknown) {
        if (!cancelled) {
          setWaitingForPayment(false);
          setError(caught instanceof Error ? caught.message : "讀取訂單失敗。");
        }
      }
    }

    void load(true);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [loading, params.id, checkout, access]);

  const contentPath = fileInfo?.hasStoredFile ? `/api/orders/${params.id}/file/content` : null;
  const imagePreview = Boolean(contentPath && fileInfo?.contentType?.startsWith("image/"));
  const pdfPreview = Boolean(contentPath && fileInfo?.contentType === "application/pdf");

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Button asChild variant="ghost" size="sm">
        <Link href="/orders">回訂單列表</Link>
      </Button>
      {waitingForPayment ? <p className="mt-4 text-sm font-black">正在等待入帳</p> : null}
      {checkout === "success" ? (
        <p className="mt-4 rounded-md border-2 border-foreground bg-card p-3 text-sm">
          你回到了這個頁面。重新導向不代表付款成功，要等 Stripe webhook 驗過簽章後才會入帳。
        </p>
      ) : null}
      {checkout === "cancel" ? (
        <p className="mt-4 rounded-md border-2 border-foreground bg-accent p-3 text-sm">付款已取消，訂單仍是未付款。</p>
      ) : null}
      {checkout === "demo" ? (
        <p className="mt-4 rounded-md border-2 border-foreground bg-accent p-3 text-sm">
          示範／待設定模式已把這張單標成「示範入帳」，沒有連到 Stripe。
        </p>
      ) : null}
      {checkout === "payme-setup" ? (
        <p className="mt-4 rounded-md border-2 border-foreground bg-accent p-3 text-sm">
          PayMe 待設定。沒有前往付款，也不會把這張訂單標成已付款。
        </p>
      ) : null}
      {error ? <p className="mt-4 font-bold text-destructive">{error}</p> : null}
      {!loading && !user && !order ? (
        <Button asChild className="mt-4">
          <Link href="/login">登入</Link>
        </Button>
      ) : null}
      {!error && !order && (user || access) ? <p className="mt-4">訂單</p> : null}
      {order ? (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <span className="font-mono">{orderDisplayRef(order)}</span>
              {order.fileName}
              <StatusBadge status={order.status} />
              <PaymentBadge status={order.paymentStatus} proofFileName={order.paymentProofFileName} />
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm leading-7">
            <p>訂單編號 {orderDisplayRef(order)}</p>
            <div className="grid gap-2">
              <p className="font-bold">各色稿件</p>
              <OrderInkPlates
                orderId={order.id}
                plates={order.inkPlates}
                showDownloads={Boolean(contentPath) || Boolean(order.inkPlates?.some((plate) => plate.fileName || plate.r2ObjectKey))}
                accessToken={access}
              />
            </div>
            {imagePreview ? (
              <PngFrame alt={artworkAlt(order.fileName)} src={contentPath} className="aspect-[4/3] max-w-xs" />
            ) : pdfPreview ? (
              <iframe
                title={artworkAlt(order.fileName)}
                src={contentPath ?? undefined}
                className="aspect-[4/3] max-w-xs w-full border-2 border-foreground bg-card"
              />
            ) : order.fileName ? (
              <PngFrame alt={artworkAlt(order.fileName)} className="aspect-[4/3] max-w-xs" />
            ) : null}
            <p>
              {paperSizeLabel(order.paperSize, order)} · {order.inkColorCount} 色（
              <OrderInkColors colorIds={order.inkColorIds} />） · {order.copyQuantity} 張
            </p>
            {order.customerName || order.contactEmail || order.customerEmail || order.customerPhone ? (
              <p>
                {order.customerName}
                {(order.contactEmail ?? order.customerEmail) ? ` · ${order.contactEmail ?? order.customerEmail}` : ""}
                {order.customerPhone ? ` · ${order.customerPhone}` : ""}
              </p>
            ) : null}
            <p>如需補稿或更正訂單聯絡電郵，請回覆訂單確認信並附上訂單編號。</p>
            {order.fulfillmentMethod || order.fulfillAt ? (
              <p>
                交收
                {order.fulfillmentMethod ? ` ${fulfillmentMethodLabel(order.fulfillmentMethod)}` : ""}
                {fulfillmentNeedsAddress(order.fulfillmentMethod) && order.fulfillAddress
                  ? ` · ${order.fulfillAddress}`
                  : ""}
                {formatHongKongDateTime(order.fulfillAt)
                  ? ` · ${order.fulfillmentMethod === "mail" ? "寄出 " : ""}${formatHongKongDateTime(order.fulfillAt)}`
                  : ""}
              </p>
            ) : null}
            <p>訂單金額 {formatHkd(order.revenueCents)}</p>
            {(order.paymentStatus === "unpaid" || order.paymentStatus === "awaiting_payme") && (order.paymentStatus === "unpaid" || !order.paymentProofFileName) && !waitingForPayment ? (
              <div className="flex flex-wrap gap-2">
                <Button disabled={paying} onClick={() => void startPayment(order.id, "stripe")}>
                  繼續以 Stripe 付款
                </Button>
                {config.integrations.payme ? (
                  <Button variant="outline" disabled={paying} onClick={() => void startPayment(order.id, "payme")}>
                    {order.paymentStatus === "awaiting_payme" ? "再次前往 PayMe" : "前往 PayMe"}
                  </Button>
                ) : null}
                {paying ? <span role="status">處理中…</span> : null}
              </div>
            ) : null}
            {paymentError && <p role="alert">{paymentError}</p>}
            {order.paymentStatus === "unpaid" || order.paymentStatus === "awaiting_payme" || order.paymentProofFileName ? (
              <div className="rounded-md border-2 border-foreground bg-accent p-3 leading-6">
                {order.paymentStatus === "awaiting_payme" && !order.paymentProofFileName ? (
                  <p>請在 PayMe 輸入 {formatHkd(order.revenueCents)}。完成付款後可上傳截圖，店務核對後會更新付款狀態。</p>
                ) : null}
                <div className={order.paymentStatus === "awaiting_payme" ? "mt-4" : ""}>
                  <PaymentProofForm
                    order={order}
                    access={access}
                    allowUpload={!paying && !waitingForPayment && (order.paymentStatus === "unpaid" || order.paymentStatus === "awaiting_payme")}
                    onUpdated={setOrder}
                  />
                </div>
              </div>
            ) : null}
            <UnpaidOrderActions order={order} access={access} onUpdated={setOrder} />
            {user?.role === "admin" ? <p>物件鍵：{order.r2ObjectKey ?? "無"}</p> : null}
            {contentPath ? (
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <a href={contentPath} target="_blank" rel="noopener noreferrer">
                    查看第一色稿件
                  </a>
                </Button>
                <Button asChild variant="outline">
                  <a href={`${contentPath}?download=1`}>下載第一色稿件</a>
                </Button>
              </div>
            ) : null}
            {fileMessage ? <p>{fileMessage}</p> : null}
            {user?.role === "admin" ? (
              <div className="mt-2 border-t-2 border-foreground pt-4">
                <p className="mb-3 font-black">毛利 {formatHkd(grossProfitCents(order))}</p>
                <OrderFinanceForm order={order} onUpdated={setOrder} />
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </main>
  );
}
