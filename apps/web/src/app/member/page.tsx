"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Input } from "@/components/ui/input";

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
  const { user, loading, refresh, logout } = useStudio();
  const [tab, setTab] = useState("全部");
  const [orders, setOrders] = useState<Order[] | null>(null);
  const visible = orders?.filter(order => {
    const pending = order.paymentStatus === "unpaid" || order.paymentStatus === "awaiting_payme";
    if (tab === "待付款") return pending;
    if (tab === "已完成") return order.status === "completed" && !pending && order.paymentStatus !== "cancelled";
    return true;
  });
  const [error, setError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [previousUser, setPreviousUser] = useState(user);

  if (user !== previousUser) {
    setPreviousUser(user);
    setDisplayName(user?.displayName ?? "");
    setPhone(user?.phone ?? "");
    setAddress(user?.address ?? "");
  }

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

  async function saveProfile() {
    setSavingProfile(true);
    setProfileMessage(null);
    try {
      const response = await fetch("/api/me", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName, phone, address }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "無法更新資料。");
      await refresh();
      setProfileMessage("已儲存稱呼、電話和地址。");
    } catch (caught: unknown) {
      setProfileMessage(caught instanceof Error ? caught.message : "無法更新資料。");
    } finally {
      setSavingProfile(false);
    }
  }

  if (!loading && !user) {
    return (
      <main className="mx-auto max-w-lg px-6 py-12">
        <Card>
          <CardContent className="grid gap-4 pt-5">
            <FlowPath />
            <Button asChild>
              <Link href="/login">登入</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/login?mode=register">註冊會員</Link>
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
            <CardTitle className="flex flex-wrap items-center justify-between gap-3">
              {user.displayName}
              <Button type="button" variant="outline" size="sm" onClick={() => void logout()}>
                登出
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm sm:grid-cols-[7rem_minmax(0,1fr)] sm:items-center">
            <PngFrame alt={`${user.displayName}的會員`} className="aspect-square" />
            <div className="grid gap-3">
            <p>{user.email}</p>
            <p className="font-black">{user.role === "admin" ? "店務" : "顧客"}</p>
            <label className="grid gap-1 text-sm font-black" htmlFor="member-name">
              稱呼
              <Input id="member-name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
            </label>
            <label className="grid gap-1 text-sm font-black" htmlFor="member-phone">
              電話
              <Input id="member-phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
            </label>
            <label className="grid gap-1 text-sm font-black" htmlFor="member-address">
              地址
              <Input id="member-address" value={address} onChange={(event) => setAddress(event.target.value)} />
            </label>
            <Button
              type="button"
              aria-busy={savingProfile}
              onClick={() => {
                if (savingProfile) {
                  setProfileMessage("正在儲存，請稍候。");
                  return;
                }
                void saveProfile();
              }}
            >
              {savingProfile ? "儲存中…" : "儲存資料"}
            </Button>
            {profileMessage ? <p role="status" className="text-sm">{profileMessage}</p> : null}
            </div>
          </CardContent>
        </Card>
      ) : null}
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-xl font-black">訂單</h2>
        <Button asChild>
          <Link href="/orders/new">建立印單</Link>
        </Button>
      </div>
      {error ? <p className="font-bold text-destructive">{error}</p> : null}
      <div className="flex flex-wrap gap-2" role="group" aria-label="篩選訂單">
        {["全部", "待付款", "已完成"].map(label => (
          <Button key={label} aria-pressed={tab === label} variant={tab === label ? "default" : "outline"}
            onClick={() => setTab(label)}>{label}</Button>
        ))}
      </div>
      {orders?.length && !visible?.length ? <p>沒有{tab}的訂單。</p> : null}
      {user && orders === null && !error ? <p>訂單</p> : null}
      {user && orders?.length === 0 ? (
        <Card>
          <CardContent className="pt-5">
            <FlowPath />
          </CardContent>
        </Card>
      ) : null}
      <div className="grid gap-4">
        {visible?.map((order) => (
          <Card key={order.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                {order.fileName ?? "未命名稿件"}
                <StatusBadge status={order.status} />
                <PaymentBadge status={order.paymentStatus} proofFileName={order.paymentProofFileName} />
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
