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
        <span aria-hidden className="absolute inset-0 translate-x-1.5 translate-y-2 bg-primary" />
      ) : null}
      <span className={`relative z-10 block ${contentClassName ?? ""}`}>{children}</span>
    </span>
  );
}
