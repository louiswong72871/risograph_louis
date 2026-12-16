import type { FinanceTotals, PaymentStatus } from "@/lib/types";

export type CostInput = {
  revenueCents: number;
  inkCostCents: number;
  paperCostCents: number;
  otherCostCents: number;
};

export function grossProfitCents(input: CostInput): number {
  return input.revenueCents - input.inkCostCents - input.paperCostCents - input.otherCostCents;
}

export function summarizeOrders(orders: CostInput[]): FinanceTotals {
  const totals = orders.reduce<CostInput>(
    (sum, order) => ({
      revenueCents: sum.revenueCents + order.revenueCents,
      inkCostCents: sum.inkCostCents + order.inkCostCents,
      paperCostCents: sum.paperCostCents + order.paperCostCents,
      otherCostCents: sum.otherCostCents + order.otherCostCents,
    }),
    { revenueCents: 0, inkCostCents: 0, paperCostCents: 0, otherCostCents: 0 },
  );
  return {
    orderCount: orders.length,
    ...totals,
    grossProfitCents: grossProfitCents(totals),
  };
}

export const UNSETTLED_PAYMENT_STATUSES = ["unpaid", "awaiting_payme"] as const;

/** Statuses Stripe fulfillment may still mark paid, including auto-cancelled orders. */
export const PAYMENT_STATUSES_MARKABLE_PAID = ["unpaid", "awaiting_payme", "cancelled"] as const;

export function isRealizedPayment(status: PaymentStatus): boolean {
  switch (status) {
    case "paid":
    case "demo":
      return true;
    case "unpaid":
    case "awaiting_payme":
    case "cancelled":
      return false;
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function isUnsettledPayment(status: PaymentStatus): boolean {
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

export function canMarkPaidFrom(status: PaymentStatus): boolean {
  switch (status) {
    case "unpaid":
    case "awaiting_payme":
    case "cancelled":
      return true;
    case "paid":
    case "demo":
      return false;
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

const MAX_CENTS = 100_000_000;

export function parseCostCents(
  value: unknown,
  label: string,
): { ok: true; value: number } | { ok: false; error: string } {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > MAX_CENTS) {
    return { ok: false, error: `${label}必須是 0 以上的整數分（cents）。` };
  }
  return { ok: true, value };
}
