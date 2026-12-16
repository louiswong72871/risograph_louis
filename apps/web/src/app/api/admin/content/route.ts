import type { NextRequest } from "next/server";

import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";
import { readAdminSiteContent, restoreSiteContent, saveSiteContent } from "@/lib/site-content";

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  try {
    return json(await readAdminSiteContent(), 200, request);
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "讀取失敗。";
    console.error("rs_site_content admin read failed", message);
    return json({ error: "無法讀取網站內容。" }, 500, request);
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const payload = await readJson(request);
  const result = await saveSiteContent(payload, auth.actor.id);
  if (!result.ok) return json({ error: result.error }, result.status, request);
  return json(result.data, 200, request);
}

export async function DELETE(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  const result = await restoreSiteContent(request.nextUrl.searchParams.get("key"));
  if (!result.ok) return json({ error: result.error }, result.status, request);
  return json(result.data, 200, request);
}

async function readJson(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
