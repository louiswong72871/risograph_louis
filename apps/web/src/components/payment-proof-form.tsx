"use client";

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { guestOrderHeaders } from "@/lib/guest-access-client";
import type { Order } from "@/lib/types";

export function PaymentProofForm({
  order,
  access,
  allowUpload,
  onUpdated,
}: {
  order: Order;
  access: string | null;
  allowUpload: boolean;
  onUpdated: (order: Order) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const proofUrl = order.paymentProofFileName
    ? `/api/orders/${order.id}/payment-proof${access ? `?access=${encodeURIComponent(access)}` : ""}`
    : null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem("proof");
    const file = input instanceof HTMLInputElement ? input.files?.[0] : null;
    if (!file) {
      setError("請選擇付款截圖。");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch(`/api/orders/${order.id}/payment-proof`, {
        method: "POST",
        headers: guestOrderHeaders(order.id, access),
        body,
      });
      const payload = (await response.json()) as { order?: Order; error?: string };
      if (!response.ok || !payload.order) throw new Error(payload.error ?? "無法上傳付款截圖。");
      onUpdated(payload.order);
      event.currentTarget.reset();
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "無法上傳付款截圖。");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-3">
      {allowUpload && order.paymentProofFileName && order.paymentStatus === "awaiting_payme" ? (
        <p>已提交付款截圖，店務正在核對，毋須再次付款。</p>
      ) : allowUpload ? (
        <p>完成 PayMe 付款後，請把付款成功畫面截圖上傳。截圖只作付款參考，訂單仍是待確認，店務核對到帳後才會標成已付款。</p>
      ) : null}
      {proofUrl ? (
        <img
          src={proofUrl}
          alt="PayMe 付款截圖"
          className="aspect-[4/3] max-w-xs border-2 border-foreground bg-card object-contain"
        />
      ) : allowUpload ? (
        <p>尚未上傳付款截圖。</p>
      ) : null}
      {allowUpload ? (
        <form className="grid gap-3" onSubmit={(event) => void onSubmit(event)}>
          <label className="grid gap-2 text-sm font-black" htmlFor="payment-proof">
            付款截圖（PNG 或 JPG）
            <input
              id="payment-proof"
              name="proof"
              type="file"
              accept="image/png,image/jpeg"
              className="text-sm font-normal"
            />
          </label>
          <Button type="submit" disabled={pending}>
            {pending ? "上傳中…" : order.paymentProofFileName ? "更換付款截圖" : "上傳付款截圖"}
          </Button>
        </form>
      ) : null}
      {error ? <p className="font-bold text-destructive">{error}</p> : null}
    </div>
  );
}
