import type { OrderablePaperSize } from "./types";

export const quantities = [10, 50, 100] as const;
export const dimensions = {
  A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148],
} as const;

export type PrintQuote = {
  setupFeeCents: number;
  paperChargeCents: number;
  inkChargeCents: number;
  revenueCents: number;
};

export function validQuote(q?: PrintQuote): q is PrintQuote {
  return !!q && [q.setupFeeCents, q.paperChargeCents, q.inkChargeCents, q.revenueCents]
    .every(n => Number.isSafeInteger(n) && n >= 0)
    && q.setupFeeCents + q.paperChargeCents + q.inkChargeCents === q.revenueCents;
}

export function printSpecs(size: OrderablePaperSize, width: string, height: string, inks: number) {
  if (inks < 1 || inks > 3) return { error: "請選擇 1 至 3 種墨色。" } as const;
  if (size !== "custom") return { input: { paperSize: size, inkColorCount: inks } } as const;
  if (![width, height].every(side => /^[1-9]\d*$/.test(side.trim()))) {
    return { error: "請輸入寬和高，單位為整數毫米。" } as const;
  }
  const widthMm = Number(width), heightMm = Number(height);
  const short = Math.min(widthMm, heightMm);
  if (short < 50 || short > 297 || Math.max(widthMm, heightMm) > 420) {
    return { error: "每邊至少 50 mm，短邊最多 297 mm，長邊最多 420 mm。" } as const;
  }
  for (const size of Object.keys(dimensions) as (keyof typeof dimensions)[]) {
    const [w, h] = dimensions[size];
    if (w === widthMm && h === heightMm) return { input: { paperSize: size, inkColorCount: inks } } as const;
  }
  return { input: { paperSize: size, widthMm, heightMm, inkColorCount: inks } } as const;
}
