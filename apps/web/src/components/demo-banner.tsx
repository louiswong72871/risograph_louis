"use client";

import { usePathname } from "next/navigation";

import { useStudio } from "@/components/studio-provider";

const PUBLIC_INTRO_PATHS = new Set(["/", "/about", "/risograph"]);

export function DemoBanner() {
  const pathname = usePathname();
  const { config, loading } = useStudio();
  if (PUBLIC_INTRO_PATHS.has(pathname)) return null;
  if (loading || !config?.demoMode) return null;
  return (
    <div className="mb-8 border-b-2 border-foreground bg-accent text-accent-foreground">
      <div className="mx-auto max-w-6xl px-6 py-3 text-sm leading-7" role="status">
        示範模式。會員服務尚未設定，所有訂單僅供測試。
      </div>
    </div>
  );
}
