import type { Order, PaymentStatus, PrintStatus } from "@/lib/types";

/** Unpaid orders auto-cancel this long after created_at. Not reset by PayMe reject. */
export const UNPAID_PAYMENT_TIMEOUT_MS = 30 * 60 * 1000;

type ExpiryRepo = {
  get(id: string): Promise<Order | null>;
  markCancelledIfUnpaid(id: string): Promise<Order | null>;
  cancelExpiredUnpaid(now?: Date): Promise<number>;
};

export function shouldAutoCancelPayment(
  order: Pick<Order, "paymentStatus" | "status" | "createdAt">,
  now: Date | number = new Date(),
): boolean {
  if (order.paymentStatus !== "unpaid") return false;
  if (order.status === "printing" || order.status === "completed") return false;
  const createdMs = Date.parse(order.createdAt);
  if (!Number.isFinite(createdMs)) return false;
  const nowMs = typeof now === "number" ? now : now.getTime();
  return nowMs - createdMs >= UNPAID_PAYMENT_TIMEOUT_MS;
}

export function canStartPayment(status: PaymentStatus): boolean {
  switch (status) {
    case "unpaid":
    case "awaiting_payme":
      return true;
    case "paid":
    case "demo":
    case "cancelled":
      return false;
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export async function ensurePaymentExpiry(
  repo: Pick<ExpiryRepo, "get" | "markCancelledIfUnpaid">,
  order: Order,
  now: Date | number = new Date(),
): Promise<Order> {
  if (!shouldAutoCancelPayment(order, now)) return order;
  const cancelled = await repo.markCancelledIfUnpaid(order.id);
  if (cancelled) return cancelled;
  return (await repo.get(order.id)) ?? order;
}

export async function mapOrdersWithPaymentExpiry(
  repo: Pick<ExpiryRepo, "get" | "markCancelledIfUnpaid">,
  orders: Order[],
  now: Date | number = new Date(),
): Promise<Order[]> {
  const next: Order[] = [];
  for (const order of orders) {
    next.push(await ensurePaymentExpiry(repo, order, now));
  }
  return next;
}

export async function expireUnpaidOrders(
  repo: Pick<ExpiryRepo, "cancelExpiredUnpaid">,
  now: Date = new Date(),
): Promise<{ cancelledCount: number }> {
  const cancelledCount = await repo.cancelExpiredUnpaid(now);
  return { cancelledCount };
}

export function unpaidCancelCutoffIso(now: Date | number = new Date()): string {
  const nowMs = typeof now === "number" ? now : now.getTime();
  return new Date(nowMs - UNPAID_PAYMENT_TIMEOUT_MS).toISOString();
}

export function isCancellablePrintStatus(status: PrintStatus): boolean {
  return status === "pending";
}
