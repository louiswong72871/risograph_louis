"use client";

import { useStudio } from "@/components/studio-provider";

const LABELS = [
  ["supabase", "Supabase 登入"],
  ["stripe", "Stripe 收款"],
  ["r2", "R2 檔案"],
  ["n8n", "n8n 通知"],
  ["payme", "PayMe 收款"],
] as const;

export function DemoBanner() {
  const { config, loading } = useStudio();
  if (loading || !config) return null;
  const missing = LABELS.filter(([key]) => !config.integrations[key]);
  if (missing.length === 0) return null;
  return (
    <div className="border-b-2 border-foreground bg-accent text-accent-foreground">
      <div className="mx-auto max-w-5xl px-4 py-3 text-sm">
        <p className="font-black">
          {config.demoMode ? "示範／待設定模式（Demo / Setup mode）" : "還有服務尚未設定"}
        </p>
        <p className="mt-1">
          {missing.map(([, label]) => `${label}：未設定`).join(" · ")}
          {config.demoMode
            ? "。訂單只存在這台電腦，不會真的收款或上傳檔案。"
            : "。缺少的服務會明確失敗，不會被當成已經接通。"}
        </p>
      </div>
    </div>
  );
}
