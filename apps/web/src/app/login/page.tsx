"use client";

import { Suspense } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
<<<<<<< HEAD
import { MemberAuthForm } from "@/components/member-auth-form";
=======
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";

import { PngFrame } from "@/components/png-frame";
>>>>>>> origin/main
import { useStudio } from "@/components/studio-provider";
import { studioImage } from "@/lib/public-media";
import { Button } from "@/components/ui/button";
<<<<<<< HEAD
=======
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { mapSupabaseAuthError, messageForLoginAuthError } from "@/lib/login-auth-errors";
import {
  MEMBER_DATA_NOTICE,
  MEMBER_DATA_NOTICE_CONFIRMATION,
  canStartLogin,
} from "@/lib/login-data-notice";
import { sameOriginPath } from "@/lib/same-origin-path";
>>>>>>> origin/main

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
    <Suspense fallback={<main className="site-copy py-12">正在載入登入頁…</main>}>
      <Login />
    </Suspense>
  );
}

function Login() {
  const search = useSearchParams();
<<<<<<< HEAD
  const { user } = useStudio();
  return (
    <main className="grid min-h-[calc(100svh-var(--site-header,0px))] md:grid-cols-2">
      <section className="flex flex-col justify-center px-6 py-10 sm:px-12 md:py-16">
        <div className="mx-auto grid w-full max-w-md gap-5">
          <h1 className="misregister text-4xl font-black md:text-5xl">會員</h1>
          {user ? <div className="grid gap-4 border-y border-foreground/30 py-6"><p className="break-all">已登入 {user.displayName}</p><Button asChild className="w-fit text-foreground"><Link href="/member">前往會員頁</Link></Button></div> : <MemberAuthForm returnTo={search.get("next") ?? "/member"} initialError={Boolean(search.get("error"))} />}
          <Link href="/orders/new" className="w-fit py-2 text-sm font-bold underline underline-offset-4">前往下單</Link>
        </div>
      </section>
      <div className="relative hidden min-h-80 md:block">
        <Image src={studioImage("print-flowers.webp")} alt="綠橙紫專色花卉印件示意" fill unoptimized sizes="50vw" className="object-cover" />
      </div>
=======
  const mode = search.get("mode");
  const isSetPassword = mode === "set-password";

  const initialError = useMemo(() => messageForLoginAuthError(search.get("error")), [search]);
  const [error, setError] = useState<string | null>(initialError);
  const [info, setInfo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [noticeAccepted, setNoticeAccepted] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const canSignIn = canStartLogin(noticeAccepted);

  function nextPath() {
    return sameOriginPath(search.get("next"), window.location.origin);
  }

  function createClientOrError() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      setError(
        "這個前端打包時沒有 Supabase 公開設定。請把 NEXT_PUBLIC_SUPABASE_URL 與 ANON KEY 寫進 .env.local 後重新啟動。",
      );
      return null;
    }
    return createBrowserClient(url, key);
  }

  async function chooseDemo(role: "customer" | "admin") {
    if (!canStartLogin(noticeAccepted)) return;
    setPending(true);
    setError(null);
    setInfo(null);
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
      router.push(role === "admin" ? "/admin" : nextPath());
    } catch {
      setError("無法進入示範模式。");
    } finally {
      setPending(false);
    }
  }

  async function signInWithGoogle() {
    if (!canStartLogin(noticeAccepted)) return;
    setError(null);
    setInfo(null);
    const supabase = createClientOrError();
    if (!supabase) return;
    const destination = nextPath();
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination)}`,
      },
    });
    if (oauthError) setError(mapSupabaseAuthError(oauthError.message, "login"));
  }

  async function signUpWithEmail() {
    if (!canStartLogin(noticeAccepted)) return;
    setPending(true);
    setError(null);
    setInfo(null);
    try {
      const trimmed = email.trim();
      if (!trimmed || !password) {
        setError("請填寫電郵和密碼。");
        return;
      }
      const supabase = createClientOrError();
      if (!supabase) return;
      const destination = nextPath();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: trimmed,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination)}`,
        },
      });
      if (signUpError) {
        setError(mapSupabaseAuthError(signUpError.message, "signup"));
        return;
      }
      if (data.session) {
        await refresh();
        router.push(destination);
        return;
      }
      setInfo("帳號已建立。請到信箱點確認連結，完成後再回來登入。");
      setPassword("");
    } catch {
      setError("無法建立帳號。請再試一次。");
    } finally {
      setPending(false);
    }
  }

  async function signInWithEmail() {
    if (!canStartLogin(noticeAccepted)) return;
    setPending(true);
    setError(null);
    setInfo(null);
    try {
      const trimmed = email.trim();
      if (!trimmed || !password) {
        setError("請填寫電郵和密碼。");
        return;
      }
      const supabase = createClientOrError();
      if (!supabase) return;
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmed,
        password,
      });
      if (signInError) {
        setError(mapSupabaseAuthError(signInError.message, "login"));
        return;
      }
      await refresh();
      router.push(nextPath());
    } catch {
      setError("無法登入。請再試一次。");
    } finally {
      setPending(false);
    }
  }

  async function requestPasswordReset() {
    if (!canStartLogin(noticeAccepted)) return;
    setPending(true);
    setError(null);
    setInfo(null);
    try {
      const trimmed = email.trim();
      if (!trimmed) {
        setError("請先填寫電郵，再按忘記密碼。");
        return;
      }
      const supabase = createClientOrError();
      if (!supabase) return;
      const resetNext = "/login?mode=set-password";
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(resetNext)}`,
      });
      if (resetError) {
        setError(mapSupabaseAuthError(resetError.message, "reset"));
        return;
      }
      setInfo("若這個電郵有帳號，我們已寄出重設密碼信。請到信箱點連結後設定新密碼。");
    } catch {
      setError("無法寄出重設密碼信。請再試一次。");
    } finally {
      setPending(false);
    }
  }

  async function saveNewPassword() {
    setPending(true);
    setError(null);
    setInfo(null);
    try {
      if (!newPassword || !confirmPassword) {
        setError("請填寫新密碼，並再輸入一次確認。");
        return;
      }
      if (newPassword !== confirmPassword) {
        setError("兩次輸入的新密碼不一致。");
        return;
      }
      const supabase = createClientOrError();
      if (!supabase) return;
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) {
        setError(mapSupabaseAuthError(updateError.message, "update"));
        return;
      }
      await refresh();
      setInfo("新密碼已儲存。");
      router.push(nextPath());
    } catch {
      setError("無法更新密碼。請再試一次。");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <Card>
        <CardHeader>
          <CardTitle>{isSetPassword ? "設定新密碼" : "登入"}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <PngFrame alt="孔版印務社的登入" className="aspect-[4/3]" />
          {user && !isSetPassword ? (
            <Button asChild variant="outline">
              <Link href="/member">{user.displayName}</Link>
            </Button>
          ) : null}

          {isSetPassword ? (
            <>
              <p className="text-sm leading-6">請輸入新密碼。儲存後可繼續使用會員頁。</p>
              <div className="grid gap-2">
                <Label htmlFor="login-new-password">新密碼</Label>
                <Input
                  id="login-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="login-confirm-password">再輸入一次新密碼</Label>
                <Input
                  id="login-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </div>
              <Button disabled={pending} onClick={() => void saveNewPassword()}>
                儲存新密碼
              </Button>
            </>
          ) : (
            <>
              <p className="text-sm leading-6">
                還沒有帳號可以用電郵密碼或 Google 建立會員。建立後請到會員頁填寫稱呼、電話和地址。也可以先到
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

              <div className="grid gap-2">
                <Label htmlFor="login-email">電郵</Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="login-password">密碼</Label>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <Button disabled={pending || !canSignIn} onClick={() => void signUpWithEmail()}>
                  建立帳號
                </Button>
                <Button
                  disabled={pending || !canSignIn}
                  variant="secondary"
                  onClick={() => void signInWithEmail()}
                >
                  登入
                </Button>
              </div>
              <Button
                disabled={pending || !canSignIn}
                variant="outline"
                onClick={() => void requestPasswordReset()}
              >
                忘記密碼
              </Button>

              {config?.demoMode ? (
                <>
                  <Button disabled={pending || !canSignIn} onClick={() => void chooseDemo("customer")}>
                    顧客
                  </Button>
                  <Button
                    disabled={pending || !canSignIn}
                    variant="secondary"
                    onClick={() => void chooseDemo("admin")}
                  >
                    店務
                  </Button>
                </>
              ) : (
                <Button disabled={!canSignIn} onClick={() => void signInWithGoogle()}>
                  <GoogleMark className="size-4 shrink-0" />
                  使用 Google 建立或登入
                </Button>
              )}
            </>
          )}

          {info ? <p className="text-sm leading-6">{info}</p> : null}
          {error ? <p className="text-sm font-bold text-destructive">{error}</p> : null}
        </CardContent>
      </Card>
>>>>>>> origin/main
    </main>
  );
}
