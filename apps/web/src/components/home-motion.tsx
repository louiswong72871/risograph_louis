"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export function HomeMotion({
  children,
  className,
  threshold = 0.06,
}: {
  children: ReactNode;
  className?: string;
  threshold?: number;
}) {
  const container = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = container.current;
    if (!root || !("IntersectionObserver" in window)) return;

    const targets = Array.from(root.querySelectorAll<HTMLElement>("[data-riso-motion]"));
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const seen = new Set<HTMLElement>();
    let observer: IntersectionObserver | undefined;

    function setup() {
      observer?.disconnect();
      if (preference.matches) {
        targets.forEach((target) => target.removeAttribute("data-motion-state"));
        return;
      }

      observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const target = entry.target as HTMLElement;
          seen.add(target);
          target.dataset.motionState = "entered";
          observer?.unobserve(target);
        }
      }, { threshold });

      for (const target of targets) {
        // Content that has already appeared stays visible, including on a restored scroll position.
        if (seen.has(target) || target.getBoundingClientRect().top < window.innerHeight) {
          seen.add(target);
          target.dataset.motionState = "shown";
          continue;
        }
        target.dataset.motionState = "waiting";
        observer.observe(target);
      }
    }

    setup();
    preference.addEventListener("change", setup);
    return () => {
      preference.removeEventListener("change", setup);
      observer?.disconnect();
      targets.forEach((target) => target.removeAttribute("data-motion-state"));
    };
  }, [threshold]);

  return <main ref={container} className={cn("riso-home", className)}>{children}</main>;
}
