"use client";

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PICKUP_EXAMPLE_ADDRESS,
  fulfillmentMethodLabel,
  fulfillmentNeedsAddress,
  fulfillmentNeedsCustomerTime,
  type FulfillmentMethod,
} from "@/lib/fulfill-choice";
import { formatHongKongDateTime, hongKongDateTimeLocalMin } from "@/lib/fulfill-time";
import { guestOrderHeaders } from "@/lib/guest-access-client";
import {
  canCustomerEditUnpaidOrder,
  defaultEditFulfillAtLocal,
} from "@/lib/unpaid-order-edit";
import type { Order } from "@/lib/types";

type Props = {
  order: Order;
  access?: string | null;
  onUpdated: (order: Order) => void;
};

export function UnpaidOrderActions({ order, access, onUpdated }: Props) {
  const editable = canCustomerEditUnpaidOrder(order);
  const [busy, setBusy] = useState<"cancel" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [method, setMethod] = useState<FulfillmentMethod | null>(order.fulfillmentMethod ?? null);
  const [address, setAddress] = useState(order.fulfillAddress ?? "");
  const [fulfillAtLocal, setFulfillAtLocal] = useState(defaultEditFulfillAtLocal(order));
  const needsAddress = fulfillmentNeedsAddress(method);
  const needsTime = fulfillmentNeedsCustomerTime(method);

  const minLocal = useMemo(
    () => hongKongDateTimeLocalMin(new Date(order.createdAt)),
    [order.createdAt],
  );

  if (!editable) {
    if (order.paymentStatus === "cancelled") {
      return (
        <p className="rounded-md border-2 border-foreground bg-accent p-3 text-sm">
          這張訂單已取消，不能再付款或修改交收。原訂單編號仍保留。
        </p>
      );
    }
    return null;
  }

  async function cancelOrder() {
    if (!window.confirm("確定取消這張未付款訂單？取消後不能再付款。")) return;
    setBusy("cancel");
    setError(null);
    try {
      const response = await fetch(`/api/orders/${order.id}/cancel`, {
        method: "POST",
        headers: guestOrderHeaders(order.id, access),
      });
      const body = (await response.json()) as { order?: Order; error?: string };
      if (!response.ok || !body.order) throw new Error(body.error ?? "取消失敗。");
      onUpdated(body.order);
      setEditing(false);
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "取消失敗。");
    } finally {
      setBusy(null);
    }
  }

  async function saveFulfillment() {
    if (!method) {
      setError("請選擇交收方式。");
      return;
    }
    setBusy("save");
    setError(null);
    try {
      const response = await fetch(`/api/orders/${order.id}/fulfillment`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          ...guestOrderHeaders(order.id, access),
        },
        body: JSON.stringify({
          fulfillmentMethod: method,
          fulfillAddress: fulfillmentNeedsAddress(method) ? address : null,
          fulfillAt: fulfillmentNeedsCustomerTime(method) ? fulfillAtLocal : undefined,
        }),
      });
      const body = (await response.json()) as { order?: Order; error?: string };
      if (!response.ok || !body.order) throw new Error(body.error ?? "更新失敗。");
      onUpdated(body.order);
      setEditing(false);
      setAddress(body.order.fulfillAddress ?? "");
      setMethod(body.order.fulfillmentMethod ?? null);
      setFulfillAtLocal(defaultEditFulfillAtLocal(body.order));
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "更新失敗。");
    } finally {
      setBusy(null);
    }
  }

  function startEdit() {
    setMethod(order.fulfillmentMethod ?? null);
    setAddress(order.fulfillAddress ?? "");
    setFulfillAtLocal(defaultEditFulfillAtLocal(order));
    setError(null);
    setEditing(true);
  }

  return (
    <div className="mt-2 grid gap-3 border-t-2 border-foreground pt-4">
      <p className="text-sm font-black">未付款訂單</p>
      <p className="text-sm leading-6">
        可以取消，或只改交收方式、地址與時間。印件規格與價錢不能在這裡改。
      </p>
      {error ? <p className="text-sm font-bold text-destructive">{error}</p> : null}
      {!editing ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={busy !== null} onClick={startEdit}>
            修改交收
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy !== null}
            onClick={() => void cancelOrder()}
          >
            {busy === "cancel" ? "取消中…" : "取消訂單"}
          </Button>
        </div>
      ) : (
        <div className="grid gap-3">
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ["pickup", "到店自取"],
                ["meetup", "面交"],
                ["mail", "郵寄到地址"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={method === value}
                onClick={() => {
                  setMethod(value);
                  if (value === "pickup") setAddress("");
                }}
                className={`min-h-12 border-2 px-3 text-sm font-black ${
                  method === value
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-foreground bg-card"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {method === "pickup" ? <p className="text-sm">{PICKUP_EXAMPLE_ADDRESS}</p> : null}
          {method === "mail" ? (
            <p className="text-sm">
              郵寄不需選時間；寄出時間會維持為原下單後一星期
              {order.fulfillmentMethod === "mail" && formatHongKongDateTime(order.fulfillAt)
                ? `（目前 ${formatHongKongDateTime(order.fulfillAt)}）`
                : ""}
              。
            </p>
          ) : null}
          <label className="grid gap-2 text-sm font-black" htmlFor="edit-fulfill-address">
            {method === "mail" ? "郵寄地址" : method === "meetup" ? "面交地址" : "交收地址"}
            <Input
              id="edit-fulfill-address"
              disabled={!needsAddress}
              value={needsAddress ? address : ""}
              onChange={(event) => setAddress(event.target.value)}
            />
          </label>
          <label className="grid gap-2 text-sm font-black" htmlFor="edit-fulfill-at">
            交收時間
            <Input
              id="edit-fulfill-at"
              type="datetime-local"
              disabled={!needsTime}
              min={minLocal}
              value={needsTime ? fulfillAtLocal : ""}
              onChange={(event) => setFulfillAtLocal(event.target.value)}
            />
            {needsTime ? (
              <span className="font-medium text-muted-foreground">
                最早可選原下單時間後 5 個工作天；不能選已過去的時間。
              </span>
            ) : null}
          </label>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={busy !== null} onClick={() => void saveFulfillment()}>
              {busy === "save" ? "儲存中…" : "儲存交收"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy !== null}
              onClick={() => {
                setEditing(false);
                setError(null);
              }}
            >
              返回
            </Button>
          </div>
          {method ? (
            <p className="text-sm text-muted-foreground">
              將改為 {fulfillmentMethodLabel(method)}
              {fulfillmentNeedsAddress(method) && address.trim() ? ` · ${address.trim()}` : ""}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
