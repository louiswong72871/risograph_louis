import { connection, NextResponse, type NextRequest } from "next/server";

import { getActor, guestTokenFromRequest } from "@/lib/auth";
import { json } from "@/lib/http";
import { getOrderRepository } from "@/lib/orders-repo";
import { hasOrderAccess } from "@/lib/orders-service";
import { readPaymePaymentUrl } from "@/lib/payme";

export async function GET(request: NextRequest) {
  await connection();
  const actor = await getActor(request);
  const orderId = request.nextUrl.searchParams.get("orderId");
  if (!orderId || !/^[0-9a-f-]{36}$/i.test(orderId)) {
    return json({ error: "請提供訂單編號。" }, 400, request);
  }

  const guestToken = guestTokenFromRequest(request, orderId);
  const order = await getOrderRepository().get(orderId);
  if (!order || !/^[0-9a-f-]{36}$/i.test(order.id) || !(await hasOrderAccess(actor, order, guestToken))) {
    if (!actor && !guestToken) return json({ error: "請先登入。" }, 401, request);
    return json({ error: "找不到這張訂單。" }, 404, request);
  }
  if (order.paymentStatus !== "awaiting_payme") {
    return json({ error: "這張訂單不是 PayMe 待確認。" }, 409, request);
  }
  if (order.paymentProofFileName) {
    return json({ error: "付款截圖已送交核對，請勿重複付款。" }, 409, request);
  }

  const target = readPaymePaymentUrl(process.env.PAYME_PAYMENT_URL);
  if (!target) {
    const back = new URL(`/orders/${order.id}`, request.url);
    back.searchParams.set("checkout", "payme-setup");
    return NextResponse.redirect(back);
  }

  const response = NextResponse.redirect(target);
  response.headers.set("cache-control", "no-store");
  response.headers.set("referrer-policy", "no-referrer");
  return response;
}
