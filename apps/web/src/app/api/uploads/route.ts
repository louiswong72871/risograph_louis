import type { NextRequest } from "next/server";

import { getActor } from "@/lib/auth";
import { json } from "@/lib/http";
import { storeR2UploadFor } from "@/lib/orders-service";
import { decodeObjectKeyHeader } from "@/lib/upload-validation";

export async function PUT(request: NextRequest) {
  const actor = await getActor(request);
  const objectKey = decodeObjectKeyHeader(request.nextUrl.searchParams.get("objectKey"))
    ?? decodeObjectKeyHeader(request.headers.get("x-object-key"));
  const contentType = request.headers.get("content-type");
  const bytes = new Uint8Array(await request.arrayBuffer());
  try {
    const result = await storeR2UploadFor(actor, {
      objectKey,
      contentType,
      bytes,
      uploadGrant: request.headers.get("x-upload-grant"),
    });
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(result.data, 200, request);
  } catch (error) {
    console.error("upload failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "無法儲存稿件。" }, 500, request);
  }
}
