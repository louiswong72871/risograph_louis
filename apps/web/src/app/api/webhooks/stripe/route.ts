import type { NextRequest } from "next/server";

import { integrationStatus } from "@/lib/env";
import { fulfillStripeEvent } from "@/lib/fulfillment";
import { json } from "@/lib/http";
import { getOrderRepository } from "@/lib/orders-repo";
import { notifyPaid } from "@/lib/orders-service";
import { getStripe } from "@/lib/stripe-server";

export async function POST(request: NextRequest) {
  const status = integrationStatus();
  if (!status.stripe) {
    return json({ error: "Stripe webhook 尚未設定。" }, 503, request);
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) return json({ error: "缺少 Stripe 簽章。" }, 400, request);

  const rawBody = await request.text();
  const stripe = getStripe();
  let event: ReturnType<typeof stripe.webhooks.constructEvent>;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET ?? "");
  } catch {
    return json({ error: "簽章驗證失敗。" }, 400, request);
  }

  try {
    const result = await fulfillStripeEvent(event, getOrderRepository());
    if (result.notifyOrder) {
      await notifyPaid(result.notifyOrder);
    }
    return json(result.body, result.httpStatus, request);
  } catch (error) {
    console.error("stripe fulfillment failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "入帳處理失敗。" }, 500, request);
  }
}
