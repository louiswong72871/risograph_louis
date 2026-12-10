import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border-2 border-foreground text-sm font-bold motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out motion-safe:active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-ring",
  {
    variants: {
      variant: {
<<<<<<< HEAD
        default: "border-primary bg-primary text-primary-foreground hover:bg-[#e21f7c]",
        secondary: "border-secondary bg-transparent text-secondary hover:bg-secondary/10",
        accent: "border-accent bg-accent text-accent-foreground",
=======
        default: "border-primary bg-primary text-primary-foreground hover:bg-[#e21878]",
        secondary: "border-secondary bg-secondary text-secondary-foreground hover:bg-[#1248b8]",
        accent: "border-foreground bg-accent text-accent-foreground",
>>>>>>> origin/main
        outline: "border-foreground bg-transparent text-foreground hover:bg-muted",
        ghost: "border-transparent shadow-none hover:bg-muted",
      },
      size: {
        default: "h-10 px-4",
        sm: "h-8 px-3 text-xs",
        lg: "h-12 px-6 text-base",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
