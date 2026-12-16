import type { NextRequest } from "next/server";

import { getActor } from "@/lib/auth";
import { json } from "@/lib/http";
import { createPresign } from "@/lib/orders-service";

export async function POST(request: NextRequest) {
  const actor = await getActor(request);
  const body: unknown = await request.json().catch(() => null);
  try {
    const result = await createPresign(actor, body);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(result.data, 200, request);
  } catch (error) {
    console.error("presign failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "無法產生上傳網址。" }, 500, request);
  }
}
