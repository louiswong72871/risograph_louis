"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { ArrowLeft, Download, FileText } from "lucide-react";
import { OrderFinanceForm } from "@/components/order-finance-form";
<<<<<<< HEAD
import { PaymentBadge } from "@/components/status-badge";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { paperSizeLabel, printStatusLabel } from "@/lib/labels";
import { formatTwd } from "@/lib/money";
=======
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
>>>>>>> origin/main
import { paymeCheckoutPath } from "@/lib/payme";
import { PAYMENT_POLL_INTERVAL_MS, shouldPollPayment } from "@/lib/payment-poll";
import { grossProfitCents } from "@/lib/profit";
import { guestOrderHeaders, rememberGuestOrderToken } from "@/lib/guest-access-client";
import type { Order, OrderFileAccess } from "@/lib/types";

export default function OrderDetailPage() {
  return <Suspense fallback={<main className="site-copy py-12">正在讀取印單…</main>}><OrderDetail /></Suspense>;
}

function OrderDetail() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const { user, loading, config } = useStudio();
  const [result, setResult] = useState<{ userId: string; id: string; order: Order } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileMessage, setFileMessage] = useState<string | null>(null);
<<<<<<< HEAD
  const [waiting, setWaiting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [paying, setPaying] = useState(false);
  const [paymentMessage, setPaymentMessage] = useState<string | null>(null);
  const requestLock = useRef(false);
  const userId = user?.id;
  const checkout = search.get("checkout");
  const order = result?.userId === userId && result?.id === id ? result.order : null;

  useEffect(() => {
    if (loading || !userId || !id) return;
    let cancelled = false;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pollContext = attempt > 0 ? "success" : checkout;

    async function load() {
      try {
        const response = await fetch(`/api/orders/${id}`);
=======
  const [fileInfo, setFileInfo] = useState<OrderFileAccess | null>(null);
  const checkout = search.get("checkout");
  const access = search.get("access");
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
>>>>>>> origin/main
        const body = (await response.json()) as { order?: Order; error?: string };
        if (!response.ok || !body.order) throw new Error(body.error ?? "讀取訂單失敗。");
        if (cancelled) return;
        setResult({ userId: userId!, id, order: body.order });
        setError(null);
<<<<<<< HEAD
        const keepPolling = shouldPollPayment({ checkout: pollContext, paymentStatus: body.order.paymentStatus, elapsedMs: Date.now() - started });
        setWaiting(keepPolling);
        if (keepPolling) timer = setTimeout(() => { void load(); }, PAYMENT_POLL_INTERVAL_MS);
      } catch (caught) {
=======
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
>>>>>>> origin/main
        if (!cancelled) {
          setWaiting(false);
          setError(caught instanceof Error ? caught.message : "讀取訂單失敗。");
        }
      } finally {
        if (!cancelled) setRefreshing(false);
      }
    }
    void load();
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [loading, userId, id, checkout, attempt]);

<<<<<<< HEAD
  function checkPayment() {
    setError(null);
    setRefreshing(true);
    setAttempt((n) => n + 1);
  }

  async function resumeCheckout() {
    if (!order || !user || order.userId !== user.id || requestLock.current) return;
    requestLock.current = true;
    setPaying(true);
    setPaymentMessage(null);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId: order.id, method: "stripe" }),
      });
      const body = (await response.json()) as { error?: string; url?: string | null };
      if (!response.ok) throw new Error(body.error ?? "無法繼續付款。");
      if (body.url) { window.location.assign(body.url); return; }
      setPaymentMessage("正在確認這張印單的付款結果。");
      checkPayment();
    } catch (caught) {
      setPaymentMessage(caught instanceof Error ? caught.message : "無法繼續付款，請稍後再試。");
    } finally {
      requestLock.current = false;
      setPaying(false);
    }
  }

  async function download() {
    setFileMessage(null);
    try {
      const response = await fetch(`/api/orders/${id}/file`);
      const body = (await response.json()) as { error?: string; downloadUrl?: string | null; message?: string };
      if (!response.ok) throw new Error(body.error ?? "無法取得檔案。");
      if (body.downloadUrl) window.open(body.downloadUrl, "_blank", "noopener,noreferrer");
      else setFileMessage(body.message ?? "沒有可下載的檔案。");
    } catch (caught) {
      setFileMessage(caught instanceof Error ? caught.message : "無法取得檔案。");
    }
  }
