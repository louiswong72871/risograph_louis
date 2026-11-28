"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { PaymentBadge, StatusBadge } from "@/components/status-badge";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatTwd } from "@/lib/money";
import { paperSizeLabel } from "@/lib/labels";
import type { Order } from "@/lib/types";

export default function OrdersPage() {
  const { user, loading } = useStudio();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !user) return;
    let cancelled = false;
    fetch("/api/orders")
      .then(async (response) => {
        const body = (await response.json()) as { orders?: Order[]; error?: string };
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

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <div className="mb-6 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">我的訂單</h1>
          <p className="mt-1 text-sm text-muted-foreground">只看你自己的印單與目前印製狀態。</p>
        </div>
        <Button asChild>
          <Link href="/orders/new">新印單</Link>
        </Button>
      </div>
      {!loading && !user ? (
        <Card>
          <CardContent className="pt-5">
            <p>請先登入。若還在示範模式，到登入頁選「以顧客身分繼續」。</p>
            <Button asChild className="mt-4">
              <Link href="/login">前往登入</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}
      {error ? <p className="font-bold text-destructive">{error}</p> : null}
      {user && orders === null && !error ? <p>正在讀取訂單…</p> : null}
      {user && orders?.length === 0 ? (
        <Card>
          <CardContent className="pt-5">還沒有訂單。建立第一張孔版印單吧。</CardContent>
        </Card>
      ) : null}
      <div className="grid gap-4">
        {orders?.map((order) => (
          <Card key={order.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                {order.fileName ?? "未命名稿件"}
                <StatusBadge status={order.status} />
                <PaymentBadge status={order.paymentStatus} />
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <p>
                {paperSizeLabel(order.paperSize)} · {order.inkColorCount} 色 · {order.copyQuantity} 張 · {formatTwd(order.revenueCents)}
              </p>
              <Button asChild variant="outline" size="sm">
                <Link href={`/orders/${order.id}`}>查看</Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </main>
  );
}
