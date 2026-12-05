import type { NextRequest } from "next/server";

import { json } from "@/lib/http";
import { listPublicPaperCatalog } from "@/lib/paper-inventory-store";

export async function GET(request: NextRequest) {
  try {
    const papers = await listPublicPaperCatalog();
    return json({ papers }, 200, request);
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "讀取失敗。";
    console.error("public paper catalog failed", message);
    return json({ error: "無法讀取可選紙種。" }, 500, request);
  }
}
