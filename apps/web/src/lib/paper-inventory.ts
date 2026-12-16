import { examplePaperUnitPriceCents } from "@/lib/example-unit-prices";
import { PAPER_SIZES, type PaperSize } from "@/lib/types";
import { shouldStockOut as inkShouldStockOut } from "@/lib/ink-inventory";

/** Stock-out uses the same once-only rule as ink inventory. */
export const shouldStockOut = inkShouldStockOut;

export const DEFAULT_LOW_STOCK_THRESHOLD_SHEETS = 50;
export const MAX_PAPER_SHEETS = 1_000_000;
export const MAX_PAPER_GSM = 1000;
export const MAX_COLOR_TYPE_LENGTH = 40;
export const MAX_SOURCE_NOTE_LENGTH = 200;

export type PaperStockFlag = "ok" | "low" | "out";

export type PaperStockRecord = {
  id: string;
  size: PaperSize;
  gsm: number;
  colorType: string;
  remainingSheets: number;
  lowStockThresholdSheets: number;
  active: boolean;
  /** Example unit price per sheet in HKD cents; null means auto-cost is not possible. */
  unitPriceCents: number | null;
  createdAt: string;
  updatedAt: string;
};

export type PaperOrderLink = {
  orderId: string;
  paperStockId: string;
  wasteSheets: number;
  sourceNote: string | null;
  chosenAt: string;
};

export type PaperDeductionRecord = {
  orderId: string;
  paperStockId: string;
  deductedAt: string;
  printSheets: number;
  wasteSheets: number;
  totalSheets: number;
  statusAtDeduction: "printing" | "completed";
  sourceNote: string | null;
};

export type PaperMovement = {
  id: string;
  paperStockId: string;
  kind: "in" | "out";
  quantitySheets: number;
  orderId: string | null;
  note: string | null;
  createdAt: string;
  createdBy: string | null;
};

export type PaperStockView = PaperStockRecord & {
  flag: PaperStockFlag;
  label: string;
};

export type PaperAllocationView = {
  orderId: string;
  paperStockId: string;
  wasteSheets: number;
  sourceNote: string | null;
  deducted: boolean;
  label: string;
};

export type PaperMatch =
  | { kind: "unique"; stock: PaperStockRecord }
  | {
      kind: "choice_required";
      reason: "multiple_matches" | "custom_size" | "no_match" | "no_active_stock";
      candidates: PaperStockRecord[];
    };

export type PaperDeductionResult =
  | {
      deducted: true;
      paperStockId: string;
      label: string;
      printSheets: number;
      wasteSheets: number;
      totalSheets: number;
      remainingSheets: number;
      sourceNote: string | null;
    }
  | {
      deducted: false;
      reason: "already_deducted" | "status_not_stocked_out" | "no_paper_assigned" | "stock_missing";
    };

/** Stable demo ids so tests and local previews can refer to the same seed SKUs. */
export const DEMO_PAPER_STOCK_IDS = {
  a3White80: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
  a4White80: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
  a4Kraft80: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3",
  a4White120: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4",
  a5White80: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5",
  a6White80: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa6",
  b4White80: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa7",
} as const;

export function paperStockFlag(
  record: Pick<PaperStockRecord, "remainingSheets" | "lowStockThresholdSheets">,
): PaperStockFlag {
  if (record.remainingSheets <= 0) return "out";
  if (record.remainingSheets <= record.lowStockThresholdSheets) return "low";
  return "ok";
}

export function paperStockFlagLabel(flag: PaperStockFlag): string {
  switch (flag) {
    case "out":
      return "缺紙";
    case "low":
      return "將盡";
    case "ok":
      return "充足";
    default: {
      const exhaustive: never = flag;
      return exhaustive;
    }
  }
}

export function paperStockLabel(stock: Pick<PaperStockRecord, "size" | "gsm" | "colorType">): string {
  const sizeLabel = stock.size === "custom" ? "自訂" : stock.size;
  return `${sizeLabel} ${stock.gsm} gsm ${stock.colorType}`;
}

