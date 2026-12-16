import type { NextRequest } from "next/server";

import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";
import { getCustomer, setCustomerRole } from "@/lib/orders-service";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Context) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const detail = await getCustomer(id);
  if (!detail) return json({ error: "找不到這位顧客。" }, 404, request);
  return json(detail, 200, request);
}

export async function PATCH(request: NextRequest, context: Context) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const body: unknown = await request.json().catch(() => null);
  const role = body && typeof body === "object" && "role" in body ? body.role : undefined;
  try {
    const result = await setCustomerRole(id, role);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(result.data, 200, request);
  } catch (error) {
    console.error("update role failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "更新角色失敗。" }, 500, request);
  }
}
