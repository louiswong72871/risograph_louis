import type { NextRequest } from "next/server";

import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";
import {
  createPaperStockItem,
  listPaperAllocations,
  listPaperInventory,
  receivePaperInbound,
  updatePaperSettings,
} from "@/lib/paper-inventory-store";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  try {
    const [stock, allocations] = await Promise.all([listPaperInventory(), listPaperAllocations()]);
    return json({ stock, allocations }, 200, request);
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "讀取失敗。";
    console.error("paper inventory read failed", message);
    return json({ error: "無法讀取紙張庫存。" }, 500, request);
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const payload = await readJson(request);
  const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
  try {
    const result =
      record && typeof record.paperStockId === "string"
        ? await receivePaperInbound(payload, auth.actor.id)
        : await createPaperStockItem(payload, auth.actor.id);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(result.data, 200, request);
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "儲存失敗。";
    console.error("paper inventory write failed", message);
    return json({ error: "無法儲存紙張庫存。" }, 500, request);
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const payload = await readJson(request);
  try {
    const result = await updatePaperSettings(payload);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(result.data, 200, request);
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "更新失敗。";
    console.error("paper settings failed", message);
    return json({ error: "無法更新紙張庫存設定。" }, 500, request);
  }
}

async function readJson(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
