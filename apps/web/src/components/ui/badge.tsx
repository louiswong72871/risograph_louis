import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center rounded-full border-2 border-foreground px-2.5 py-0.5 text-xs font-bold", {
  variants: {
    variant: {
      pending: "bg-accent text-accent-foreground",
      printing: "bg-secondary text-secondary-foreground",
      completed: "bg-primary text-foreground",
      neutral: "bg-card text-foreground",
    },
  },
  defaultVariants: { variant: "neutral" },
});

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
