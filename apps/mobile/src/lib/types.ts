export type PrintStatus = "pending" | "printing" | "completed";
export type PaymentStatus = "unpaid" | "paid" | "demo" | "awaiting_payme";
export type PaperSize = "A3" | "A4" | "B4" | "B5";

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
  inkColorCount: number;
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

export function formatTwd(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  const fraction = (absolute % 100).toString().padStart(2, "0");
  return `${sign}NT$${Math.floor(absolute / 100)}.${fraction}`;
}
