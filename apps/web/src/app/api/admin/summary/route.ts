import type { NextRequest } from "next/server";

import { parseSummaryFilter } from "@/lib/admin-summary";
import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";
import { getOrderRepository } from "@/lib/orders-repo";
import { adminSummary } from "@/lib/orders-service";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const filter = parseSummaryFilter(request.nextUrl.searchParams);
  if (!filter.ok) return json({ error: filter.error }, 400, request);
  return json(await adminSummary(getOrderRepository(), filter.value), 200, request);
}