=======
    void load(true);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [loading, params.id, checkout, access]);

  const contentPath = fileInfo?.hasStoredFile ? `/api/orders/${params.id}/file/content` : null;
  const imagePreview = Boolean(contentPath && fileInfo?.contentType?.startsWith("image/"));
  const pdfPreview = Boolean(contentPath && fileInfo?.contentType === "application/pdf");
>>>>>>> origin/main

  const settled = order?.paymentStatus === "paid" || order?.paymentStatus === "demo";
  const owner = order?.userId === userId;
  const steps = ["待印", "印製中", "完成"];
  const activeStep = order ? ["pending", "printing", "completed"].indexOf(order.status) : -1;
  return (
<<<<<<< HEAD
    <main className="site-copy py-8 md:py-12">
      <Link href="/member" className="mb-6 inline-flex items-center gap-2 py-2 font-bold"><ArrowLeft size={18} aria-hidden="true" />回會員頁</Link>
      <h1 className="misregister text-4xl font-black md:text-6xl">印單明細</h1>
      {loading || (!order && user && !error) ? <p className="mt-8" role="status">正在讀取印單…</p> : null}
      {!loading && !user ? <div className="mt-8 grid gap-4"><p>請登入會員查看這張印單。</p><Button asChild className="w-fit text-foreground"><Link href={`/login?next=${encodeURIComponent(`/orders/${id}`)}`}>登入會員</Link></Button></div> : null}
      {error && user ? <div className="mt-6 grid gap-3"><p role="alert" className="text-destructive">{error}</p><Button variant="outline" className="w-fit" disabled={refreshing} onClick={checkPayment}>重新讀取</Button></div> : null}
      {order && user ? (
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)] lg:gap-12">
          <div className="grid min-w-0 gap-8">
            <section className="grid gap-4 border-y border-foreground/30 py-6">
              <div className="flex min-w-0 items-start gap-3"><FileText aria-hidden="true" size={28} className="shrink-0" /><h2 className="break-all text-xl font-black">{order.fileName ?? "未命名稿件"}</h2></div>
              <p className="text-sm">印單 {order.id.slice(0, 8).toUpperCase()} · {new Date(order.createdAt).toLocaleDateString("zh-Hant", { timeZone: "Asia/Hong_Kong" })}</p>
              <dl className="grid gap-3">
                <div className="flex flex-wrap justify-between gap-3"><dt>紙張</dt><dd className="font-bold">{paperSizeLabel(order.paperSize, order)}</dd></div>
                <div className="flex justify-between gap-3"><dt>墨色</dt><dd className="font-bold">{order.inkColorCount} 色</dd></div>
                <div className="flex justify-between gap-3"><dt>印量</dt><dd className="font-bold">{order.copyQuantity} 張</dd></div>
              </dl>
              <Button variant="outline" className="w-fit" onClick={() => void download()}><Download size={16} aria-hidden="true" />下載稿件</Button>
              {fileMessage ? <p role="status" className="text-sm">{fileMessage}</p> : null}
              {user.role === "admin" ? <p className="break-all text-sm">物件鍵：{order.r2ObjectKey ?? "無"}</p> : null}
            </section>
            <section className="grid gap-4">
              <h2 className="text-2xl font-black">印製進度</h2>
              <ol className="grid grid-cols-3 gap-2">
                {steps.map((step, index) => <li key={step} aria-current={settled && index === activeStep ? "step" : undefined} className={`border-t-4 pt-3 text-sm font-bold ${settled && index <= activeStep ? "border-primary" : "border-foreground/20"}`}>{step}</li>)}
              </ol>
              <p className="text-sm">{settled ? `目前狀態：${printStatusLabel(order.status)}` : "確認入帳後，工作室將安排印製。"}</p>
            </section>
            {user.role === "admin" ? <section className="grid gap-4 border-t border-foreground/30 pt-6"><h2 className="text-xl font-black">店務資料</h2><p>毛利 {formatTwd(grossProfitCents(order))}</p><OrderFinanceForm order={order} onUpdated={(next) => setResult({ userId: user.id, id, order: next })} /></section> : null}
          </div>
          <aside className="grid gap-5 bg-secondary p-6 text-secondary-foreground">
            <h2 className="text-xl font-black">付款狀態</h2>
            <PaymentBadge status={order.paymentStatus} />
            <div><p className="text-sm">印單金額</p><p className="mt-1 text-3xl font-black tabular-nums">{formatTwd(order.revenueCents)}</p></div>
            {order.paymentStatus === "paid" ? <p role="status">已確認入帳，可於會員頁查看印製進度。</p> : null}
            {order.paymentStatus === "demo" ? <p role="status">示範入帳，沒有實際付款。</p> : null}
            {order.paymentStatus === "unpaid" ? <p role="status" className="text-sm leading-7">{waiting ? "正在確認付款，請稍候。" : checkout === "success" || attempt > 0 ? "目前仍未確認入帳，可以重新查詢付款狀態。" : checkout === "cancel" ? "這張印單已保留，可繼續付款。" : "這張印單尚未確認付款。"}</p> : null}
            {order.paymentStatus === "awaiting_payme" ? <p className="text-sm leading-7">PayMe 付款需由工作室核對到帳。付款頁可能需要重新輸入應付金額。</p> : null}
            {owner && order.paymentStatus === "unpaid" && config?.integrations.stripe && !waiting ? <Button disabled={paying || refreshing} className="h-auto min-h-12 whitespace-normal py-3 text-foreground" onClick={() => void resumeCheckout()}>{paying ? "正在開啟付款…" : "繼續付款"}</Button> : null}
            {owner && order.paymentStatus === "awaiting_payme" && config?.integrations.payme ? <Button asChild className="text-foreground"><a href={paymeCheckoutPath(order.id)}>前往 PayMe</a></Button> : null}
            {!settled ? <Button variant="outline" className="border-current text-inherit hover:bg-white/10" disabled={refreshing || paying} onClick={checkPayment}>{refreshing ? "正在查詢…" : "重新查詢付款狀態"}</Button> : null}
            {paymentMessage ? <p role="status" className="text-sm leading-7">{paymentMessage}</p> : null}
            <Link href="/member" className="text-sm font-bold underline underline-offset-4">查看我的印單</Link>
          </aside>
        </div>
=======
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
              <PaymentBadge status={order.paymentStatus} />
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
            {order.customerName || order.customerEmail || order.customerPhone ? (
              <p>
                {order.customerName}
                {order.customerEmail ? ` · ${order.customerEmail}` : ""}
                {order.customerPhone ? ` · ${order.customerPhone}` : ""}
              </p>
            ) : null}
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
            <p>營收 {formatHkd(order.revenueCents)}</p>
            {order.paymentStatus === "awaiting_payme" ? (
              <div className="rounded-md border-2 border-foreground bg-accent p-3 leading-6">
                <p>
                  這張訂單是 PayMe 待確認。應付 {formatHkd(order.revenueCents)}{" "}
                  已記在訂單上。個人收款連結不會自動入帳，PayMe 頁面可能要再輸入一次金額。工作室核對到帳後才會標成已付款。
                </p>
                <Button asChild className="mt-3" variant="outline">
                  <a href={paymeCheckoutPath(order.id)}>再次前往 PayMe</a>
                </Button>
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
>>>>>>> origin/main
      ) : null}
    </main>
  );
}
