import type { NextRequest } from "next/server";

import { getActor, guestTokenFromRequest } from "@/lib/auth";
import { guestOrderCookie, toCustomerOrder } from "@/lib/guest-order";
import { appendSetCookie, json } from "@/lib/http";
import { startCheckout } from "@/lib/orders-service";
import { parseCheckoutMethod } from "@/lib/payme";

export async function POST(request: NextRequest) {
  const actor = await getActor(request);
  const body: unknown = await request.json().catch(() => null);
  const record = body && typeof body === "object" ? (body as { orderId?: unknown; method?: unknown }) : null;
  const orderId = record?.orderId;
  if (typeof orderId !== "string" || orderId.length === 0) {
    return json({ error: "請提供訂單編號。" }, 400, request);
  }
  const method = parseCheckoutMethod(record && "method" in record ? record.method : undefined);
  if (!method) return json({ error: "付款方式必須是 Stripe 或 PayMe。" }, 400, request);
  const guestToken = guestTokenFromRequest(request, orderId);
  try {
    const result = await startCheckout(actor, orderId, method, guestToken);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    const response = json({ ...result.data, order: toCustomerOrder(result.data.order) }, 200, request);
    if (guestToken && result.data.order.userId == null) {
      return appendSetCookie(response, guestOrderCookie(result.data.order.id, guestToken, request.url));
    }
    return response;
  } catch (error) {
    console.error("checkout failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "無法建立結帳。" }, 500, request);
  }
}
