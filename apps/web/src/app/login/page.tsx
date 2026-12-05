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

function GoogleMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
      />
    </svg>
  );
}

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
              <GoogleMark className="size-4 shrink-0" />
              使用 Google 建立或登入
            </Button>
          )}
          {error ? <p className="text-sm font-bold text-destructive">{error}</p> : null}
        </CardContent>
      </Card>
    </main>
  );
}
