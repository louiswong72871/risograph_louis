"use client";

import { createBrowserClient } from "@supabase/ssr";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { PngFrame } from "@/components/png-frame";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { sameOriginPath } from "@/lib/same-origin-path";

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="px-4 py-12">登入</main>}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const { config, refresh, user } = useStudio();
  const router = useRouter();
  const search = useSearchParams();
  const [error, setError] = useState<string | null>(search.get("error") === "google" ? "Google 用戶端密碼不正確" : null);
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
      router.push(role === "admin" ? "/admin" : sameOriginPath(search.get("next"), window.location.origin));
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
    const nextPath = sameOriginPath(search.get("next"), window.location.origin);
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}` },
    });
    if (oauthError) setError(oauthError.message);
  }

  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <Card>
        <CardHeader>
          <CardTitle>登入</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <PngFrame alt="孔版印務社的登入" className="aspect-[4/3]" />
          {user ? (
            <Button asChild variant="outline">
              <Link href="/member">{user.displayName}</Link>
            </Button>
          ) : null}
          <p className="text-sm leading-6">
            還沒有帳號可以用 Google 建立會員。建立後請到會員頁填寫稱呼、電話和地址。也可以先到
            <Link href="/orders/new" className="mx-1 underline">
              下單
            </Link>
            ，不註冊也能下單。
          </p>
          {config?.demoMode ? (
            <>
              <Button disabled={pending} onClick={() => void chooseDemo("customer")}>
                顧客
              </Button>
              <Button disabled={pending} variant="secondary" onClick={() => void chooseDemo("admin")}>
                店務
              </Button>
            </>
          ) : (
            <Button onClick={() => void signInWithGoogle()}>使用 Google 建立或登入</Button>
          )}
          {error ? <p className="text-sm font-bold text-destructive">{error}</p> : null}
        </CardContent>
      </Card>
    </main>
  );
}
