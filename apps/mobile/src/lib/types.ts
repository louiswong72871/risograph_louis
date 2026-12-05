export type PrintStatus = "pending" | "printing" | "completed";
export type PaymentStatus = "unpaid" | "paid" | "demo" | "awaiting_payme";
export type PaperSize = "A3" | "A4" | "A5" | "A6" | "B4" | "B5" | "custom";
export type OrderablePaperSize = "A3" | "A4" | "A5" | "A6" | "custom";
export type CheckoutMethod = "stripe" | "payme";
export type FulfillmentMethod = "pickup" | "meetup";

export const PICKUP_EXAMPLE_ADDRESS = "例子地址：Nathenroad 9";

export type PublicConfig = {
  studioName: string;
  demoMode: boolean;
  integrations: {
    supabase: boolean;
    stripe: boolean;
    r2: boolean;
    n8n: boolean;
    payme?: boolean;
  };
};

export type SiteContent = {
  studio_name: string;
  studio_tagline: string;
  home_intro: string;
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
  fulfillmentMethod?: FulfillmentMethod | null;
  fulfillAddress?: string | null;
  fulfillAt?: string | null;
};

export type CheckoutResponse = {
  url: string | null;
  openUrl?: string | null;
  demo: boolean;
  error?: string;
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

export function paymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case "unpaid":
      return "未付款";
    case "paid":
      return "已付款";
    case "demo":
      return "示範入帳";
    case "awaiting_payme":
      return "PayMe 待確認";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function paperSizeLabel(order: Pick<Order, "paperSize" | "widthMm" | "heightMm">): string {
  switch (order.paperSize) {
    case "A3":
      return "A3（297 × 420 mm）";
    case "A4":
      return "A4（210 × 297 mm）";
    case "A5":
      return "A5（148 × 210 mm）";
    case "A6":
      return "A6（105 × 148 mm）";
    case "B4":
      return "B4（250 × 353 mm）";
    case "B5":
      return "B5（176 × 250 mm）";
    case "custom":
      if (order.widthMm != null && order.heightMm != null) {
        return `自訂（${order.widthMm} × ${order.heightMm} mm）`;
      }
      return "自訂";
    default: {
      const exhaustive: never = order.paperSize;
      return exhaustive;
    }
  }
}

export function fulfillmentMethodLabel(method: FulfillmentMethod): string {
  switch (method) {
    case "pickup":
      return "到店自取";
    case "meetup":
      return "面交";
    default: {
      const exhaustive: never = method;
      return exhaustive;
    }
  }
}

export function formatHongKongDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Hong_Kong",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = part.value;
  }
  if (!values.year || !values.month || !values.day || !values.hour || !values.minute) return null;
  return `${values.year}年${values.month}月${values.day}日 ${values.hour}:${values.minute}`;
}

export function formatHkd(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  const fraction = (absolute % 100).toString().padStart(2, "0");
  return `${sign}HK$${Math.floor(absolute / 100)}.${fraction}`;
}

export type OrderFileAccess = {
  demo: boolean;
  fileName: string | null;
  hasStoredFile: boolean;
  contentType: string | null;
  downloadUrl: string | null;
  contentPath: string | null;
  expiresIn: number;
  message?: string;
};

export function orderFileName(fileName: string | null | undefined): string {
  const name = fileName?.trim();
  return name ? name : "未命名稿件";
}

export function hasArtworkName(fileName: string | null | undefined): boolean {
  return Boolean(fileName?.trim());
}

export function isImageArtwork(contentType: string | null | undefined): boolean {
  return contentType === "image/png" || contentType === "image/jpeg";
}

export function isPdfArtwork(contentType: string | null | undefined): boolean {
  return contentType === "application/pdf";
}

export function paymentNote(status: PaymentStatus): string {
  switch (status) {
    case "demo":
      return "這是示範入帳，沒有連到 Stripe 或 PayMe。";
    case "unpaid":
      return "尚未入帳。回到這個畫面不代表已經付款。你可以繼續在瀏覽器完成付款。";
    case "awaiting_payme":
      return "這張訂單是 PayMe 待確認。應付金額已記在訂單上。個人收款連結不會自動入帳，工作室核對後才會標成已付款。";
    case "paid":
      return "已付款。";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}
