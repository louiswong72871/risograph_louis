"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { OrderInkColors } from "@/components/order-ink-colors";
import { OrderInkPlates } from "@/components/order-ink-plates";
import { OrderTimeline } from "@/components/order-timeline";
import { Button } from "@/components/ui/button";
import { fulfillmentMethodLabel } from "@/lib/fulfill-choice";
import { formatHongKongDateTime } from "@/lib/fulfill-time";
import { paperSizeLabel } from "@/lib/labels";
import { formatHkd } from "@/lib/money";
import { nextOrderProgress, ORDER_PROGRESS_LABELS, orderProgress } from "@/lib/order-progress";
import { orderDisplayRef } from "@/lib/order-ref";
import type { Order } from "@/lib/types";

export default function AdminOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <OrderDetail key={id} id={id} />;
}

function OrderDetail({ id }: { id: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unavailableProofKey, setUnavailableProofKey] = useState<string | null>(null);
  const url = "/api/orders/" + encodeURIComponent(id);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(url, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "讀取訂單失敗。");
        setOrder(body.order);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [url]);

  async function update(endpoint: string, payload: object) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(endpoint, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok || !body.order) throw new Error(body.error ?? "更新訂單失敗。");
      setOrder(body.order);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "更新訂單失敗。");
    } finally {
      setBusy(false);
    }
  }

  const stage = order ? orderProgress(order) : 0;
  const next = order ? nextOrderProgress(order) : null;
  const reviewing = order?.paymentStatus === "awaiting_payme" && Boolean(order.paymentProofFileName);
  const proofEndpoint = url + "/payment-proof";
  const hasPlates = order?.inkPlates?.some((plate) => plate.fileName || plate.r2ObjectKey);

  function review(paymentStatus: "paid" | "unpaid") {
    if (!order || !reviewing) return;
    void update("/api/admin/orders/" + encodeURIComponent(id) + "/payment", {
      paymentStatus,
      paymentProofObjectKey: order.paymentProofObjectKey ?? null,
    });
  }

  return (
    <main className="mx-auto grid max-w-4xl gap-7 px-6 py-10">
      <Link href="/admin/orders" className="w-fit text-sm font-bold underline">返回訂單</Link>
      {error ? <p role="alert" className="font-bold text-destructive">{error}</p> : null}
      {!order && !error ? <p role="status">正在讀取訂單…</p> : null}
      {order ? (
        <>
          <header className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-3xl font-black">訂單 <span className="font-mono">{orderDisplayRef(order)}</span></h1>
            <p className="border-2 border-foreground px-3 py-1 text-sm font-black">
              {order.paymentStatus === "cancelled" ? "已取消" : ORDER_PROGRESS_LABELS[stage]}
            </p>
          </header>
          <OrderTimeline order={order} />
          <div className="grid gap-6 border-y border-foreground/40 py-6 sm:grid-cols-2">
            <section aria-label="訂購資料" className="grid content-start gap-2 text-sm">
              <p>{formatHongKongDateTime(order.createdAt)}</p>
              <p>{order.customerName}</p>
              <p className="break-all">{order.contactEmail ?? order.customerEmail}</p>
              {order.customerPhone ? <p>{order.customerPhone}</p> : null}
              {order.fulfillmentMethod ? <p>{fulfillmentMethodLabel(order.fulfillmentMethod)}</p> : null}
              {order.fulfillAddress ? <p>{order.fulfillAddress}</p> : null}
              {order.fulfillAt ? <p>{formatHongKongDateTime(order.fulfillAt)}</p> : null}
            </section>
            <section aria-label="印刷與金額" className="grid content-start gap-2 text-sm">
              <p>{paperSizeLabel(order.paperSize, order)} · {order.copyQuantity} 張</p>
              <OrderInkColors colorIds={order.inkColorIds} />
              <p>平均每張 {formatHkd(Math.round(order.revenueCents / order.copyQuantity))}</p>
              <p className="text-2xl font-black">總額 {formatHkd(order.revenueCents)}</p>
            </section>
          </div>
          <section className="grid gap-3" aria-labelledby="admin-artwork">
            <h2 id="admin-artwork" className="text-lg font-black">稿件</h2>
            {hasPlates ? <OrderInkPlates orderId={id} plates={order.inkPlates} showDownloads /> : order.fileName ? (
              <a className="w-fit break-all text-sm underline" href={url + "/file/content?download=1"}>{order.fileName}</a>
            ) : <p className="text-sm">尚無稿件</p>}
          </section>
          {order.paymentProofFileName ? (
            <section className="grid gap-3 border-t border-foreground/40 pt-5" aria-labelledby="admin-proof">
              <h2 id="admin-proof" className="text-lg font-black">{reviewing ? "付款待核對" : "付款截圖"}</h2>
              <p className="break-all text-sm">{order.paymentProofFileName}</p>
              {unavailableProofKey === (order.paymentProofObjectKey ?? order.paymentProofFileName) ? <p role="status">無法顯示付款截圖。請重新整理後再試。</p> : (
                // The private file route checks the administrator session before serving the image.
                // eslint-disable-next-line @next/next/no-img-element
                <img key={order.paymentProofObjectKey} src={proofEndpoint} alt="PayMe 付款截圖"
                  onError={() => setUnavailableProofKey(order.paymentProofObjectKey ?? order.paymentProofFileName ?? null)}
                  className="max-h-[32rem] max-w-full object-contain object-left" />
              )}
              {reviewing ? (
                <div className="flex flex-wrap gap-2">
                  <Button disabled={busy} onClick={() => review("paid")}>確認已到帳</Button>
                  <Button variant="outline" disabled={busy} onClick={() => review("unpaid")}>退回未付款</Button>
                </div>
              ) : null}
            </section>
          ) : null}
          {!reviewing && next ? (
            <Button className="w-fit" disabled={busy} onClick={() => void update(url, { status: next })}>
              {next === "printing" ? "標記已列印" : "標記已完成"}
            </Button>
          ) : null}
        </>
      ) : null}
    </main>
  );
}
