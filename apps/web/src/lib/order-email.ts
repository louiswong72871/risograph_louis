import { STUDIO_NAME } from "@/lib/brand";
import { fulfillmentMethodLabel, PICKUP_EXAMPLE_ADDRESS } from "@/lib/fulfill-choice";
import { formatHongKongDateTime } from "@/lib/fulfill-time";
import { orderDisplayRef } from "@/lib/order-ref";
import type { OrderRepository } from "@/lib/orders-repo";
import type { FulfillmentMethod, Order, PaymentStatus } from "@/lib/types";

export const ORDER_EMAIL_KINDS = ["payment_recorded", "ready_for_handover"] as const;
export type OrderEmailKind = (typeof ORDER_EMAIL_KINDS)[number];

export type OrderEmailMessage = {
  subject: string;
  text: string;
};

export type OrderEmailSendResult =
  | { ok: true; skipped?: false }
  | { ok: false; skipped: true; reason: string }
  | { ok: false; skipped: false; reason: string; status?: number };

type Sleep = (ms: number) => Promise<void>;

const defaultSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function isOrderEmailKind(value: unknown): value is OrderEmailKind {
  return value === "payment_recorded" || value === "ready_for_handover";
}

export type OrderEmailEnv = {
  RESEND_API_KEY?: string;
  ORDER_EMAIL_FROM?: string;
  NEXT_PUBLIC_APP_URL?: string;
  [key: string]: string | undefined;
};

export function readOrderEmailConfig(env: OrderEmailEnv = process.env as OrderEmailEnv): {
  apiKey: string | null;
  from: string | null;
  configured: boolean;
} {
  const apiKey = env.RESEND_API_KEY?.trim() || null;
  const from = env.ORDER_EMAIL_FROM?.trim() || null;
  return { apiKey, from, configured: Boolean(apiKey && from) };
}

/** Member or guest email already stored on the order. */
export function resolveOrderEmailRecipient(order: Pick<Order, "customerEmail">): string | null {
  const email = order.customerEmail?.trim() ?? "";
  if (!email || !email.includes("@")) return null;
  return email;
}

export function shouldSendPaymentRecordedEmail(paymentStatus: PaymentStatus): boolean {
  // Real paid only. Demo checkout still notifies n8n, but never Resend.
  return paymentStatus === "paid";
}

export function buildOrderEmail(
  kind: OrderEmailKind,
  order: Pick<
    Order,
    | "id"
    | "orderSeq"
    | "customerName"
    | "fulfillmentMethod"
    | "fulfillAddress"
    | "fulfillAt"
    | "paymentStatus"
  >,
  appUrl: string,
): OrderEmailMessage {
  const ref = orderDisplayRef(order);
  const name = order.customerName?.trim() || "你好";
  const method = order.fulfillmentMethod ?? null;
  const methodLine = method ? `交收方式：${fulfillmentMethodLabel(method)}` : null;
  const timeLabel = formatHongKongDateTime(order.fulfillAt);
  const timeLine = timeLabel
    ? method === "mail"
      ? `寄出時間：${timeLabel}`
      : `交收時間：${timeLabel}`
    : null;
  const orderUrl = orderPageUrl(appUrl, order.id);
  const footer = ["", `訂單頁：${orderUrl}`, "", `— ${STUDIO_NAME}`, "（系統通知，請勿直接回覆。）"].join(
    "\n",
  );

  if (kind === "payment_recorded") {
    const lines = [
      `${name}，你好：`,
      "",
      `我們已確認訂單 ${ref} 的付款。`,
      methodLine,
      timeLine,
      footer,
    ].filter((line): line is string => line !== null);
    return {
      subject: `訂單 ${ref} 已確認付款`,
      text: lines.join("\n"),
    };
  }

  const handover = handoverCopy(method, order.fulfillAddress ?? null);
  const lines = [
    `${name}，你好：`,
    "",
    `訂單 ${ref} 的印製狀態已更新為「完成」。`,
    handover.lead,
    methodLine,
    timeLine,
    handover.extra,
    footer,
  ].filter((line): line is string => line !== null && line !== "");
  return {
    subject: handover.subject(ref),
    text: lines.join("\n"),
  };
}

