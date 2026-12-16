"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { CircleCheck, Clock, LoaderCircle } from "lucide-react";

import { PaymentProofForm } from "@/components/payment-proof-form";
import { UnpaidOrderActions } from "@/components/unpaid-order-actions";
import { PaymentBadge } from "@/components/status-badge";
import { OrderTimeline } from "@/components/order-timeline";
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
  const [checkingPayment, setCheckingPayment] = useState(checkout === "success");
  const [waitingForPayment, setWaitingForPayment] = useState(checkout === "success");
  const [paymentCheckAttempt, setPaymentCheckAttempt] = useState(0);
  const stripeAvailable = config.demoMode || config.integrations.stripe;

  function checkPayment() {
    setError(null);
    setCheckingPayment(true);
    setWaitingForPayment(true);
    setPaymentCheckAttempt((attempt) => attempt + 1);
  }

  async function startPayment(id: string, method: CheckoutMethod) {
    setPaying(true);
    setPaymentError("");
    const timeout = AbortSignal.timeout(30_000);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { ...guestOrderHeaders(id, access), "content-type": "application/json" },
        body: JSON.stringify({ orderId: id, method }),
        signal: timeout,
      });
      const result = await response.json().catch(() => null);
      timeout.throwIfAborted();
      if (!response.ok || !result) throw new Error(result?.error || "未能繼續付款，請稍後再試。");
      if (result.order) setOrder(result.order);
      const url = checkoutDestination(result);
      if (url) window.location.assign(url);
      else if (result.paymentPending) checkPayment();
      else if (result.order?.paymentStatus !== "paid" && result.order?.paymentStatus !== "demo") {
        setPaymentError("暫時未能開啟付款頁面，請重新整理訂單確認付款狀態。");
      }
    } catch (err) {
      setPaymentError(timeout.aborted
        ? "付款頁面等候逾時，請稍後再試。"
        : err instanceof Error ? err.message : "未能繼續付款。");
    } finally { setPaying(false); }
  }
  useEffect(() => {
    if (loading || !params.id) return;
    if (access) rememberGuestOrderToken(params.id, access);
    const headers = guestOrderHeaders(params.id, access);
    let cancelled = false;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const paymentReturn = checkingPayment ? "success" : checkout;

    async function loadFile() {
      try {
        const response = await fetch(`/api/orders/${params.id}/file`, { headers });
        const body = (await response.json()) as OrderFileAccess & { error?: string };
        if (cancelled) return;
        setFileInfo(response.ok ? body : null);
        setFileMessage(response.ok
          ? (body.hasStoredFile ? null : (body.message ?? null))
          : (body.error ?? (response.status === 404 ? "這張訂單沒有稿件。" : "無法取得稿件資料。")));
      } catch {
        if (!cancelled) setFileMessage("無法取得稿件資料。");
      }
    }

    async function load(force: boolean) {
      const elapsedMs = Date.now() - started;
      if (!force && !shouldPollPayment({ checkout: paymentReturn, paymentStatus: "unpaid", elapsedMs })) {
        if (!cancelled) setWaitingForPayment(false);
        return;
      }
      try {
        const response = await fetch(`/api/orders/${params.id}`, {
          headers,
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        });
        const body = (await response.json()) as { order?: Order; error?: string };
        if (!response.ok || !body.order) throw new Error(body.error ?? "讀取訂單失敗。");
        if (cancelled) return;
        setOrder(body.order);
        setError(null);
        const keepPolling = shouldPollPayment({
          checkout: paymentReturn,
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
    void loadFile();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [loading, params.id, checkout, access, checkingPayment, paymentCheckAttempt]);

  const hasPlateFiles = Boolean(order?.inkPlates?.some((plate) => plate.fileName || plate.r2ObjectKey));
  const legacyDownload = new URLSearchParams({ download: "1" });
  if (access) legacyDownload.set("access", access);
  const awaitingProofReview = order?.paymentStatus === "awaiting_payme" && Boolean(order.paymentProofFileName);
  const paymentVerified = order?.paymentStatus === "paid";
  const paymentCancelled = order?.paymentStatus === "cancelled";
  const paymentUnconfirmed = checkingPayment && !paymentVerified && !paymentCancelled;
  const paymentLocked = paying || paymentUnconfirmed || awaitingProofReview;

  if (paying || waitingForPayment) {
    return (
      <main className="mx-auto grid min-h-[60svh] max-w-3xl place-items-center px-6 py-12 text-center">
        <div role="status" className="grid justify-items-center gap-3">
          <LoaderCircle className="size-11 text-secondary motion-safe:animate-spin" aria-hidden="true" />
          <h1 className="text-2xl font-black">{paying ? "正在開啟付款頁面" : "正在確認付款"}</h1>
          {order ? <p className="text-sm font-bold">{orderDisplayRef(order)}</p> : null}
          <p className="text-sm">請稍候。</p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Button asChild variant="ghost" size="sm">
        <Link href="/orders">回訂單列表</Link>
      </Button>
      {checkingPayment && (paymentVerified || paymentUnconfirmed) ? (
        <div role="status" className="grid justify-items-center gap-3 px-4 py-8 text-center">
          {paymentVerified
            ? <CircleCheck className="size-10 text-spot-teal" aria-hidden="true" />
            : <Clock className="size-10 text-secondary" aria-hidden="true" />}
          <h1 className="text-2xl font-black">{paymentVerified ? "付款已確認" : "付款尚待確認"}</h1>
          {paymentUnconfirmed ? (
            <>
              <p className="text-sm">若你已在 Stripe 完成付款，請先查詢入帳狀態。</p>
              <Button type="button" variant="outline" onClick={checkPayment}>再次確認付款</Button>
            </>
          ) : null}
        </div>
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
          <Link href={`/login?next=${encodeURIComponent(`/orders/${params.id}${checkingPayment ? "?checkout=success" : ""}`)}`}>
            登入查看訂單
          </Link>
        </Button>
      ) : null}
      {!error && !order && (user || access) ? <p className="mt-4">訂單</p> : null}
      {order ? (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              <span>訂單 <span className="font-mono">{orderDisplayRef(order)}</span></span>
              <PaymentBadge status={order.paymentStatus} proofFileName={order.paymentProofFileName} />
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm leading-7">
            <OrderTimeline order={order} />
            <div className="grid gap-2">
              <p className="font-bold">稿件</p>
              {hasPlateFiles ? (
                <OrderInkPlates orderId={order.id} plates={order.inkPlates} showDownloads accessToken={access} />
              ) : fileInfo?.hasStoredFile ? (
                <div className="flex flex-wrap items-center gap-2">
                  {order.fileName ? <span className="break-all">{order.fileName}</span> : null}
                  <Button asChild variant="outline" size="sm">
                    <a href={`/api/orders/${order.id}/file/content?${legacyDownload}`}>下載稿件</a>
                  </Button>
                </div>
              ) : fileMessage ? <p>{fileMessage}</p> : null}
            </div>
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
            <p>如需補稿，請回覆訂單確認信並附上訂單編號。</p>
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
            {(order.paymentStatus === "unpaid" || order.paymentStatus === "awaiting_payme") && !awaitingProofReview ? (
              <div className="flex flex-wrap gap-2">
                <Button disabled={paymentLocked || !stripeAvailable} onClick={() => void startPayment(order.id, "stripe")}>
                  繼續以 Stripe 付款
                </Button>
                <Button variant="outline" disabled={paymentLocked || !config.integrations.payme} onClick={() => void startPayment(order.id, "payme")}>
                  {order.paymentStatus === "awaiting_payme" ? "再次前往 PayMe" : "前往 PayMe"}
                </Button>
                {!stripeAvailable ? <p className="w-full">目前無法使用 Stripe 付款。</p> : null}
                {paying ? <span role="status">處理中…</span> : null}
              </div>
            ) : null}
            {paymentError && <p role="alert">{paymentError}</p>}
            {order.paymentStatus === "unpaid" || order.paymentStatus === "awaiting_payme" || order.paymentProofFileName ? (
              <div className="rounded-md border-2 border-foreground bg-accent p-3 leading-6">
                  <PaymentProofForm
                    order={order}
                    access={access}
                    allowUpload={!paying && !paymentUnconfirmed && (order.paymentStatus === "unpaid" || order.paymentStatus === "awaiting_payme")}
                    onUpdated={setOrder}
                  />
              </div>
            ) : null}
            <UnpaidOrderActions order={order} access={access} onUpdated={setOrder} />
          </CardContent>
        </Card>
      ) : null}
    </main>
  );
}
