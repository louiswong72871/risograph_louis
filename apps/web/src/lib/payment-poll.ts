import type { PaymentStatus } from "@/lib/types";

export const PAYMENT_POLL_INTERVAL_MS = 2_000;
export const PAYMENT_POLL_LIMIT_MS = 30_000;

export function shouldPollPayment(input: {
  checkout: string | null;
  paymentStatus: PaymentStatus;
  elapsedMs: number;
}): boolean {
  return (
    input.checkout === "success" &&
    (input.paymentStatus === "unpaid" || input.paymentStatus === "awaiting_payme") &&
    input.elapsedMs < PAYMENT_POLL_LIMIT_MS
  );
}
