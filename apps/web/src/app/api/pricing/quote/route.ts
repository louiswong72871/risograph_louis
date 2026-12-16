import type { NextRequest } from "next/server";

import { json } from "@/lib/http";
import { quoteOrder, validateQuoteInput } from "@/lib/pricing";

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const record = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const parsed = validateQuoteInput({
    paperSize: record.paperSize,
    inkColorCount: record.inkColorCount,
    copyQuantity: record.copyQuantity,
    widthMm: record.widthMm,
    heightMm: record.heightMm,
  });
  if (!parsed.ok) return json({ error: parsed.error }, 400, request);
  // Quote is the price-list revenue only. Usage-based 例子 costs are not
  // public and cannot be completed until paper is assigned.
  return json({ quote: quoteOrder(parsed.value) }, 200, request);
}
