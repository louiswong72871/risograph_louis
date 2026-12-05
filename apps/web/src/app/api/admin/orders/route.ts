import type { NextRequest } from "next/server";

import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";
import { getOrderRepository } from "@/lib/orders-repo";
import { toClientOrder } from "@/lib/orders-service";
import { listPaperAllocations } from "@/lib/paper-inventory-store";
import { grossProfitCents } from "@/lib/profit";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const [orders, allocations] = await Promise.all([
    getOrderRepository().listAll(),
    listPaperAllocations(),
  ]);
  const allocationByOrder = new Map(allocations.map((item) => [item.orderId, item]));
  return json(
    {
      orders: orders.map((order) => ({
        ...toClientOrder(order),
        grossProfitCents: grossProfitCents(order),
        paperAllocation: allocationByOrder.get(order.id) ?? null,
      })),
    },
    200,
    request,
  );
}
