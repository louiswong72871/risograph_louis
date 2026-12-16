import type { ReactNode } from "react";

export function RisoDrop({
  active,
  className,
  contentClassName,
  children,
}: {
  active: boolean;
  className?: string;
  contentClassName?: string;
  children: ReactNode;
}) {
  return (
    <span className={`relative isolate block ${className ?? ""}`}>
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-0 translate-x-1 translate-y-1 ${active ? "bg-primary" : "bg-secondary/25"}`}
      />
      <span className={`relative z-10 block ${contentClassName ?? ""}`}>{children}</span>
    </span>
  );
}
