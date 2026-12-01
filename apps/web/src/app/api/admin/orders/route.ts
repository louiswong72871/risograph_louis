import type { NextRequest } from "next/server";

import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";
import { getOrderRepository } from "@/lib/orders-repo";
import { toClientOrder } from "@/lib/orders-service";
import { grossProfitCents } from "@/lib/profit";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const orders = await getOrderRepository().listAll();
  return json(
    {
      orders: orders.map((order) => ({ ...toClientOrder(order), grossProfitCents: grossProfitCents(order) })),
    },
    200,
    request,
  );
}
