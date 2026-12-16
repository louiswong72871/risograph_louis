export const INK_COLORS = [
  { id: "black", name: "黑", classic: "Black", hex: "#000000", label: "#ffffff" },
  { id: "pink", name: "螢光粉", classic: "Fluorescent Pink", hex: "#FF48B0", label: "#111111" },
  { id: "blue", name: "藍", classic: "Blue", hex: "#0078BF", label: "#ffffff" },
  { id: "yellow", name: "黃", classic: "Yellow", hex: "#FFE800", label: "#111111" },
  { id: "green", name: "綠", classic: "Green", hex: "#00A95C", label: "#ffffff" },
  { id: "red", name: "亮紅", classic: "Bright Red", hex: "#F15060", label: "#ffffff" },
  { id: "orange", name: "橙", classic: "Orange", hex: "#FF6C2F", label: "#111111" },
  { id: "purple", name: "紫", classic: "Purple", hex: "#765BA7", label: "#ffffff" },
] as const;

export type InkColorId = (typeof INK_COLORS)[number]["id"];
export type InkColor = (typeof INK_COLORS)[number];

export const INK_COLOR_IDS: InkColorId[] = INK_COLORS.map((color) => color.id);

export function isInkColorId(value: unknown): value is InkColorId {
  return typeof value === "string" && INK_COLOR_IDS.includes(value as InkColorId);
}

export function inkColorById(id: InkColorId): InkColor {
  const color = INK_COLORS.find((item) => item.id === id);
  if (!color) {
    throw new Error(`未知墨色：${id}`);
  }
  return color;
}

export function readInkColorIds(value: unknown): InkColorId[] {
  if (!Array.isArray(value)) return [];
  const ids: InkColorId[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!isInkColorId(item) || seen.has(item)) continue;
    seen.add(item);
    ids.push(item);
    if (ids.length === 3) break;
  }
  return ids;
}

export function parseInkColorIds(
  value: unknown,
  expectedCount: number,
): { ok: true; value: InkColorId[] } | { ok: false; error: string } {
  if (!Array.isArray(value)) return { ok: false, error: "請選擇墨色。" };
  if (expectedCount < 1 || expectedCount > 3) return { ok: false, error: "請選 1 到 3 色。" };
  if (value.length !== expectedCount) return { ok: false, error: "所選墨色數量必須與色數相同。" };
  const ids: InkColorId[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!isInkColorId(item)) return { ok: false, error: "墨色不在提供的八色之內。" };
    if (seen.has(item)) return { ok: false, error: "同一墨色不能選兩次。" };
    seen.add(item);
    ids.push(item);
  }
  return { ok: true, value: ids };
}
