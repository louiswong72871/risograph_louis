export function InkSwatch({
  name,
  classic,
  hex,
  label,
  selected = false,
  compact = false,
  order = null,
  borderColor,
}: {
  name: string;
  classic: string;
  hex: string;
  label: string;
  selected?: boolean;
  compact?: boolean;
  order?: number | null;
  borderColor?: string;
}) {
  if (compact) {
    return (
      <span
        className={`grid aspect-square place-content-center text-center break-words gap-0.5 border-2 p-1.5 ${
          borderColor ? "" : selected ? "border-primary" : "border-foreground"
        }`}
        style={{ backgroundColor: hex, color: label, borderColor }}
      >
        {order ? <span className="text-[10px] font-black">{order}</span> : null}
        <span className="text-[11px] font-black leading-tight">{classic}</span>
        <span className="text-[9px] font-black leading-tight">{name}</span>
      </span>
    );
  }

  return (
    <span className="relative isolate block text-left">
      {selected ? (
        <span aria-hidden className="absolute inset-0 translate-x-1.5 translate-y-2 bg-primary" />
      ) : null}
      <span className="relative z-10 grid bg-card text-foreground">
        <span className="relative aspect-square border-2 border-foreground" style={{ backgroundColor: hex }}>
          {order ? (
            <span className="absolute top-2 right-2 grid size-7 place-content-center border-2 border-foreground bg-card text-sm font-black text-foreground">
              {order}
            </span>
          ) : null}
        </span>
        <span className="border-2 border-t-0 border-foreground px-3 py-2">
          <span className="block text-lg font-black leading-tight">{classic}</span>
          <span className="block text-sm font-black leading-tight">{name}</span>
        </span>
      </span>
    </span>
  );
}
