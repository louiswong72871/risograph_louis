"use client";

import { createBrowserClient } from "@supabase/ssr";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { PngFrame } from "@/components/png-frame";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  MEMBER_DATA_NOTICE,
  MEMBER_DATA_NOTICE_CONFIRMATION,
  canStartLogin,
} from "@/lib/login-data-notice";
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
  const [noticeAccepted, setNoticeAccepted] = useState(false);
  const canSignIn = canStartLogin(noticeAccepted);

  async function chooseDemo(role: "customer" | "admin") {
    if (!canStartLogin(noticeAccepted)) return;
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
    if (!canStartLogin(noticeAccepted)) return;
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
          <p className="text-sm leading-6">{MEMBER_DATA_NOTICE}</p>
          <div className="flex items-start gap-2">
            <input
              id="login-data-notice"
              type="checkbox"
              className="mt-1 size-4 accent-foreground"
              checked={noticeAccepted}
              onChange={(event) => setNoticeAccepted(event.target.checked)}
            />
            <Label htmlFor="login-data-notice" className="leading-6">
              {MEMBER_DATA_NOTICE_CONFIRMATION}
            </Label>
          </div>
          {config?.demoMode ? (
            <>
              <Button disabled={pending || !canSignIn} onClick={() => void chooseDemo("customer")}>
                顧客
              </Button>
              <Button disabled={pending || !canSignIn} variant="secondary" onClick={() => void chooseDemo("admin")}>
                店務
              </Button>
            </>
          ) : (
            <Button disabled={!canSignIn} onClick={() => void signInWithGoogle()}>
              使用 Google 建立或登入
            </Button>
          )}
          {error ? <p className="text-sm font-bold text-destructive">{error}</p> : null}
        </CardContent>
      </Card>
    </main>
  );
}
