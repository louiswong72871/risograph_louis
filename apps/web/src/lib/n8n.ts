export type OrderEventName = "order.paid" | "order.status_changed";

export type OrderEventPayload = {
  eventId: string;
  type: OrderEventName;
  occurredAt: string;
  order: {
    id: string;
    userId: string | null;
    status: string;
    paymentStatus: string;
    revenueCents: number;
    inkCostCents: number;
    paperCostCents: number;
    otherCostCents: number;
  };
};

export type NotifyResult =
  | { ok: true; attempts: number; skipped?: false }
  | { ok: false; attempts: number; skipped: boolean; status?: number };

type Sleep = (ms: number) => Promise<void>;

const defaultSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Bounded retries: 3 attempts, linear backoff, no retry on most 4xx.
 * 429 and 5xx retry. Duplicate deliveries are the receiver's job (`eventId`).
 */
export async function postOrderEvent(input: {
  url: string | undefined;
  secret: string | undefined;
  payload: OrderEventPayload;
  fetchImpl?: typeof fetch;
  sleep?: Sleep;
  attempts?: number;
}): Promise<NotifyResult> {
  if (!input.url || !input.secret) {
    return { ok: false, attempts: 0, skipped: true };
  }

  const fetchImpl = input.fetchImpl ?? fetch;
  const sleep = input.sleep ?? defaultSleep;
  const attempts = input.attempts ?? 3;
  let lastStatus: number | undefined;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetchImpl(input.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-webhook-secret": input.secret,
          "x-event-id": input.payload.eventId,
        },
        body: JSON.stringify(input.payload),
        signal: AbortSignal.timeout(5_000),
      });
      if (response.ok) {
        return { ok: true, attempts: attempt };
      }
      lastStatus = response.status;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable) {
        return { ok: false, attempts: attempt, skipped: false, status: response.status };
      }
    } catch {
      lastStatus = undefined;
    }
    if (attempt < attempts) {
      await sleep(200 * attempt);
    }
  }

  return { ok: false, attempts, skipped: false, status: lastStatus };
}

export async function notifyOrderEvent(payload: OrderEventPayload): Promise<NotifyResult> {
  const result = await postOrderEvent({
    url: process.env.N8N_WEBHOOK_URL,
    secret: process.env.N8N_WEBHOOK_SECRET,
    payload,
  });
  if (!result.ok && !result.skipped) {
    console.error("n8n webhook failed", { type: payload.type, attempts: result.attempts, status: result.status });
  }
  return result;
}
