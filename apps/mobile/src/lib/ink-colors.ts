export const INK_COLORS = [
  { id: "black", name: "黑", hex: "#000000", label: "#ffffff" },
  { id: "pink", name: "螢光粉", hex: "#FF48B0", label: "#111111" },
  { id: "blue", name: "藍", hex: "#0078BF", label: "#ffffff" },
  { id: "yellow", name: "黃", hex: "#FFE800", label: "#111111" },
  { id: "green", name: "綠", hex: "#00A95C", label: "#ffffff" },
  { id: "red", name: "亮紅", hex: "#F15060", label: "#ffffff" },
  { id: "orange", name: "橙", hex: "#FF6C2F", label: "#111111" },
  { id: "purple", name: "紫", hex: "#765BA7", label: "#ffffff" },
] as const;

export type InkColorId = (typeof INK_COLORS)[number]["id"];
export type InkColor = (typeof INK_COLORS)[number];

export function inkColorsFromIds(colorIds: string[] | undefined): InkColor[] {
  return (colorIds ?? []).flatMap((id) => {
    const color = INK_COLORS.find((item) => item.id === id);
    return color ? [color] : [];
  });
}

export function inkColorNames(colorIds: string[] | undefined, inkColorCount: number): string {
  const names = inkColorsFromIds(colorIds).map((color) => color.name);
  if (names.length === 0) {
    return inkColorCount > 0 ? `${inkColorCount} 色（未記錄墨色）` : "未記錄墨色";
  }
  return `${names.length} 色（${names.join("、")}）`;
}
