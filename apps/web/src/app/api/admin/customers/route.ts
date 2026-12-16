import type { NextRequest } from "next/server";

import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";
import { listCustomers } from "@/lib/orders-service";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  return json({ customers: await listCustomers() }, 200, request);
}
