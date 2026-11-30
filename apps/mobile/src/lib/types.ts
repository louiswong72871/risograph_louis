export type PrintStatus = "pending" | "printing" | "completed";
export type PaymentStatus = "unpaid" | "paid" | "demo" | "awaiting_payme";
export type PaperSize = "A3" | "A4" | "A5" | "A6" | "B4" | "B5" | "custom";
export type OrderablePaperSize = "A3" | "A4" | "A5" | "A6" | "custom";

export type PublicConfig = {
  studioName: string;
  demoMode: boolean;
  integrations: {
    supabase: boolean;
    stripe: boolean;
    r2: boolean;
    n8n: boolean;
  };
};

export type Order = {
  id: string;
  fileName: string | null;
  paperSize: PaperSize;
  widthMm: number | null;
  heightMm: number | null;
  inkColorCount: number;
  inkColorIds?: string[];
  copyQuantity: number;
  status: PrintStatus;
  paymentStatus: PaymentStatus;
  revenueCents: number;
  r2ObjectKey: string | null;
};

export function statusLabel(status: PrintStatus): string {
  switch (status) {
    case "pending":
      return "待印";
    case "printing":
      return "印製中";
    case "completed":
      return "完成";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function paperSizeLabel(order: Pick<Order, "paperSize" | "widthMm" | "heightMm">): string {
  switch (order.paperSize) {
    case "A3":
    case "A4":
    case "A5":
    case "A6":
    case "B4":
    case "B5":
      return order.paperSize;
    case "custom":
      if (order.widthMm != null && order.heightMm != null) {
        return `自訂 ${order.widthMm}×${order.heightMm} mm`;
      }
      return "自訂";
    default: {
      const exhaustive: never = order.paperSize;
      return exhaustive;
    }
  }
}

export function formatHkd(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  const fraction = (absolute % 100).toString().padStart(2, "0");
  return `${sign}HK$${Math.floor(absolute / 100)}.${fraction}`;
}
