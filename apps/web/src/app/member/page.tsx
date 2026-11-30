"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { FlowPath } from "@/components/flow-path";
import { artworkAlt, PngFrame } from "@/components/png-frame";
import { PaymentBadge, StatusBadge } from "@/components/status-badge";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OrderInkColors } from "@/components/order-ink-colors";
import { paperSizeLabel } from "@/lib/labels";
import { formatHkd } from "@/lib/money";
import type { Order } from "@/lib/types";

export default function MemberPage() {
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

  if (!loading && !user) {
    return (
      <main className="mx-auto max-w-lg px-6 py-12">
        <Card>
          <CardContent className="grid gap-4 pt-5">
            <FlowPath />
            <Button asChild>
              <Link href="/login">登入</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto grid max-w-3xl gap-8 px-6 py-12">
      <h1 className="text-3xl font-black">會員</h1>
      {user ? (
        <Card>
          <CardHeader>
            <CardTitle>{user.displayName}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm sm:grid-cols-[7rem_minmax(0,1fr)] sm:items-center">
            <PngFrame alt={`${user.displayName}的會員`} className="aspect-square" />
            <div>
            <p>{user.email}</p>
            <p className="font-black">{user.role === "admin" ? "店務" : "顧客"}</p>
            </div>
          </CardContent>
        </Card>
      ) : null}
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-xl font-black">訂單</h2>
        <Button asChild>
          <Link href="/orders/new">新印單</Link>
        </Button>
      </div>
      {error ? <p className="font-bold text-destructive">{error}</p> : null}
      {user && orders === null && !error ? <p>訂單</p> : null}
      {user && orders?.length === 0 ? (
        <Card>
          <CardContent className="pt-5">
            <FlowPath />
          </CardContent>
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
              <PngFrame alt={artworkAlt(order.fileName)} className="aspect-square w-24" />
              <p>
                {paperSizeLabel(order.paperSize, order)} · {order.inkColorCount} 色（
                <OrderInkColors colorIds={order.inkColorIds} />） · {order.copyQuantity} 張 · {formatHkd(order.revenueCents)}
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
