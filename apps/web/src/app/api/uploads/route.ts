import type { NextRequest } from "next/server";

import { requireActor } from "@/lib/auth";
import { json } from "@/lib/http";
import { storeR2UploadFor } from "@/lib/orders-service";

export async function PUT(request: NextRequest) {
  const auth = await requireActor(request);
  if ("response" in auth) return auth.response;
  const objectKey = request.headers.get("x-object-key");
  const contentType = request.headers.get("content-type");
  const bytes = new Uint8Array(await request.arrayBuffer());
  try {
    const result = await storeR2UploadFor(auth.actor, { objectKey, contentType, bytes });
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(result.data, 200, request);
  } catch (error) {
    console.error("upload failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "無法儲存稿件。" }, 500, request);
  }
}
