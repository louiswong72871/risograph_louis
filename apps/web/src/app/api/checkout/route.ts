import type { NextRequest } from "next/server";

import { requireActor } from "@/lib/auth";
import { json } from "@/lib/http";
import { startCheckout } from "@/lib/orders-service";

export async function POST(request: NextRequest) {
  const auth = await requireActor(request);
  if ("response" in auth) return auth.response;
  const body: unknown = await request.json().catch(() => null);
  const orderId =
    body && typeof body === "object" && "orderId" in body
      ? (body as { orderId?: unknown }).orderId
      : null;
  if (typeof orderId !== "string" || orderId.length === 0) {
    return json({ error: "請提供訂單編號。" }, 400, request);
  }
  try {
    const result = await startCheckout(auth.actor, orderId);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(result.data, 200, request);
  } catch (error) {
    console.error("checkout failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "無法建立結帳。" }, 500, request);
  }
}
