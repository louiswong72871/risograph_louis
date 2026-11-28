import { Badge } from "@/components/ui/badge";
import { paymentStatusLabel, printStatusLabel } from "@/lib/labels";
import type { PaymentStatus, PrintStatus } from "@/lib/types";

export function StatusBadge({ status }: { status: PrintStatus }) {
  return <Badge variant={status}>{printStatusLabel(status)} / {status}</Badge>;
}

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  return <Badge variant="neutral">{paymentStatusLabel(status)}</Badge>;
}
