import { Check } from "lucide-react";

import { ORDER_PROGRESS_LABELS, orderProgress } from "@/lib/order-progress";
import type { Order } from "@/lib/types";

export function OrderTimeline({ order }: { order: Pick<Order, "status" | "paymentStatus"> }) {
  const stage = orderProgress(order);
  return (
    <ol aria-label="訂單進度" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {ORDER_PROGRESS_LABELS.map((label, index) => (
        <li key={label} aria-current={index === stage && order.paymentStatus !== "cancelled" ? "step" : undefined}
          className={`flex items-center gap-2 border-t-4 pt-3 text-sm font-bold ${index <= stage ? "border-secondary" : "border-foreground/20 text-foreground/70"}`}>
          {index < stage ? <Check className="size-4" aria-hidden="true" /> : <span aria-hidden="true">{index + 1}</span>}
          {label}
        </li>
      ))}
    </ol>
  );
}
