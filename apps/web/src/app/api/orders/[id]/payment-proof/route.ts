import type { NextRequest } from "next/server";

import { getActor, guestTokenFromRequest } from "@/lib/auth";
import { fileResponse, json } from "@/lib/http";
import { readPaymentProof, savePaymentProof } from "@/lib/payment-proof";
import { toClientOrder } from "@/lib/orders-service";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Context) {
  const actor = await getActor(request);
  const { id } = await context.params;
  const guestToken = guestTokenFromRequest(request, id);
  try {
    const result = await readPaymentProof(actor, id, guestToken);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return fileResponse(result.bytes, {
      contentType: result.contentType,
      fileName: result.fileName,
      request,
    });
  } catch (error) {
    console.error("payment proof read failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "無法讀取付款截圖。" }, 500, request);
  }
}

export async function POST(request: NextRequest, context: Context) {
  const actor = await getActor(request);
  const { id } = await context.params;
  const guestToken = guestTokenFromRequest(request, id);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return json({ error: "請選擇付款截圖。" }, 400, request);
  }
  try {
    const result = await savePaymentProof(
      actor,
      id,
      {
        fileName: file.name,
        contentType: file.type,
        bytes: new Uint8Array(await file.arrayBuffer()),
      },
      guestToken,
    );
    if (!result.ok) {
      if (result.status === 404 && !actor && !guestToken) {
        return json({ error: "請先登入。" }, 401, request);
      }
      return json({ error: result.error }, result.status, request);
    }
    return json({ order: toClientOrder(result.order) }, 200, request);
  } catch (error) {
    console.error("payment proof upload failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "無法上傳付款截圖。" }, 500, request);
  }
}
