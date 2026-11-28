"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatTwd } from "@/lib/money";
import type { CustomerRecord } from "@/lib/types";

export default function CustomersPage() {
  const { user, loading } = useStudio();
  const [customers, setCustomers] = useState<CustomerRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading || user?.role !== "admin") return;
    let cancelled = false;
    fetch("/api/admin/customers")
      .then(async (response) => {
        const body = (await response.json()) as { customers?: CustomerRecord[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "讀取顧客失敗。");
        if (!cancelled) setCustomers(body.customers ?? []);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "讀取顧客失敗。");
      });
    return () => {
      cancelled = true;
    };
  }, [loading, user]);

  if (!loading && user?.role !== "admin") {
    return (
      <main className="mx-auto max-w-lg px-4 py-12">
        <p>需要店務管理員身分。</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <Button asChild variant="ghost" size="sm">
        <Link href="/admin">回店務看板</Link>
      </Button>
      <h1 className="mt-3 text-3xl font-black">顧客</h1>
      <p className="mt-1 text-sm text-muted-foreground">正式環境的名單來自 Supabase rs_profiles。示範模式只有兩位固定使用者。</p>
      {error ? <p className="mt-4 font-bold text-destructive">{error}</p> : null}
      {customers === null && !error ? <p className="mt-6">正在讀取顧客…</p> : null}
      {customers?.length === 0 ? <p className="mt-6">還沒有顧客。</p> : null}
      <div className="mt-6 grid gap-3">
        {customers?.map((customer) => (
          <Card key={customer.id}>
            <CardHeader>
              <CardTitle className="text-base">
                {customer.displayName}
                <span className="ml-2 text-xs font-bold text-muted-foreground">
                  {customer.role === "admin" ? "店務" : "顧客"}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {customer.email} · {customer.orderCount} 張訂單 · 已入帳營收 {formatTwd(customer.realizedRevenueCents)}
            </CardContent>
          </Card>
        ))}
      </div>
    </main>
  );
}
