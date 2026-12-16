import type { NextRequest } from "next/server";

import { getActor, requireActor } from "@/lib/auth";
import { guestOrderCookie, toCustomerOrder } from "@/lib/guest-order";
import { appendSetCookie, json } from "@/lib/http";
import { getOrderRepository } from "@/lib/orders-repo";
import { createOrder } from "@/lib/orders-service";

export async function GET(request: NextRequest) {
  const auth = await requireActor(request);
  if ("response" in auth) return auth.response;
  const orders = (await getOrderRepository().listForUser(auth.actor.id)).map(toCustomerOrder);
  return json({ orders }, 200, request);
}

export async function POST(request: NextRequest) {
  const actor = await getActor(request);
  const body: unknown = await request.json().catch(() => null);
  try {
    const result = await createOrder(actor, body);
    if (!result.ok) return json({ error: result.error, code: result.code, colorId: result.colorId }, result.status, request);
    const payload = { order: toCustomerOrder(result.data.order), guestAccessToken: result.data.guestAccessToken };
    const response = json(payload, 201, request);
    if (result.data.guestAccessToken) {
      return appendSetCookie(
        response,
        guestOrderCookie(result.data.order.id, result.data.guestAccessToken, request.url),
      );
    }
    return response;
  } catch (error) {
    console.error("create order failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "建立訂單失敗。" }, 500, request);
  }
}
