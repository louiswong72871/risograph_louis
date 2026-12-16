import type { NextRequest } from "next/server";

import { getActor, guestTokenFromRequest } from "@/lib/auth";
import { json } from "@/lib/http";
import { downloadFor } from "@/lib/orders-service";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const actor = await getActor(request);
  const { id } = await context.params;
  const guestToken = guestTokenFromRequest(request, id);
  const colorId = request.nextUrl.searchParams.get("color");
  try {
    const result = await downloadFor(actor, id, undefined, {}, guestToken, colorId);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(result.data, 200, request);
  } catch (error) {
    console.error("download link failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "無法產生下載連結。" }, 500, request);
  }
}
