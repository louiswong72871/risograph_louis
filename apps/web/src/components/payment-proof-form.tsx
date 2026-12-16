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
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !allowUpload || order.paymentProofFileName) return;
    if (!selectedFile) {
      setError("請選擇付款截圖。");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", selectedFile);
      const response = await fetch(`/api/orders/${order.id}/payment-proof`, {
        method: "POST",
        headers: guestOrderHeaders(order.id, access),
        body,
      });
      const payload = (await response.json()) as { order?: Order; error?: string };
      if (!response.ok || !payload.order) throw new Error(payload.error ?? "無法上傳付款截圖。");
      onUpdated(payload.order);
      setSelectedFile(null);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "無法上傳付款截圖。");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-3">
      <p className="font-black">付款截圖</p>
      {order.paymentProofFileName ? (
        <p role="status" className="break-all">{order.paymentProofFileName}</p>
      ) : allowUpload ? (
        <form className="grid gap-3" onSubmit={(event) => void onSubmit(event)}>
          {selectedFile ? (
            <>
              <p className="break-all">{selectedFile.name}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={pending} onClick={() => {
                  setSelectedFile(null);
                  setError(null);
                }}>移除</Button>
                <Button type="submit" disabled={pending}>{pending ? "提交中…" : "提交店務核對"}</Button>
              </div>
            </>
          ) : (
            <label className="grid gap-2 text-sm font-bold" htmlFor="payment-proof">
              選擇 PNG 或 JPG
              <input
                id="payment-proof"
                type="file"
                accept="image/png,image/jpeg"
                onChange={(event) => {
                  setSelectedFile(event.currentTarget.files?.[0] ?? null);
                  setError(null);
                }}
              />
            </label>
          )}
        </form>
      ) : null}
      {error ? <p className="font-bold text-destructive">{error}</p> : null}
    </div>
  );
}
