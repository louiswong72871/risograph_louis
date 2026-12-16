import type { NextRequest } from "next/server";

import { getActor, guestTokenFromRequest, requireAdmin } from "@/lib/auth";
import { guestOrderCookie, toCustomerOrder } from "@/lib/guest-order";
import { appendSetCookie, json } from "@/lib/http";
import { getOrderRepository } from "@/lib/orders-repo";
import { advanceOrderProgress, hasOrderAccess, toClientOrder } from "@/lib/orders-service";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Context) {
  const actor = await getActor(request);
  const { id } = await context.params;
  const guestToken = guestTokenFromRequest(request, id);
  const order = await getOrderRepository().get(id);
  if (!order || !(await hasOrderAccess(actor, order, guestToken))) {
    if (!actor && !guestToken) return json({ error: "請先登入。" }, 401, request);
    return json({ error: "找不到這張訂單。" }, 404, request);
  }
  const payload = actor?.role === "admin"
    ? { order: toClientOrder(order) }
    : { order: toCustomerOrder(order) };
  const response = json(payload, 200, request);
  if (guestToken && order.userId == null) {
    return appendSetCookie(response, guestOrderCookie(order.id, guestToken, request.url));
  }
  return response;
}

export async function PATCH(request: NextRequest, context: Context) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  try {
    const result = await advanceOrderProgress(id, body);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json({ order: toClientOrder(result.data.order) }, 200, request);
  } catch (error) {
    console.error("update order failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "更新訂單失敗。" }, 500, request);
  }
}
