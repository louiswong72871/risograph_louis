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
      className={`grid aspect-square place-content-center text-center break-words ${compact ? "gap-0.5 border-2 p-1.5" : "gap-2 p-4"} ${selected ? "border-4 border-primary" : "border-2 border-foreground"}`}
      style={{ backgroundColor: hex, color: label }}
    >
      <span className={`font-black leading-tight ${compact ? "text-[11px]" : "text-xl"}`}>{classic}</span>
      <span className={`font-black leading-tight ${compact ? "text-[9px]" : "text-lg"}`}>{name}</span>
      <span className={`font-mono tracking-wide ${compact ? "text-[8px]" : "text-xs"}`}>{hex}</span>
    </span>
  );
}
