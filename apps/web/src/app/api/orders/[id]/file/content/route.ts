import type { NextRequest } from "next/server";

import { requireActor } from "@/lib/auth";
import { fileResponse, json } from "@/lib/http";
import { fileContentFor } from "@/lib/orders-service";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireActor(request);
  if ("response" in auth) return auth.response;
  const { id } = await context.params;
  const download = request.nextUrl.searchParams.get("download") === "1";
  try {
    const result = await fileContentFor(auth.actor, id);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return fileResponse(result.data.bytes, {
      contentType: result.data.contentType,
      fileName: result.data.fileName,
      download,
      request,
    });
  } catch (error) {
    console.error("artwork content failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "無法取得稿件。" }, 500, request);
  }
}
