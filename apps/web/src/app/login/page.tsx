"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function LoginPage() {
  const { config, loading, refresh, user } = useStudio();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function chooseDemo(role: "customer" | "admin") {
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/demo-session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(body.error ?? "無法進入示範模式。");
        return;
      }
      await refresh();
      router.push(role === "admin" ? "/admin" : "/orders");
    } catch {
      setError("無法進入示範模式。");
    } finally {
      setPending(false);
    }
  }

  async function signInWithGoogle() {
    setError(null);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      setError("這個前端打包時沒有 Supabase 公開設定。請把 NEXT_PUBLIC_SUPABASE_URL 與 ANON KEY 寫進 .env.local 後重新啟動。");
      return;
    }
    const supabase = createBrowserClient(url, key);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (oauthError) setError(oauthError.message);
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle>登入</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          {loading ? <p>正在確認設定…</p> : null}
          {user ? <p>你目前是 {user.displayName}（{user.role === "admin" ? "店務" : "顧客"}）。</p> : null}
          {config?.demoMode ? (
            <>
              <p className="text-sm leading-6">
                Supabase 還沒設定，所以這是示範／待設定模式。選一個身分即可操作，這不是正式登入。
              </p>
              <Button disabled={pending} onClick={() => void chooseDemo("customer")}>
                以顧客身分繼續
              </Button>
              <Button disabled={pending} variant="secondary" onClick={() => void chooseDemo("admin")}>
                以店務管理員身分繼續
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm leading-6">使用 Supabase OAuth。請先在 Supabase 啟用 Google 提供者，並把重新導向網址設為這個網站的 /auth/callback。</p>
              <Button onClick={() => void signInWithGoogle()}>使用 Google 登入</Button>
            </>
          )}
          {error ? <p className="text-sm font-bold text-destructive">{error}</p> : null}
        </CardContent>
      </Card>
    </main>
  );
}
