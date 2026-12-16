import {
  fulfillmentNeedsAddress,
  fulfillmentNeedsCustomerTime,
  parseFulfillmentChoice,
  type FulfillmentMethod,
} from "@/lib/fulfill-choice";
import { defaultFulfillAtOneWeek, parseFulfillAt, toHongKongDateTimeLocal } from "@/lib/fulfill-time";
import type { Order, PaymentStatus, PrintStatus } from "@/lib/types";

export function canCustomerEditUnpaidOrder(
  order: Pick<Order, "paymentStatus" | "status">,
): boolean {
  return order.paymentStatus === "unpaid" && order.status === "pending";
}

export function customerEditBlockedReason(
  order: Pick<Order, "paymentStatus" | "status">,
): string | null {
  if (order.paymentStatus === "cancelled") return "這張訂單已取消。";
  if (order.paymentStatus !== "unpaid") return "已進入付款流程或已付款的訂單不能取消或修改交收。";
  if (order.status !== "pending") return "已開始印製的訂單不能取消或修改交收。";
  return null;
}

export type FulfillmentEditResult =
  | {
      ok: true;
      method: FulfillmentMethod;
      address: string | null;
      fulfillAt: string;
    }
  | { ok: false; error: string };

/**
 * Validate a customer fulfillment edit for an unpaid pending order.
 * Time minimum is 5 working days after the original order createdAt.
 * Mail keep: preserve existing fulfillAt; mail switch-in: one week after createdAt.
 */
export function resolveFulfillmentEdit(input: {
  order: Pick<Order, "createdAt" | "fulfillAt" | "fulfillmentMethod" | "fulfillAddress">;
  method: unknown;
  address?: unknown;
  fulfillAt?: unknown;
  now?: Date;
}): FulfillmentEditResult {
  const orderedAt = new Date(input.order.createdAt);
  const now = input.now ?? new Date();
  const choice = parseFulfillmentChoice({ method: input.method, address: input.address });
  if (!choice.ok) return choice;

  if (choice.method === "mail") {
    const stayingOnMail = input.order.fulfillmentMethod === "mail";
    const fulfillAt =
      stayingOnMail && input.order.fulfillAt
        ? input.order.fulfillAt
        : defaultFulfillAtOneWeek(orderedAt).toISOString();
    return { ok: true, method: choice.method, address: choice.address, fulfillAt };
  }

  const fulfillAt = parseFulfillAt(input.fulfillAt, { now, orderedAt });
  if (!fulfillAt.ok) return fulfillAt;
  return {
    ok: true,
    method: choice.method,
    address: choice.address,
    fulfillAt: fulfillAt.iso,
  };
}

/** Default datetime-local value when opening the edit form. */
export function defaultEditFulfillAtLocal(order: Pick<Order, "createdAt" | "fulfillAt">): string {
  if (order.fulfillAt) {
    return toHongKongDateTimeLocal(order.fulfillAt) ?? "";
  }
  return toHongKongDateTimeLocal(defaultFulfillAtOneWeek(new Date(order.createdAt)).toISOString()) ?? "";
}

export function isEditablePaymentStatus(status: PaymentStatus): status is "unpaid" {
  return status === "unpaid";
}

export function isEditablePrintStatus(status: PrintStatus): status is "pending" {
  return status === "pending";
}

export { fulfillmentNeedsAddress, fulfillmentNeedsCustomerTime };
