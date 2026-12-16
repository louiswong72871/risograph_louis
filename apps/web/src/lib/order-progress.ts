import type { Order } from "@/lib/types";

export const ORDER_PROGRESS_LABELS = ["已建立", "已付款", "已列印", "已完成"] as const;

export function orderProgress(order: Pick<Order, "paymentStatus" | "status">) {
  if (order.paymentStatus !== "paid" && order.paymentStatus !== "demo") return 0;
  if (order.status === "completed") return 3;
  return order.status === "printing" ? 2 : 1;
}

export function nextOrderProgress(order: Pick<Order, "paymentStatus" | "status">) {
  if (order.paymentStatus !== "paid" && order.paymentStatus !== "demo") return null;
  if (order.status === "pending") return "printing";
  return order.status === "printing" ? "completed" : null;
}
