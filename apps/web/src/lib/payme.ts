import type { PaymentStatus } from "@/lib/types";

export type CheckoutMethod = "stripe" | "payme";

export type PaymeCheckoutPlan =
  | { action: "unavailable" }
  | { action: "settled" }
  | { action: "cancelled" }
  | { action: "redirect"; markAwaiting: boolean };

const CONTROL_OR_SPACE = /[\u0000-\u0020]/;

/**
 * Read the server-only payment page link.
 * Returns null when the value is missing, blank, or not a plain https URL.
 * Callers must not log the raw value.
 */
export function readPaymePaymentUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value || CONTROL_OR_SPACE.test(value)) return null;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username !== "" || parsed.password !== "") return null;
  return parsed.toString();
}

export function parseCheckoutMethod(value: unknown): CheckoutMethod | null {
  switch (value) {
    case undefined:
    case "stripe":
      return "stripe";
    case "payme":
      return "payme";
    default:
      return null;
  }
}

export function paymeCheckoutPath(orderId: string): string {
  return `/api/checkout/payme?orderId=${encodeURIComponent(orderId)}`;
}

export function planPaymeCheckout(input: {
  configured: boolean;
  paymentStatus: PaymentStatus;
}): PaymeCheckoutPlan {
  switch (input.paymentStatus) {
    case "paid":
    case "demo":
      return { action: "settled" };
    case "cancelled":
      return { action: "cancelled" };
    case "awaiting_payme":
      return input.configured ? { action: "redirect", markAwaiting: false } : { action: "unavailable" };
    case "unpaid":
      return input.configured ? { action: "redirect", markAwaiting: true } : { action: "unavailable" };
    default: {
      const exhaustive: never = input.paymentStatus;
      return exhaustive;
    }
  }
}

/**
 * Where the browser should go after checkout starts.
 * Prefer the payment page itself. The website path is only a fallback when
 * that page was not returned. Never log the PayMe URL.
 */
export function checkoutDestination(payload: {
  openUrl?: string | null;
  url?: string | null;
}): string | null {
  const direct = customerOpenableCheckoutUrl(payload.openUrl) ?? customerOpenableCheckoutUrl(payload.url);
  if (direct) return direct;
  const relative = typeof payload.url === "string" ? payload.url.trim() : "";
  if (relative.startsWith("/") && !relative.startsWith("//")) return relative;
  return null;
}

export function customerOpenableCheckoutUrl(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}
