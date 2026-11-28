import type { NextRequest } from "next/server";

import { requireActor } from "@/lib/auth";
import { json } from "@/lib/http";
import { downloadFor } from "@/lib/orders-service";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireActor(request);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  try {
    const result = await downloadFor(auth.actor, id);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(result.data, 200, request);
  } catch (error) {
    console.error("download link failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "無法產生下載連結。" }, 500, request);
  }
}
