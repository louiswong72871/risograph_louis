import type { NextRequest } from "next/server";

import { requireActor, requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";
import { getOrderRepository } from "@/lib/orders-repo";
import { inkDeductionMessage } from "@/lib/ink-inventory-store";
import { updateOrder } from "@/lib/orders-service";
import { grossProfitCents } from "@/lib/profit";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Context) {
  const auth = await requireActor(request);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const order = await getOrderRepository().get(id);
  if (!order) return json({ error: "找不到這張訂單。" }, 404, request);
  if (auth.actor.role !== "admin" && order.userId !== auth.actor.id) {
    return json({ error: "不能查看別人的訂單。" }, 403, request);
  }
  return json({ order, grossProfitCents: grossProfitCents(order) }, 200, request);
}

export async function PATCH(request: NextRequest, context: Context) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  try {
    const result = await updateOrder(id, body);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(
      {
        order: result.data.order,
        grossProfitCents: grossProfitCents(result.data.order),
        inkDeduction: result.data.inkDeduction,
        inkDeductionMessage: result.data.inkDeduction ? inkDeductionMessage(result.data.inkDeduction) : null,
      },
      200,
      request,
    );
  } catch (error) {
    console.error("update order failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "更新訂單失敗。" }, 500, request);
  }
}
