"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

import { PaymentBadge } from "@/components/status-badge";
import { Input } from "@/components/ui/input";
import { ADMIN_PAYMENT_FILTERS, adminPaymentFilterLabel, matchesOrderKeyword, matchesPaymentFilter, parseAdminPaymentFilter } from "@/lib/admin-orders";
import { formatHongKongDateTime } from "@/lib/fulfill-time";
import { formatHkd } from "@/lib/money";
import { ORDER_PROGRESS_LABELS, orderProgress } from "@/lib/order-progress";
import { orderDisplayRef } from "@/lib/order-ref";
import type { Order } from "@/lib/types";

export default function AdminOrdersPage() {
  return <Suspense fallback={<p className="p-8">正在讀取訂單…</p>}><Orders /></Suspense>;
}

function Orders() {
  const search = useSearchParams();
  const router = useRouter();
  const paymentFilter = parseAdminPaymentFilter(search.get("payment"));
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [keyword, setKeyword] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/admin/orders", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "讀取訂單失敗。");
        setOrders(body.orders);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, []);

  const visible = orders?.filter((order) =>
    matchesPaymentFilter(order.paymentStatus, paymentFilter) && matchesOrderKeyword(order, keyword)
  );

  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-6 py-10">
      <h1 className="text-3xl font-black">訂單</h1>
      <div className="grid gap-4 sm:grid-cols-[12rem_1fr]">
        <label className="grid gap-1 text-sm font-bold">
          付款狀態
          <select className="h-11 border-2 bg-card px-3" value={paymentFilter}
            onChange={(event) => {
              const params = new URLSearchParams(search);
              const next = parseAdminPaymentFilter(event.target.value);
              if (next === "all") params.delete("payment");
              else params.set("payment", next);
              router.replace(params.size ? "/admin/orders?" + params : "/admin/orders", { scroll: false });
            }}>
            {ADMIN_PAYMENT_FILTERS.map((filter) => <option key={filter} value={filter}>{adminPaymentFilterLabel(filter)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-bold">
          搜尋訂單
          <Input value={keyword} placeholder="訂單編號、姓名、電郵或檔名" onChange={(event) => setKeyword(event.target.value)} />
        </label>
      </div>
      {error ? <p role="alert">{error}</p> : !visible ? <p role="status">正在讀取訂單…</p> : visible.length === 0 ? <p>沒有符合條件的訂單。</p> : (
        <ul className="divide-y divide-foreground/30 border-y-2 border-foreground">
          {visible.map((order) => (
            <li key={order.id}>
              <Link href={"/admin/orders/" + order.id} className="grid gap-2 px-3 py-4 hover:bg-card sm:grid-cols-[6rem_1fr_auto] sm:items-center">
                <span className="font-mono font-bold">{orderDisplayRef(order)}</span>
                <span className="grid gap-1 text-sm">
                  <span>{order.customerName}</span>
                  <span>{formatHongKongDateTime(order.createdAt)}</span>
                </span>
                <span className="flex flex-wrap items-center gap-2 text-sm font-bold">
                  <span>{formatHkd(order.revenueCents)}</span>
                  <span>{order.paymentStatus === "cancelled" ? "已取消" : ORDER_PROGRESS_LABELS[orderProgress(order)]}</span>
                  {order.paymentStatus === "awaiting_payme" && order.paymentProofFileName ? (
                    <PaymentBadge status={order.paymentStatus} proofFileName={order.paymentProofFileName} />
                  ) : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