function handoverCopy(
  method: FulfillmentMethod | null,
  fulfillAddress: string | null,
): {
  subject: (ref: string) => string;
  lead: string;
  extra: string | null;
} {
  switch (method) {
    case "pickup":
      return {
        subject: (ref) => `訂單 ${ref} 可以取件`,
        lead: "印件已可到店取件。",
        extra: PICKUP_EXAMPLE_ADDRESS,
      };
    case "meetup":
      return {
        subject: (ref) => `訂單 ${ref} 可安排面交`,
        lead: "印件已可安排面交。",
        extra: fulfillAddress ? `面交地址：${fulfillAddress}` : null,
      };
    case "mail":
      return {
        subject: (ref) => `訂單 ${ref} 準備寄出`,
        lead: fulfillAddress
          ? `印件已可寄出至訂單登記的地址：${fulfillAddress}。`
          : "印件已可寄出至訂單登記的地址。",
        extra: null,
      };
    default:
      return {
        subject: (ref) => `訂單 ${ref} 已完成`,
        lead: "印件已完成，可安排交收。",
        extra: null,
      };
  }
}

export function orderPageUrl(appUrl: string, orderId: string): string {
  const base = appUrl.endsWith("/") ? appUrl : `${appUrl}/`;
  return new URL(`orders/${orderId}`, base).toString();
}

/**
 * Post one email through Resend. Missing config skips (like n8n).
 * Bounded retries on 429/5xx; other 4xx stop immediately.
 */
export async function postResendEmail(input: {
  apiKey: string | undefined;
  from: string | undefined;
  to: string;
  subject: string;
  text: string;
  fetchImpl?: typeof fetch;
  sleep?: Sleep;
  attempts?: number;
}): Promise<OrderEmailSendResult> {
  if (!input.apiKey || !input.from) {
    return { ok: false, skipped: true, reason: "resend_not_configured" };
  }

  const fetchImpl = input.fetchImpl ?? fetch;
  const sleep = input.sleep ?? defaultSleep;
  const attempts = input.attempts ?? 3;
  let lastStatus: number | undefined;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${input.apiKey}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          from: input.from,
          to: [input.to],
          subject: input.subject,
          text: input.text,
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (response.ok) {
        return { ok: true };
      }
      lastStatus = response.status;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable) {
        return { ok: false, skipped: false, reason: "resend_rejected", status: response.status };
      }
    } catch {
      lastStatus = undefined;
    }
    if (attempt < attempts) {
      await sleep(200 * attempt);
    }
  }

  return { ok: false, skipped: false, reason: "resend_failed", status: lastStatus };
}

/**
 * Send one customer email kind for an order. Never throws.
 * Claims idempotency before send so retries do not double-mail.
 */
export async function notifyCustomerOrderEmail(input: {
  kind: OrderEmailKind;
  order: Order;
  repo: OrderRepository;
  appUrl?: string;
  env?: OrderEmailEnv;
  fetchImpl?: typeof fetch;
  sleep?: Sleep;
}): Promise<OrderEmailSendResult> {
  try {
    if (input.kind === "payment_recorded" && !shouldSendPaymentRecordedEmail(input.order.paymentStatus)) {
      return { ok: false, skipped: true, reason: "not_paid_status" };
    }

    const config = readOrderEmailConfig(input.env ?? (process.env as OrderEmailEnv));
    if (!config.configured) {
      return { ok: false, skipped: true, reason: "resend_not_configured" };
    }

    const to = resolveOrderEmailRecipient(input.order);
    if (!to) {
      return { ok: false, skipped: true, reason: "missing_recipient" };
    }

    const claimed = await input.repo.claimOrderEmailEvent(input.order.id, input.kind);
    if (!claimed) {
      return { ok: false, skipped: true, reason: "already_sent" };
    }

    const appUrl =
      input.appUrl ??
      (input.env?.NEXT_PUBLIC_APP_URL?.trim() ||
        (process.env.NEXT_PUBLIC_APP_URL as string | undefined)?.trim() ||
        "http://127.0.0.1:43123");
    const message = buildOrderEmail(input.kind, input.order, appUrl);
    const result = await postResendEmail({
      apiKey: config.apiKey ?? undefined,
      from: config.from ?? undefined,
      to,
      subject: message.subject,
      text: message.text,
      fetchImpl: input.fetchImpl,
      sleep: input.sleep,
    });
    if (!result.ok && !result.skipped) {
      console.error("order email send failed", {
        kind: input.kind,
        orderId: input.order.id,
        reason: result.reason,
        status: result.status,
      });
    }
    return result;
  } catch (error) {
    console.error(
      "order email notify failed",
      error instanceof Error ? error.message : "unknown",
      { kind: input.kind, orderId: input.order.id },
    );
    return { ok: false, skipped: false, reason: "unexpected_error" };
  }
}
