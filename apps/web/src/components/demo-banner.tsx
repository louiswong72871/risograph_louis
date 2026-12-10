"use client";

import { usePathname } from "next/navigation";

import { useStudio } from "@/components/studio-provider";

<<<<<<< HEAD
=======
const LABELS = [
  ["supabase", "登入"],
  ["stripe", "收款"],
  ["r2", "檔案"],
  ["n8n", "通知"],
  ["payme", "PayMe"],
] as const;

const PUBLIC_INTRO_PATHS = new Set(["/", "/about", "/risograph"]);

>>>>>>> origin/main
export function DemoBanner() {
  const pathname = usePathname();
  const { config, loading } = useStudio();
<<<<<<< HEAD
  if (loading || !config?.demoMode) return null;
=======
  if (PUBLIC_INTRO_PATHS.has(pathname)) return null;
  if (loading || !config) return null;
  const missing = LABELS.filter(([key]) => !config.integrations[key]);
  if (missing.length === 0 && !config.demoMode) return null;
>>>>>>> origin/main
  return (
    <div className="mb-8 border-b-2 border-foreground bg-accent text-accent-foreground">
      <div className="mx-auto max-w-6xl px-6 py-3 text-sm leading-7" role="status">
        示範模式：會員服務尚未設定，不會實際收款或儲存稿件。
      </div>
    </div>
  );
}
