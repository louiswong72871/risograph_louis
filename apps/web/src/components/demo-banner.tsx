"use client";

import { usePathname } from "next/navigation";

import { useStudio } from "@/components/studio-provider";

const LABELS = [
  ["supabase", "登入"],
  ["stripe", "收款"],
  ["r2", "檔案"],
  ["n8n", "通知"],
  ["payme", "PayMe"],
] as const;

const PUBLIC_INTRO_PATHS = new Set(["/", "/about", "/risograph"]);

export function DemoBanner() {
  const pathname = usePathname();
  const { config, loading } = useStudio();
  if (PUBLIC_INTRO_PATHS.has(pathname)) return null;
  if (loading || !config) return null;
  const missing = LABELS.filter(([key]) => !config.integrations[key]);
  if (missing.length === 0 && !config.demoMode) return null;
  return (
    <div className="mb-8 border-b-2 border-foreground bg-accent text-accent-foreground">
      <div className="mx-auto flex max-w-6xl flex-wrap gap-3 px-6 py-3">
        {config.demoMode ? <span className="rounded-md border-2 border-foreground bg-card px-2 py-1 text-xs font-black">示範</span> : null}
        {missing.map(([key, label]) => (
          <span key={key} className="rounded-md border-2 border-foreground bg-card px-2 py-1 text-xs font-black">
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
