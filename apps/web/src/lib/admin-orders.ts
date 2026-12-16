import { paymentStatusLabel } from "@/lib/labels";
import { formatOrderRef } from "@/lib/order-ref";
import type { Order, PaymentStatus } from "@/lib/types";

export const ADMIN_PAYMENT_FILTERS = ["all", "awaiting_payme", "unpaid", "paid", "demo", "cancelled"] as const;

export type AdminPaymentFilter = (typeof ADMIN_PAYMENT_FILTERS)[number];

export function parseAdminPaymentFilter(value: unknown): AdminPaymentFilter {
  switch (value) {
    case "awaiting_payme":
    case "unpaid":
    case "paid":
    case "demo":
    case "cancelled":
      return value;
    default:
      return "all";
  }
}

export function adminPaymentFilterLabel(filter: AdminPaymentFilter): string {
  return filter === "all" ? "全部" : paymentStatusLabel(filter);
}

export function matchesPaymentFilter(status: PaymentStatus, filter: AdminPaymentFilter): boolean {
  return filter === "all" || status === filter;
}

export function matchesOrderKeyword(
  order: Pick<Order, "id" | "orderSeq" | "customerName" | "customerEmail" | "contactEmail" | "customerPhone" | "fileName" | "fulfillAddress">,
  keyword: string,
): boolean {
  const needle = keyword.trim().toLowerCase();
  if (!needle) return true;
  if (order.id.toLowerCase().startsWith(needle)) return true;
  if (formatOrderRef(order.orderSeq).toLowerCase().includes(needle)) return true;
  const fields = [order.customerName, order.customerEmail, order.contactEmail ?? "", order.customerPhone ?? "", order.fileName ?? "", order.fulfillAddress ?? ""];
  return fields.some((value) => value.toLowerCase().includes(needle));
}
