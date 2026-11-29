import type { NextRequest } from "next/server";

import { requireActor } from "@/lib/auth";
import { json } from "@/lib/http";
import { grossProfitCents } from "@/lib/profit";
import { quoteOrder, validateQuoteInput } from "@/lib/pricing";

export async function POST(request: NextRequest) {
  const auth = await requireActor(request);
  if ("response" in auth) return auth.response;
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
  return json(
    {
      quote,
      grossProfitCents: grossProfitCents({
        revenueCents: quote.revenueCents,
        inkCostCents: quote.suggestedInkCostCents,
        paperCostCents: quote.suggestedPaperCostCents,
        otherCostCents: quote.suggestedOtherCostCents,
      }),
    },
    200,
    request,
  );
}
