import type { NextRequest } from "next/server";

import { getActor, guestTokenFromRequest } from "@/lib/auth";
import { json } from "@/lib/http";
import { updateUnpaidFulfillment } from "@/lib/orders-service";
import { toCustomerOrder } from "@/lib/guest-order";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const actor = await getActor(request);
  const { id } = await context.params;
  const guestToken = guestTokenFromRequest(request, id);
  const body: unknown = await request.json().catch(() => null);
  try {
    const result = await updateUnpaidFulfillment(actor, id, body, guestToken);
    if (!result.ok) {
      if (result.status === 404 && !actor && !guestToken) {
        return json({ error: "請先登入。" }, 401, request);
      }
      return json({ error: result.error }, result.status, request);
    }
    return json({ order: toCustomerOrder(result.data.order) }, 200, request);
  } catch (error) {
    console.error("update unpaid fulfillment failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "更新交收失敗。" }, 500, request);
  }
}
