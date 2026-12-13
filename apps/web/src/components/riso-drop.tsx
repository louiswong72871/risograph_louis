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
      {active ? (
        <span aria-hidden className="pointer-events-none absolute inset-0 translate-x-1 translate-y-1 bg-primary" />
      ) : null}
      <span className={`relative z-10 block ${contentClassName ?? ""}`}>{children}</span>
    </span>
  );
}
