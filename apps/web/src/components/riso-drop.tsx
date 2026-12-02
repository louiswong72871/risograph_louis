import type { ReactNode } from "react";

export function RisoDrop({
  active,
  color,
  className,
  contentClassName,
  children,
}: {
  active: boolean;
  color?: string;
  className?: string;
  contentClassName?: string;
  children: ReactNode;
}) {
  return (
    <span className={`relative isolate block ${className ?? ""}`}>
      {active ? (
        <span
          aria-hidden
          className={`absolute inset-0 translate-x-1.5 translate-y-2 ${color ? "" : "bg-primary"}`}
          style={color ? { backgroundColor: color } : undefined}
        />
      ) : null}
      <span className={`relative z-10 block ${contentClassName ?? ""}`}>{children}</span>
    </span>
  );
}
