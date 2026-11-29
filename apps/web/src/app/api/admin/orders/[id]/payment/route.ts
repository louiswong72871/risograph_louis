import type { NextRequest } from "next/server";

import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";
import { reviewPaymePayment } from "@/lib/orders-service";
import { grossProfitCents } from "@/lib/profit";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  try {
    const result = await reviewPaymePayment(id, body);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(
      { order: result.data.order, grossProfitCents: grossProfitCents(result.data.order) },
      200,
      request,
    );
  } catch (error) {
    console.error("review payme payment failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "更新付款狀態失敗。" }, 500, request);
  }
}
