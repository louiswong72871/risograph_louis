import type { NextRequest } from "next/server";

import { getActor } from "@/lib/auth";
import { json } from "@/lib/http";
import { grossProfitCents } from "@/lib/profit";
import { quoteOrder, validateQuoteInput } from "@/lib/pricing";

export async function POST(request: NextRequest) {
  const actor = await getActor(request);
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
  const quote = quoteOrder(parsed.value);
  const payload: Record<string, unknown> = { quote };
  if (actor?.role === "admin") {
    payload.grossProfitCents = grossProfitCents({
      revenueCents: quote.revenueCents,
      inkCostCents: quote.suggestedInkCostCents,
      paperCostCents: quote.suggestedPaperCostCents,
      otherCostCents: quote.suggestedOtherCostCents,
    });
  }
  return json(payload, 200, request);
}
