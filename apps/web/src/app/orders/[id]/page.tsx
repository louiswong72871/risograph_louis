"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { OrderFinanceForm } from "@/components/order-finance-form";
import { PaymentBadge, StatusBadge } from "@/components/status-badge";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { paperSizeLabel } from "@/lib/labels";
import { formatTwd } from "@/lib/money";
import { paymeCheckoutPath } from "@/lib/payme";
import { grossProfitCents } from "@/lib/profit";
import type { Order } from "@/lib/types";

export default function OrderDetailPage() {
  return (
    <Suspense fallback={<main className="px-4 py-10">正在讀取訂單…</main>}>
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
  const checkout = search.get("checkout");

  useEffect(() => {
    if (loading || !user || !params.id) return;
    let cancelled = false;
    fetch(`/api/orders/${params.id}`)
      .then(async (response) => {
        const body = (await response.json()) as { order?: Order; error?: string };
        if (!response.ok || !body.order) throw new Error(body.error ?? "讀取訂單失敗。");
        if (!cancelled) setOrder(body.order);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "讀取訂單失敗。");
      });
    return () => {
      cancelled = true;
    };
  }, [loading, user, params.id]);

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
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Button asChild variant="ghost" size="sm">
        <Link href="/orders">回訂單列表</Link>
      </Button>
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
      {!error && !order ? <p className="mt-4">正在讀取訂單…</p> : null}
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
            <p>
              {paperSizeLabel(order.paperSize)} · {order.inkColorCount} 色 · {order.copyQuantity} 張
            </p>
            <p>營收 {formatTwd(order.revenueCents)}</p>
            {order.paymentStatus === "awaiting_payme" ? (
              <div className="rounded-md border-2 border-foreground bg-accent p-3 leading-6">
                <p>
                  這張訂單是 PayMe 待確認。應付 {formatTwd(order.revenueCents)}{" "}
                  已記在訂單上。個人收款連結不會自動入帳，PayMe 頁面可能要再輸入一次金額。工作室核對到帳後才會標成已付款。
                </p>
                <Button asChild className="mt-3" variant="outline">
                  <a href={paymeCheckoutPath(order.id)}>再次前往 PayMe</a>
                </Button>
              </div>
            ) : null}
            <p>物件鍵：{order.r2ObjectKey ?? "無"}</p>
            <Button variant="outline" onClick={() => void download()}>
              取得檔案連結
            </Button>
            {fileMessage ? <p>{fileMessage}</p> : null}
            {user?.role === "admin" ? (
              <div className="mt-2 border-t-2 border-foreground pt-4">
                <p className="mb-3 font-bold">店務：成本與狀態（目前毛利 {formatTwd(grossProfitCents(order))}）</p>
                <OrderFinanceForm order={order} onUpdated={setOrder} />
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </main>
  );
}
