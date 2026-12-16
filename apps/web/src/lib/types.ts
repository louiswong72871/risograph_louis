import type { InkColorId } from "@/lib/ink-colors";

export const PAPER_SIZES = ["A3", "A4", "A5", "A6", "B4", "B5", "custom"] as const;
export const ORDERABLE_PAPER_SIZES = ["A3", "A4", "A5", "A6", "custom"] as const;
export const PRINT_STATUSES = ["pending", "printing", "completed"] as const;
export const PAYMENT_STATUSES = ["unpaid", "paid", "demo", "awaiting_payme", "cancelled"] as const;
export const ROLES = ["customer", "admin"] as const;
export const FULFILLMENT_METHODS = ["pickup", "meetup", "mail"] as const;

export type PaperSize = (typeof PAPER_SIZES)[number];
export type OrderablePaperSize = (typeof ORDERABLE_PAPER_SIZES)[number];
export type PrintStatus = (typeof PRINT_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type Role = (typeof ROLES)[number];
export type FulfillmentMethod = (typeof FULFILLMENT_METHODS)[number];
export type InkColorCount = 1 | 2 | 3;

export type Actor = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  source: "demo" | "supabase";
  phone?: string | null;
  address?: string | null;
};

export const COST_SOURCES = ["pending", "usage", "manual"] as const;
export type CostSource = (typeof COST_SOURCES)[number];

export type OrderInkPlate = {
  colorId: InkColorId;
  position: number;
  r2ObjectKey: string | null;
  fileName: string | null;
};

export type Order = {
  id: string;
  /** Hong Kong calendar year of createdAt; pairs with orderSeq for uniqueness. */
  orderYear: number;
  /** Sequence within orderYear; displayed as Or-001 (year not shown). */
  orderSeq: number;
  userId: string | null;
  customerEmail: string;
  contactEmail?: string | null;
  customerName: string;
  customerPhone?: string | null;
  guestAccessTokenHash?: string | null;
  fulfillmentMethod?: FulfillmentMethod | null;
  fulfillAddress?: string | null;
  fulfillAt?: string | null;
  paperSize: PaperSize;
  widthMm: number | null;
  heightMm: number | null;
  inkColorCount: InkColorCount;
  inkColorIds: InkColorId[];
  /** Per-color plate artwork. Primary/first plate also mirrored on r2ObjectKey + fileName. */
  inkPlates?: OrderInkPlate[];
  copyQuantity: number;
  r2ObjectKey: string | null;
  fileName: string | null;
  /** Private object key for the PayMe payment screenshot. */
  paymentProofObjectKey?: string | null;
  paymentProofFileName?: string | null;
  status: PrintStatus;
  paymentStatus: PaymentStatus;
  stripeSessionId: string | null;
  revenueCents: number;
  inkCostCents: number;
  paperCostCents: number;
  otherCostCents: number;
  inkCostSource?: CostSource;
  paperCostSource?: CostSource;
  createdAt: string;
  updatedAt: string;
};

export type OrderPatch = {
  contactEmail?: string;
  status?: PrintStatus;
  paymentStatus?: PaymentStatus;
  stripeSessionId?: string | null;
  revenueCents?: number;
  inkCostCents?: number;
  paperCostCents?: number;
  otherCostCents?: number;
  inkCostSource?: CostSource;
  paperCostSource?: CostSource;
  fulfillmentMethod?: FulfillmentMethod | null;
  fulfillAddress?: string | null;
  fulfillAt?: string | null;
  paymentProofObjectKey?: string | null;
  paymentProofFileName?: string | null;
};

export type OrderUpdateCondition = Partial<Pick<Order, "status" | "paymentStatus" | "paymentProofObjectKey">>;

export type Profile = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  phone?: string | null;
  address?: string | null;
};

export type CustomerRecord = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  phone?: string | null;
  address?: string | null;
  orderCount: number;
  realizedRevenueCents: number;
};

export type FinanceTotals = {
  orderCount: number;
  revenueCents: number;
  inkCostCents: number;
  paperCostCents: number;
  otherCostCents: number;
  grossProfitCents: number;
};

export const DEMO_USERS = {
  customer: {
    id: "00000000-0000-4000-8000-000000000001",
    email: "customer.demo@risograph.local",
    displayName: "示範顧客",
    role: "customer" as const,
  },
  admin: {
    id: "00000000-0000-4000-8000-000000000002",
    email: "admin.demo@risograph.local",
    displayName: "示範店務",
    role: "admin" as const,
  },
};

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

