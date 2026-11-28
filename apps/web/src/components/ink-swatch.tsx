export function InkSwatch({
  name,
  classic,
  hex,
  label,
  selected = false,
  compact = false,
}: {
  name: string;
  classic: string;
  hex: string;
  label: string;
  selected?: boolean;
  compact?: boolean;
}) {
  return (
    <span
      className={`grid aspect-square place-content-center border-2 border-foreground text-center break-words ${compact ? "gap-0.5 p-1.5" : "gap-1 p-3"} ${selected ? "shadow-[4px_4px_0_#111111]" : ""}`}
      style={{ backgroundColor: hex, color: label }}
    >
      <span className={`font-black leading-tight ${compact ? "text-[11px]" : "text-base"}`}>{classic}</span>
      <span className={`leading-tight ${compact ? "text-[9px]" : "text-[11px]"}`}>{name}</span>
      <span className={`font-mono tracking-wide ${compact ? "text-[8px]" : "text-[10px]"}`}>{hex}</span>
    </span>
  );
}