export function toPaperStockView(record: PaperStockRecord): PaperStockView {
  return { ...record, flag: paperStockFlag(record), label: paperStockLabel(record) };
}

export function matchPaperStock(
  order: { paperSize: PaperSize },
  stocks: PaperStockRecord[],
): PaperMatch {
  const active = stocks.filter((item) => item.active);
  if (active.length === 0) {
    return { kind: "choice_required", reason: "no_active_stock", candidates: [] };
  }
  if (order.paperSize === "custom") {
    return { kind: "choice_required", reason: "custom_size", candidates: active };
  }
  const matches = active.filter((item) => item.size === order.paperSize);
  if (matches.length === 1) return { kind: "unique", stock: matches[0] };
  if (matches.length === 0) {
    return { kind: "choice_required", reason: "no_match", candidates: active };
  }
  return { kind: "choice_required", reason: "multiple_matches", candidates: matches };
}

export function paperChoiceError(reason: Extract<PaperMatch, { kind: "choice_required" }>["reason"]): string {
  switch (reason) {
    case "multiple_matches":
      return "同一尺寸有多種紙，請選擇要扣的庫存，並可記入過版／對位張數。";
    case "custom_size":
      return "自訂尺寸請選擇要扣的庫存，並可註記從哪一種大紙裁切。";
    case "no_match":
      return "沒有與此尺寸相同的紙張庫存，請選擇要扣的紙，或先到紙張庫存新增。";
    case "no_active_stock":
      return "目前沒有可用的紙張庫存，請先到紙張庫存新增或入庫。";
    default: {
      const exhaustive: never = reason;
      return exhaustive;
    }
  }
}

export function printSheetsForOrder(copyQuantity: number): number {
  return copyQuantity;
}

export function totalSheetsForJob(printSheets: number, wasteSheets: number): number {
  return printSheets + wasteSheets;
}

export function parsePositiveSheets(
  value: unknown,
  label: string,
): { ok: true; value: number } | { ok: false; error: string } {
  if (typeof value === "string" && value.trim() === "") {
    return { ok: false, error: `${label}必須是正整數張。` };
  }
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_PAPER_SHEETS) {
    return { ok: false, error: `${label}必須是 1 到 ${MAX_PAPER_SHEETS} 的整數張。` };
  }
  return { ok: true, value: amount };
}

export function parseThresholdSheets(value: unknown): { ok: true; value: number } | { ok: false; error: string } {
  if (typeof value === "string" && value.trim() === "") {
    return { ok: false, error: "低庫存門檻必須是 0 或正整數張。" };
  }
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(amount) || amount < 0 || amount > MAX_PAPER_SHEETS) {
    return { ok: false, error: `低庫存門檻必須是 0 到 ${MAX_PAPER_SHEETS} 的整數張。` };
  }
  return { ok: true, value: amount };
}

export function parseWasteSheets(value: unknown): { ok: true; value: number } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") return { ok: true, value: 0 };
  if (typeof value === "string" && value.trim() === "") return { ok: true, value: 0 };
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(amount) || amount < 0 || amount > MAX_PAPER_SHEETS) {
    return { ok: false, error: `過版／對位張數必須是 0 到 ${MAX_PAPER_SHEETS} 的整數。` };
  }
  return { ok: true, value: amount };
}

export function parseGsm(value: unknown): { ok: true; value: number } | { ok: false; error: string } {
  if (typeof value === "string" && value.trim() === "") {
    return { ok: false, error: "克重必須是正整數 gsm。" };
  }
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_PAPER_GSM) {
    return { ok: false, error: `克重必須是 1 到 ${MAX_PAPER_GSM} 的整數 gsm。` };
  }
  return { ok: true, value: amount };
}

