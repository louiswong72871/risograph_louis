import type { Order } from "@/lib/types";

export const STRIPE_FULFILLMENT_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
] as const;

export type StripeFulfillmentEventType = (typeof STRIPE_FULFILLMENT_EVENTS)[number];

export type StripeSessionFacts = {
  eventId: string;
  eventType: StripeFulfillmentEventType;
  sessionId: string;
  orderId: string | null;
  paymentStatus: string | null;
  amountTotal: number | null;
};

export type FulfillmentDecision =
  | {
      action: "ignore";
      reason:
        | "already_processed"
        | "missing_order"
        | "order_mismatch"
        | "not_paid"
        | "payment_failed"
        | "amount_mismatch"
        | "already_fulfilled";
    }
  | { action: "fulfill"; orderId: string; sessionId: string; eventId: string };

type StripeEventLike = {
  id: string;
  type: string;
  data: { object: unknown };
};

export function factsFromStripeEvent(
  event: StripeEventLike,
): { ok: true; facts: StripeSessionFacts } | { ok: false; reason: "unsupported_event" } {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
    case "checkout.session.async_payment_failed":
      break;
    default:
      return { ok: false, reason: "unsupported_event" };
  }

  const session = asRecord(event.data.object);
  const metadata = asRecord(session?.metadata);
  const metadataOrderId = typeof metadata?.order_id === "string" ? metadata.order_id : null;
  const clientReference =
    typeof session?.client_reference_id === "string" ? session.client_reference_id : null;

  return {
    ok: true,
    facts: {
      eventId: event.id,
      eventType: event.type,
      sessionId: typeof session?.id === "string" ? session.id : "",
      orderId: metadataOrderId ?? clientReference,
      paymentStatus: typeof session?.payment_status === "string" ? session.payment_status : null,
      amountTotal: typeof session?.amount_total === "number" ? session.amount_total : null,
    },
  };
}

export function decideStripeFulfillment(input: {
  order: Pick<Order, "id" | "paymentStatus" | "revenueCents"> | null;
  alreadyProcessed: boolean;
  facts: StripeSessionFacts;
}): FulfillmentDecision {
  if (input.alreadyProcessed) {
    return { action: "ignore", reason: "already_processed" };
  }

  switch (input.facts.eventType) {
    case "checkout.session.async_payment_failed":
      return { action: "ignore", reason: "payment_failed" };
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      break;
    default: {
      const exhaustive: never = input.facts.eventType;
      return exhaustive;
    }
  }

  if (!input.order || !input.facts.orderId) {
    return { action: "ignore", reason: "missing_order" };
  }
  if (input.facts.orderId !== input.order.id) {
    return { action: "ignore", reason: "order_mismatch" };
  }
  if (input.facts.paymentStatus !== "paid") {
    return { action: "ignore", reason: "not_paid" };
  }
  if (input.facts.amountTotal === null || input.facts.amountTotal !== input.order.revenueCents) {
    return { action: "ignore", reason: "amount_mismatch" };
  }
  switch (input.order.paymentStatus) {
    case "paid":
    case "demo":
      return { action: "ignore", reason: "already_fulfilled" };
    case "unpaid":
    case "awaiting_payme":
    case "cancelled":
      break;
    default: {
      const exhaustive: never = input.order.paymentStatus;
      return exhaustive;
    }
  }
  if (input.facts.sessionId === "") {
    return { action: "ignore", reason: "missing_order" };
  }
  return {
    action: "fulfill",
    orderId: input.order.id,
    sessionId: input.facts.sessionId,
    eventId: input.facts.eventId,
  };
}

export type FulfillmentRepository = {
  get(id: string): Promise<Order | null>;
  hasStripeEvent(eventId: string): Promise<boolean>;
  recordStripeEvent(eventId: string, orderId: string): Promise<void>;
  markPaidIfUnpaid(id: string, sessionId: string): Promise<Order | null>;
};

export type FulfillmentResult = {
  httpStatus: number;
  body: { received: true; fulfilled?: boolean; ignored?: string };
  notifyOrder: Order | null;
};

export async function fulfillStripeEvent(
  event: StripeEventLike,
  repo: FulfillmentRepository,
): Promise<FulfillmentResult> {
  const parsed = factsFromStripeEvent(event);
  if (!parsed.ok) {
    return { httpStatus: 200, body: { received: true, ignored: parsed.reason }, notifyOrder: null };
  }

  const alreadyProcessed = await repo.hasStripeEvent(parsed.facts.eventId);
  const orderId = isOrderUuid(parsed.facts.orderId) ? parsed.facts.orderId : null;
  const order = orderId ? await repo.get(orderId) : null;
  const decision = decideStripeFulfillment({
    order,
    alreadyProcessed,
    facts: { ...parsed.facts, orderId },
  });

  if (decision.action === "ignore") {
    return {
      httpStatus: 200,
      body: { received: true, ignored: decision.reason },
      notifyOrder: null,
    };
  }

  const updated = await repo.markPaidIfUnpaid(decision.orderId, decision.sessionId);
  await repo.recordStripeEvent(decision.eventId, decision.orderId);
  if (!updated) {
    return {
      httpStatus: 200,
      body: { received: true, ignored: "already_fulfilled" },
      notifyOrder: null,
    };
  }
  return {
    httpStatus: 200,
    body: { received: true, fulfilled: true },
    notifyOrder: updated,
  };
}

function isOrderUuid(value: string | null): value is string {
  // Orders can use a deterministic hash in PostgreSQL's UUID format.
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object") return null;
  return value as Record<string, unknown>;
}
