import { exampleInkUnitPriceCents, examplePaperUnitPriceCents } from "@/lib/example-unit-prices";
import { inkColorById, type InkColorId } from "@/lib/ink-colors";
import { INK_USAGE_ML_PER_COLOR_PER_COPY, usageMlPerColor } from "@/lib/ink-inventory";
import { printSheetsForOrder, totalSheetsForJob } from "@/lib/paper-inventory";

export { exampleInkUnitPriceCents, examplePaperUnitPriceCents, EXAMPLE_INK_UNIT_PRICE_CENTS, EXAMPLE_PAPER_UNIT_PRICES } from "@/lib/example-unit-prices";

const MAX_UNIT_PRICE_CENTS = 100_000_000;

/** Round a non-negative amount in cents half-up to the nearest cent. */
export function roundHalfUpToCent(value: number): number {
  if (!Number.isFinite(value) || value < 0) {
    throw new Error("用量成本必須是 0 或正數。");
  }
  return Math.round(value);
}

export type InkCostLine = {
  colorId: InkColorId;
  name: string;
  usageMl: number;
  unitPriceCents: number | null;
  lineCostCents: number | null;
};

export type InkUsageCostResult =
  | { ok: true; totalCents: number; lines: InkCostLine[] }
  | { ok: false; reason: "missing_unit_price"; missingColorIds: InkColorId[]; lines: InkCostLine[] };

export type PaperUsageCostResult =
  | {
      ok: true;
      totalCents: number;
      printSheets: number;
      wasteSheets: number;
      totalSheets: number;
      unitPriceCents: number;
    }
  | { ok: false; reason: "paper_unassigned" }
  | {
      ok: false;
      reason: "missing_unit_price";
      printSheets: number;
      wasteSheets: number;
      totalSheets: number;
    };

export function inkUsageCost(input: {
  colorIds: InkColorId[];
  copyQuantity: number;
  unitPriceCentsByColor: Partial<Record<InkColorId, number | null>>;
}): InkUsageCostResult {
  const usageMl = usageMlPerColor(input.copyQuantity);
  const lines: InkCostLine[] = input.colorIds.map((colorId) => {
    const unitPriceCents = readStoredUnitPrice(input.unitPriceCentsByColor[colorId]);
    return {
      colorId,
      name: inkColorById(colorId).name,
      usageMl,
      unitPriceCents,
      lineCostCents: unitPriceCents === null ? null : roundHalfUpToCent(usageMl * unitPriceCents),
    };
  });
  const missingColorIds = lines.filter((line) => line.unitPriceCents === null).map((line) => line.colorId);
  if (missingColorIds.length > 0) {
    return { ok: false, reason: "missing_unit_price", missingColorIds, lines };
  }
  const totalCents = lines.reduce((sum, line) => sum + (line.lineCostCents ?? 0), 0);
  return { ok: true, totalCents, lines };
}

export function paperUsageCost(input: {
  copyQuantity: number;
  wasteSheets: number;
  unitPriceCents: number | null | undefined;
}): PaperUsageCostResult {
  if (input.unitPriceCents === undefined) {
    return { ok: false, reason: "paper_unassigned" };
  }
  const printSheets = printSheetsForOrder(input.copyQuantity);
  const totalSheets = totalSheetsForJob(printSheets, input.wasteSheets);
  if (input.unitPriceCents === null) {
    return { ok: false, reason: "missing_unit_price", printSheets, wasteSheets: input.wasteSheets, totalSheets };
  }
  return {
    ok: true,
    totalCents: roundHalfUpToCent(totalSheets * input.unitPriceCents),
    printSheets,
    wasteSheets: input.wasteSheets,
    totalSheets,
    unitPriceCents: input.unitPriceCents,
  };
}

export function parseUnitPriceCents(
  value: unknown,
  label: string,
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, value: null };
  if (value === null || value === "") return { ok: true, value: null };
  if (typeof value === "number") {
    if (!Number.isInteger(value) || value < 0 || value > MAX_UNIT_PRICE_CENTS) {
      return { ok: false, error: `${label}必須是 0 以上的整數分（cents），或留空表示尚未設定。` };
    }
    return { ok: true, value };
  }
  return { ok: false, error: `${label}必須是 0 以上的整數分（cents），或留空表示尚未設定。` };
}

export { INK_USAGE_ML_PER_COLOR_PER_COPY };

function readStoredUnitPrice(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}
