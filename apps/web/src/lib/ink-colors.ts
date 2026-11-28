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
