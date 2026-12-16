import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { json } from "@/lib/http";
import { publish, validId } from "@/lib/material-images";

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ("response" in auth) return auth.response;
  try {
    const form = await request.formData();
    const id = String(form.get("id"));
    const file = form.get("file");
    const remove = form.get("remove") === "yes";
    if (!validId(id) || (!remove && !(file instanceof File))) return json({ error: "請選擇素材和圖片。" }, 400, request);
    const ok = await publish(id, file instanceof File && !remove ? file : null, String(form.get("alt") ?? ""));
    return ok ? json({ ok }, 200, request) : json({ error: "請填寫圖片描述並選擇 3 MB 以內的 PNG 或 JPEG。" }, 400, request);
  } catch {
    return json({ error: "無法更新參考圖，請確認 R2 連線。" }, 503, request);
  }
}
