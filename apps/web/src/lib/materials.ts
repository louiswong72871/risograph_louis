import { INK_COLORS } from "./ink-colors";
import { STANDARD_PAPER_MM } from "./order-steps";

export const materials = [
  ...Object.entries(STANDARD_PAPER_MM).map(([id, mm]) => ({
    id, kind: "paper", name: id, widthMm: mm.width, heightMm: mm.height,
  })),
  { id: "custom", kind: "paper", name: "自訂" },
  ...INK_COLORS.map(({ id, name, hex }) => ({ id, kind: "ink", name, hex })),
];

export type Photo = { src: string; alt: string };
export type Photos = Record<string, Photo>;
