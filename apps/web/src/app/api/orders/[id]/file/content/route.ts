import type { NextRequest } from "next/server";

import { getActor, guestTokenFromRequest } from "@/lib/auth";
import { fileResponse, json } from "@/lib/http";
import { fileContentFor } from "@/lib/orders-service";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const actor = await getActor(request);
  const { id } = await context.params;
  const guestToken = guestTokenFromRequest(request, id);
  const colorId = request.nextUrl.searchParams.get("color");
  const download = request.nextUrl.searchParams.get("download") === "1";
  try {
    const result = await fileContentFor(actor, id, undefined, {}, guestToken, colorId);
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
