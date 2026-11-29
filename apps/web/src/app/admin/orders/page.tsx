"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { OrderFinanceForm } from "@/components/order-finance-form";
import { artworkAlt, PngFrame } from "@/components/png-frame";
import { PaymentBadge, StatusBadge } from "@/components/status-badge";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { paperSizeLabel } from "@/lib/labels";
import { formatHkd } from "@/lib/money";
import type { Order } from "@/lib/types";

type ListedOrder = Order & { grossProfitCents: number };

export default function AdminOrdersPage() {
  const { user, loading } = useStudio();
  const [orders, setOrders] = useState<ListedOrder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fileNote, setFileNote] = useState<string | null>(null);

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

  async function download(id: string) {
    setFileNote(null);
    const response = await fetch(`/api/orders/${id}/file`);
    const body = (await response.json()) as { error?: string; downloadUrl?: string | null; message?: string };
    if (!response.ok) {
      setFileNote(body.error ?? "無法取得檔案。");
      return;
    }
    if (body.downloadUrl) {
      window.open(body.downloadUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setFileNote(body.message ?? "示範模式沒有真實檔案。");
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
      <h1 className="mt-3 text-3xl font-black">全部訂單</h1>
      {error ? <p className="mt-4 font-bold text-destructive">{error}</p> : null}
      {fileNote ? <p className="mt-4 text-sm">{fileNote}</p> : null}
      {orders === null && !error ? <p className="mt-6">正在讀取訂單…</p> : null}
      {orders?.length === 0 ? <p className="mt-6">還沒有訂單。</p> : null}
      <div className="mt-6 grid gap-4">
        {orders?.map((order) => (
          <Card key={order.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                {order.customerName}
                <StatusBadge status={order.status} />
                <PaymentBadge status={order.paymentStatus} />
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <PngFrame alt={artworkAlt(order.fileName)} className="aspect-[4/3] max-w-xs" />
              <p className="text-sm leading-6">
                {order.customerEmail} · {order.fileName} · {paperSizeLabel(order.paperSize, order)} · {order.inkColorCount} 色 ·{" "}
                {order.copyQuantity} 張
                <br />
                物件鍵 {order.r2ObjectKey ?? "無"} · 目前毛利 {formatHkd(order.grossProfitCents)}
                {order.paymentStatus === "awaiting_payme"
                  ? " · PayMe 待確認。工作室核對到帳後，這張單才計入營收。"
                  : ""}
              </p>
              <Button variant="outline" size="sm" onClick={() => void download(order.id)}>
                授權下載連結
              </Button>
              <OrderFinanceForm
                order={order}
                onUpdated={(updated) => {
                  setOrders((current) =>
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