export function parseColorType(value: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value !== "string") return { ok: false, error: "紙色／紙種必須是文字。" };
  const trimmed = value.trim();
  if (trimmed.length === 0) return { ok: false, error: "請填寫紙色／紙種。" };
  if (trimmed.length > MAX_COLOR_TYPE_LENGTH) {
    return { ok: false, error: `紙色／紙種最多 ${MAX_COLOR_TYPE_LENGTH} 字。` };
  }
  return { ok: true, value: trimmed };
}

export function parseSourceNote(value: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: "裁切來源註記必須是文字。" };
  const trimmed = value.trim();
  if (trimmed.length === 0) return { ok: true, value: null };
  if (trimmed.length > MAX_SOURCE_NOTE_LENGTH) {
    return { ok: false, error: `裁切來源註記最多 ${MAX_SOURCE_NOTE_LENGTH} 字。` };
  }
  return { ok: true, value: trimmed };
}

export function parsePaperSizeValue(value: unknown): { ok: true; value: PaperSize } | { ok: false; error: string } {
  if (typeof value === "string" && (PAPER_SIZES as readonly string[]).includes(value)) {
    return { ok: true, value: value as PaperSize };
  }
  return { ok: false, error: "紙張尺寸必須是 A3、A4、A5、A6、B4、B5 或自訂。" };
}

export function parseOptionalNote(value: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: "備註必須是文字。" };
  if (value.length > MAX_SOURCE_NOTE_LENGTH) return { ok: false, error: "備註最多 200 字。" };
  return { ok: true, value: value };
}

export function parseOptionalBoolean(value: unknown): boolean | undefined | "invalid" {
  if (value === undefined) return undefined;
  if (value === true || value === false) return value;
  return "invalid";
}

/** Varied demo quantities so low-stock and out flags are visible in the shop admin. */
export function demoSeedPaperStock(now: string): PaperStockRecord[] {
  const seed: Array<
    Pick<PaperStockRecord, "id" | "size" | "gsm" | "colorType" | "remainingSheets" | "lowStockThresholdSheets">
  > = [
    {
      id: DEMO_PAPER_STOCK_IDS.a3White80,
      size: "A3",
      gsm: 80,
      colorType: "白",
      remainingSheets: 400,
      lowStockThresholdSheets: 50,
    },
    {
      id: DEMO_PAPER_STOCK_IDS.a4White80,
      size: "A4",
      gsm: 80,
      colorType: "白",
      remainingSheets: 800,
      lowStockThresholdSheets: 100,
    },
    {
      id: DEMO_PAPER_STOCK_IDS.a4Kraft80,
      size: "A4",
      gsm: 80,
      colorType: "牛皮",
      remainingSheets: 40,
      lowStockThresholdSheets: 50,
    },
    {
      id: DEMO_PAPER_STOCK_IDS.a4White120,
      size: "A4",
      gsm: 120,
      colorType: "白",
      remainingSheets: 0,
      lowStockThresholdSheets: 50,
    },
    {
      id: DEMO_PAPER_STOCK_IDS.a5White80,
      size: "A5",
      gsm: 80,
      colorType: "白",
      remainingSheets: 250,
      lowStockThresholdSheets: 50,
    },
    {
      id: DEMO_PAPER_STOCK_IDS.a6White80,
      size: "A6",
      gsm: 80,
      colorType: "白",
      remainingSheets: 20,
      lowStockThresholdSheets: 50,
    },
    {
      id: DEMO_PAPER_STOCK_IDS.b4White80,
      size: "B4",
      gsm: 80,
      colorType: "白",
      remainingSheets: 100,
      lowStockThresholdSheets: 50,
    },
  ];
  return seed.map((item) => ({
    ...item,
    active: true,
    unitPriceCents: examplePaperUnitPriceCents(item),
    createdAt: now,
    updatedAt: now,
  }));
}

export function samePaperSku(
  left: Pick<PaperStockRecord, "size" | "gsm" | "colorType">,
  right: Pick<PaperStockRecord, "size" | "gsm" | "colorType">,
): boolean {
  return left.size === right.size && left.gsm === right.gsm && left.colorType === right.colorType;
}

