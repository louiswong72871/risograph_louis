import type { NextRequest } from "next/server";

import { requireActor } from "@/lib/auth";
import { json } from "@/lib/http";
import { getOrderRepository } from "@/lib/orders-repo";
import { createOrder } from "@/lib/orders-service";

export async function GET(request: NextRequest) {
  const auth = await requireActor(request);
  if ("response" in auth) return auth.response;
  const orders = await getOrderRepository().listForUser(auth.actor.id);
  return json({ orders }, 200, request);
}

export async function POST(request: NextRequest) {
  const auth = await requireActor(request);
  if ("response" in auth) return auth.response;
  const body: unknown = await request.json().catch(() => null);
  try {
    const result = await createOrder(auth.actor, body);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(result.data, 201, request);
  } catch (error) {
    console.error("create order failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "建立訂單失敗。" }, 500, request);
  }
}
