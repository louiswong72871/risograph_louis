import type { PaperSize, PaymentStatus, PrintStatus, Role } from "@/lib/types";

export function printStatusLabel(status: PrintStatus): string {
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
    case "cancelled":
      return "已取消";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

export function paperSizeLabel(
  size: PaperSize,
  dimensions?: { widthMm?: number | null; heightMm?: number | null } | null,
): string {
  switch (size) {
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
    case "custom": {
      const width = dimensions?.widthMm;
      const height = dimensions?.heightMm;
      if (typeof width === "number" && typeof height === "number") {
        return `自訂（${width} × ${height} mm）`;
      }
      return "自訂";
    }
    default: {
      const exhaustive: never = size;
      return exhaustive;
    }
  }
}

export function parseRole(value: unknown): Role | null {
  switch (value) {
    case "customer":
    case "admin":
      return value;
    default:
      return null;
  }
}

export function parsePrintStatus(value: unknown): PrintStatus | null {
  switch (value) {
    case "pending":
    case "printing":
    case "completed":
      return value;
    default:
      return null;
  }
}

export function parsePaymeReviewStatus(value: unknown): "paid" | "unpaid" | null {
  switch (value) {
    case "paid":
    case "unpaid":
      return value;
    default:
      return null;
  }
}
