"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { PaymentBadge, StatusBadge } from "@/components/status-badge";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OrderInkColors } from "@/components/order-ink-colors";
import { paperSizeLabel } from "@/lib/labels";
import { formatHkd } from "@/lib/money";
import type { CustomerRecord, Order, Role } from "@/lib/types";

type CustomerDetail = {
  customer: CustomerRecord;
  orders: Order[];
};

export default function CustomerDetailPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-3xl px-6 py-12">正在讀取顧客…</main>}>
      <CustomerDetail />
    </Suspense>
  );
}

function CustomerDetail() {
  const params = useParams<{ id: string }>();
  const { user, loading } = useStudio();
  const [detail, setDetail] = useState<CustomerDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [savingRole, setSavingRole] = useState(false);
  const [version, setVersion] = useState(0);

  async function changeRole(role: Role) {
    const label = role === "admin" ? "店務" : "顧客";
    if (!window.confirm(`確定要把這位使用者設為${label}？`)) return;
    setRoleError(null);
    setSavingRole(true);
    try {
      const response = await fetch(`/api/admin/customers/${params.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        setRoleError(body.error ?? "更新角色失敗。");
        return;
      }
      setVersion((current) => current + 1);
    } catch {
      setRoleError("更新角色失敗。");
    } finally {
      setSavingRole(false);
    }
  }

  useEffect(() => {
    if (loading || user?.role !== "admin" || !params.id) return;
    let cancelled = false;
    fetch(`/api/admin/customers/${params.id}`)
      .then(async (response) => {
        const body = (await response.json()) as CustomerDetail & { error?: string };
        if (!response.ok) throw new Error(body.error ?? "讀取顧客失敗。");
        if (!cancelled) setDetail(body);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "讀取顧客失敗。");
      });
    return () => {
      cancelled = true;
    };
  }, [loading, params.id, user, version]);

  if (!loading && user?.role !== "admin") {
    return (
      <main className="mx-auto max-w-lg px-6 py-12">
        <p>需要店務管理員身分。</p>
      </main>
    );
  }

  const customer = detail?.customer;
  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Button asChild variant="ghost" size="sm">
        <Link href="/admin/customers">回顧客名單</Link>
      </Button>
      {error ? <p className="mt-4 font-bold text-destructive">{error}</p> : null}
      {!customer && !error ? <p className="mt-6">正在讀取顧客…</p> : null}
      {customer ? (
        <>
          <h1 className="mt-3 text-3xl font-black">{customer.displayName}</h1>
          <p className="mt-2 text-sm leading-6">
            {customer.email} · {customer.role === "admin" ? "店務" : "顧客"} · {customer.orderCount} 張訂單 · 已入帳營收{" "}
            {formatHkd(customer.realizedRevenueCents)}
            {(customer.phone || customer.address) ? (
              <>
                <br />
                {customer.phone ? `電話 ${customer.phone}` : ""}
                {customer.phone && customer.address ? " · " : ""}
                {customer.address ? `地址 ${customer.address}` : ""}
              </>
            ) : null}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={savingRole || customer.role === "admin"}
              onClick={() => void changeRole("admin")}
            >
              設為店務
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={savingRole || customer.role === "customer"}
              onClick={() => void changeRole("customer")}
            >
              設為顧客
            </Button>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">ADMIN_EMAILS 裡的信箱下次登入仍會升為店務。</p>
          {roleError ? <p className="mt-2 text-sm font-bold text-destructive">{roleError}</p> : null}
          {detail.orders.length === 0 ? <p className="mt-6">這位顧客還沒有訂單。</p> : null}
          <div className="mt-6 grid gap-4">
            {detail.orders.map((order) => (
              <Card key={order.id}>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                    {order.fileName ?? "未命名稿件"}
                    <StatusBadge status={order.status} />
                    <PaymentBadge status={order.paymentStatus} />
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 text-sm leading-6">
                  <p>
                    {paperSizeLabel(order.paperSize, order)} · {order.inkColorCount} 色（
                    <OrderInkColors colorIds={order.inkColorIds} />） · {order.copyQuantity} 張 · 營收{" "}
                    {formatHkd(order.revenueCents)}
                  </p>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/orders/${order.id}`}>查看訂單</Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      ) : null}
    </main>
  );
}
