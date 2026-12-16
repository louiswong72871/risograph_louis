import type { NextRequest } from "next/server";

import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";
import { listInkInventory, receiveInkInbound, updateInkSettings } from "@/lib/ink-inventory-store";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  try {
    return json({ stock: await listInkInventory() }, 200, request);
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "讀取失敗。";
    console.error("ink inventory read failed", message);
    return json({ error: "無法讀取油墨庫存。" }, 500, request);
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const payload = await readJson(request);
  try {
    const result = await receiveInkInbound(payload, auth.actor.id);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(result.data, 200, request);
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "入庫失敗。";
    console.error("ink inbound failed", message);
    return json({ error: "無法入庫。" }, 500, request);
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const payload = await readJson(request);
  try {
    const result = await updateInkSettings(payload);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    return json(result.data, 200, request);
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "更新失敗。";
    console.error("ink settings failed", message);
    return json({ error: "無法更新油墨庫存設定。" }, 500, request);
  }
}

async function readJson(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
