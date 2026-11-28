"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { OrderFinanceForm } from "@/components/order-finance-form";
import { artworkAlt, PngFrame } from "@/components/png-frame";
import { PaymentBadge, StatusBadge } from "@/components/status-badge";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { paperSizeLabel } from "@/lib/labels";
import { formatTwd } from "@/lib/money";
import { PAYMENT_POLL_INTERVAL_MS, shouldPollPayment } from "@/lib/payment-poll";
import { grossProfitCents } from "@/lib/profit";
import type { Order } from "@/lib/types";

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
  const { user, loading } = useStudio();
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileMessage, setFileMessage] = useState<string | null>(null);
  const [waitingForPayment, setWaitingForPayment] = useState(false);
  const checkout = search.get("checkout");

  useEffect(() => {
    if (loading || !user || !params.id) return;
    let cancelled = false;
    const started = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (checkout === "success") setWaitingForPayment(true);

    async function load(force: boolean) {
      const elapsedMs = Date.now() - started;
      if (!force && !shouldPollPayment({ checkout, paymentStatus: "unpaid", elapsedMs })) {
        if (!cancelled) setWaitingForPayment(false);
        return;
      }
      try {
        const response = await fetch(`/api/orders/${params.id}`);
        const body = (await response.json()) as { order?: Order; error?: string };
        if (!response.ok || !body.order) throw new Error(body.error ?? "讀取訂單失敗。");
        if (cancelled) return;
        setOrder(body.order);
        setError(null);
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
  }, [loading, user, params.id, checkout]);

  async function download() {
    setFileMessage(null);
    const response = await fetch(`/api/orders/${params.id}/file`);
    const body = (await response.json()) as { error?: string; downloadUrl?: string | null; message?: string };
    if (!response.ok) {
      setFileMessage(body.error ?? "無法取得檔案。");
      return;
    }
    if (body.downloadUrl) {
      window.open(body.downloadUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setFileMessage(body.message ?? "沒有可下載的檔案。");
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Button asChild variant="ghost" size="sm">
        <Link href="/orders">回訂單列表</Link>
      </Button>
      {waitingForPayment ? <p className="mt-4 text-sm font-black">正在等待入帳</p> : null}
      {checkout === "cancel" ? <p className="mt-4 text-sm font-black">未付款</p> : null}
      {error ? <p className="mt-4 font-bold text-destructive">{error}</p> : null}
      {!loading && !user ? (
        <Button asChild className="mt-4">
          <Link href="/login">登入</Link>
        </Button>
      ) : null}
      {!error && !order && user ? <p className="mt-4">訂單</p> : null}
      {order ? (
        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              {order.fileName}
              <StatusBadge status={order.status} />
              <PaymentBadge status={order.paymentStatus} />
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm leading-7">
            <PngFrame alt={artworkAlt(order.fileName)} className="aspect-[4/3] max-w-xs" />
            <p>
              {paperSizeLabel(order.paperSize)} · {order.inkColorCount} 色 · {order.copyQuantity} 張
            </p>
            <p>營收 {formatTwd(order.revenueCents)}</p>
            <p>物件鍵：{order.r2ObjectKey ?? "無"}</p>
            <Button variant="outline" onClick={() => void download()}>
              取得檔案連結
            </Button>
            {fileMessage ? <p>{fileMessage}</p> : null}
            {user?.role === "admin" ? (
              <div className="mt-2 border-t-2 border-foreground pt-4">
                <p className="mb-3 font-black">毛利 {formatTwd(grossProfitCents(order))}</p>
                <OrderFinanceForm order={order} onUpdated={setOrder} />
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </main>
  );
}
