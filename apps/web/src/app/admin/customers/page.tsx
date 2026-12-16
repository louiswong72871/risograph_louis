"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatHkd } from "@/lib/money";
import { DEFAULT_PAGE_SIZE, pageWindow } from "@/lib/pagination";
import type { CustomerRecord } from "@/lib/types";

export default function CustomersPage() {
  const { user, loading } = useStudio();
  const [customers, setCustomers] = useState<CustomerRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);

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
      <main className="mx-auto max-w-lg px-6 py-12">
        <p>需要店務管理員身分。</p>
      </main>
    );
  }

  const paged = customers === null ? null : pageWindow(customers, page, DEFAULT_PAGE_SIZE);

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <Button asChild variant="ghost" size="sm">
        <Link href="/admin">回店務看板</Link>
      </Button>
      <h1 className="mt-3 text-3xl font-black">顧客</h1>
      {error ? <p className="mt-4 font-bold text-destructive">{error}</p> : null}
      {customers === null && !error ? <p className="mt-6">正在讀取顧客…</p> : null}
      {paged ? (
        <div className="mt-6 grid gap-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>名稱</TableHead>
                <TableHead>角色</TableHead>
                <TableHead>電子郵件</TableHead>
                <TableHead>訂單數</TableHead>
                <TableHead>已入帳營收</TableHead>
                <TableHead>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>還沒有顧客。</TableCell>
                </TableRow>
              ) : (
                paged.rows.map((customer) => (
                  <TableRow key={customer.id}>
                    <TableCell className="font-black">
                      <Link href={`/admin/customers/${customer.id}`}>{customer.displayName}</Link>
                    </TableCell>
                    <TableCell>{customer.role === "admin" ? "店務" : "顧客"}</TableCell>
                    <TableCell>{customer.email}</TableCell>
                    <TableCell>{customer.orderCount}</TableCell>
                    <TableCell>{formatHkd(customer.realizedRevenueCents)}</TableCell>
                    <TableCell>
                      <Button asChild variant="outline" size="sm">
                        <Link href={`/admin/customers/${customer.id}`}>查看</Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <Pagination page={paged.page} pageCount={paged.pageCount} onPageChange={setPage} />
        </div>
      ) : null}
    </main>
  );
}
