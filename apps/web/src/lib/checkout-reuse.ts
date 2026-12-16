export type CheckoutSessionState = "open" | "complete" | "expired" | "unknown";

export type CheckoutReuseDecision =
  | { action: "reuse"; url: string }
  | { action: "create" }
  | { action: "pending" }
  | { action: "wait" };

export function checkoutSessionState(status: string | null): CheckoutSessionState {
  switch (status) {
    case "open":
    case "complete":
    case "expired":
      return status;
    default:
      return "unknown";
  }
}

export function decideCheckoutReuse(session: { status: string | null; url: string | null } | null): CheckoutReuseDecision {
  if (!session) return { action: "create" };
  const status = checkoutSessionState(session.status);
  switch (status) {
    case "open":
      return session.url ? { action: "reuse", url: session.url } : { action: "wait" };
    case "expired":
      return { action: "create" };
    case "complete":
      return { action: "pending" };
    case "unknown":
      return { action: "wait" };
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}
