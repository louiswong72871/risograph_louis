import { Badge } from "@/components/ui/badge";
import { paymentStatusLabel, printStatusLabel } from "@/lib/labels";
import type { PaymentStatus, PrintStatus } from "@/lib/types";

export function StatusBadge({ status }: { status: PrintStatus }) {
  return <Badge variant={status}>{printStatusLabel(status)}</Badge>;
}

export function PaymentBadge({ status, proofFileName }: { status: PaymentStatus; proofFileName?: string | null }) {
  return <Badge variant="neutral">{status === "awaiting_payme" && proofFileName ? "已交截圖，待核對" : paymentStatusLabel(status)}</Badge>;
}
