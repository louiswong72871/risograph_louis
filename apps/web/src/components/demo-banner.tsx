"use client";

import { useStudio } from "@/components/studio-provider";

export function DemoBanner() {
  const { config, loading } = useStudio();
  if (loading || !config?.demoMode) return null;
  return (
    <div className="mb-8 border-b-2 border-foreground bg-accent text-accent-foreground">
      <div className="mx-auto max-w-6xl px-6 py-3 text-sm leading-7" role="status">
        示範模式：會員服務尚未設定，不會實際收款或儲存稿件。
      </div>
    </div>
  );
}
