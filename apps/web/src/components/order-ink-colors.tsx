import { INK_COLORS, type InkColorId } from "@/lib/ink-colors";

export function OrderInkColors({
  colorIds,
  emptyLabel = "未記錄墨色",
}: {
  colorIds: InkColorId[] | undefined;
  emptyLabel?: string;
}) {
  const colors = (colorIds ?? []).flatMap((id) => {
    const color = INK_COLORS.find((item) => item.id === id);
    return color ? [color] : [];
  });
  if (colors.length === 0) {
    return <span className="text-muted-foreground">{emptyLabel}</span>;
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1 align-middle">
      {colors.map((color) => (
        <span
          key={color.id}
          className="inline-flex items-center border-2 border-foreground px-1.5 py-0.5 text-xs font-bold"
          style={{ backgroundColor: color.hex, color: color.label }}
        >
          {color.name}
        </span>
      ))}
    </span>
  );
}
