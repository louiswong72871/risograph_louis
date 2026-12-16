"use client";

import { createBrowserClient } from "@supabase/ssr";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";

import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { mapSupabaseAuthError, messageForLoginAuthError } from "@/lib/login-auth-errors";
import {
  MEMBER_DATA_NOTICE,
  MEMBER_DATA_NOTICE_CONFIRMATION,
  canStartRegister,
} from "@/lib/login-data-notice";
import { CHECK_EMAIL, requestRegistration } from "@/lib/register-account";
import { sameOriginPath } from "@/lib/same-origin-path";

const RESET_EMAIL_MESSAGE = "若此電郵已註冊，請到信箱查看重設連結，並用同一個瀏覽器開啟。";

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
  const mode = search.get("mode");
  const isSetPassword = mode === "set-password";

  const initialError = useMemo(() => messageForLoginAuthError(search.get("error")), [search]);
  const [formMode, setFormMode] = useState<"login" | "register" | "forgot">(
    mode === "forgot" ? "forgot" : mode === "register" ? "register" : "login",
  );
  const [error, setError] = useState<string | null>(initialError);
  const [info, setInfo] = useState<string | null>(search.get("updated") === "1" ? "密碼已更新，請使用新密碼登入。" : null);
  const [pending, setPending] = useState(false);
  const [noticeAccepted, setNoticeAccepted] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const canRegister = canStartRegister(noticeAccepted);
  const isRegister = formMode === "register";
  const isForgot = formMode === "forgot";
  const title = isSetPassword ? "設定新密碼" : isRegister ? "註冊會員" : isForgot ? "重設密碼" : "會員登入";

  function changeMode(next: typeof formMode) {
    if (pending) {
      setError("正在處理，請稍候。");
      return;
    }
    setFormMode(next);
    setPassword("");
    setError(null);
    setInfo(null);
  }

  function nextPath() {
    return sameOriginPath(search.get("next"), window.location.origin);
  }

  function createClientOrError() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      setError(
        "會員服務目前未設定。",
      );
      return null;
    }
    return createBrowserClient(url, key);
  }

  async function chooseDemo() {
    if (pending) {
      setError("正在處理，請稍候。");
      return;
    }
    setPending(true);
    setError(null);
    setInfo(null);
    try {
      const response = await fetch("/api/demo-session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "customer" }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(body.error ?? "無法進入示範模式。");
        return;
      }
      await refresh();
      router.push(nextPath());
    } catch {
      setError("無法進入示範模式。");
    } finally {
      setPending(false);
    }
  }

  async function signInWithGoogle() {
    if (pending) {
      setError("正在處理，請稍候。");
      return;
    }
    setError(null);
    setInfo(null);
    setPending(true);
    try {
      const supabase = createClientOrError();
      if (!supabase) return;
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath())}`,
        },
      });
      if (oauthError) setError(mapSupabaseAuthError(oauthError.message, "login"));
    } catch {
      setError("無法開始 Google 登入。請再試一次。");
    } finally {
      setPending(false);
    }
  }

  async function signUpWithEmail() {
    if (!canStartRegister(noticeAccepted)) return;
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
      const failure = await requestRegistration(trimmed, password, destination);
      if (failure) {
        setError(failure);
        return;
      }
      setPassword("");
      setFormMode("login");
      setInfo(CHECK_EMAIL);
    } catch {
      setError("無法建立帳號。請再試一次。");
    } finally {
      setPending(false);
    }
  }

  async function signInWithEmail() {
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
    setPending(true);
    setError(null);
    setInfo(null);
    try {
      const trimmed = email.trim();
      if (!trimmed) {
        setError("請填寫你的會員電郵。");
        return;
      }
      const supabase = createClientOrError();
      if (!supabase) return;
      const resetNext = `/login?mode=set-password&next=${encodeURIComponent(nextPath())}`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(resetNext)}`,
      });
      if (resetError && resetError.code !== "user_not_found") {
        setError(mapSupabaseAuthError(resetError.message, "reset"));
        return;
      }
      setInfo(RESET_EMAIL_MESSAGE);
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
      if (newPassword.length < 8 || newPassword.length > 72) {
        setError("密碼須為 8 至 72 個字元。");
        return;
      }
      if (newPassword !== confirmPassword) {
        setError("兩次輸入的新密碼不一致。");
        return;
      }
      const supabase = createClientOrError();
      if (!supabase) return;
      const identity = await supabase.auth.getUser();
      if (!identity.data.user) { router.replace("/login?mode=forgot&error=reset"); return; }
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) {
        setError(mapSupabaseAuthError(updateError.message, "update"));
        return;
      }
      setNewPassword(""); setConfirmPassword("");
      const { error: logoutError } = await supabase.auth.signOut({ scope: "local" });
      if (logoutError) { setError("已更新密碼，請先登出再登入。"); return; }
      await refresh();
      setInfo("密碼已更新，請使用新密碼登入。");
      router.replace("/login?updated=1&next=" + encodeURIComponent(nextPath()));
    } catch {
      setError("無法更新密碼。請再試一次。");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid w-full md:min-h-[calc(100svh-var(--site-header,0px))] md:grid-cols-2">
      <div className="relative hidden overflow-hidden md:block">
        <Image
          src="/studio/prints-table.webp"
          alt="桌面上的孔版印件與小誌"
          fill
          sizes="(min-width: 768px) 50vw, 1px"
          className="object-cover"
        />
      </div>
      <section className="mx-auto grid w-full max-w-lg gap-6 self-center px-6 py-10 sm:px-10 md:py-14" aria-labelledby="login-title">
        <h1 id="login-title" className="text-3xl font-black">{title}</h1>
        {user && !isSetPassword && formMode === "login" ? (
          <Link href="/member" className="w-fit text-sm font-bold underline underline-offset-4">前往會員頁</Link>
        ) : null}
        <form className="grid gap-4" onSubmit={(event) => {
          event.preventDefault();
          if (pending) {
            setError("正在處理，請稍候。");
            return;
          }
          if (isRegister && !canRegister) {
            setError("請先勾選會員資料用途，才能建立帳號。");
            return;
          }
          if (isSetPassword) void saveNewPassword();
          else if (isForgot) void requestPasswordReset();
          else if (isRegister) void signUpWithEmail();
          else void signInWithEmail();
        }}>
          {isSetPassword ? (
            <>
              <div className="grid gap-2">
                <Label htmlFor="login-new-password">新密碼</Label>
                <Input id="login-new-password" type="password" autoComplete="new-password" required
                  value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="login-confirm-password">確認新密碼</Label>
                <Input id="login-confirm-password" type="password" autoComplete="new-password" required
                  value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
              </div>
            </>
          ) : (
            <>
              <div className="grid gap-2">
                <Label htmlFor="login-email">電郵</Label>
                <Input id="login-email" type="email" autoComplete="email" required
                  value={email} onChange={(event) => setEmail(event.target.value)} />
              </div>
              {!isForgot ? (
                <div className="grid gap-2">
                  <Label htmlFor="login-password">密碼</Label>
                  <Input id="login-password" type="password" required
                    autoComplete={isRegister ? "new-password" : "current-password"}
                    value={password} onChange={(event) => setPassword(event.target.value)} />
                </div>
              ) : null}
              {isRegister ? (
                <>
                  <details className="text-sm leading-6">
                    <summary className="cursor-pointer font-bold">會員資料用途</summary>
                    <p className="mt-2">{MEMBER_DATA_NOTICE}</p>
                  </details>
                  <div className="flex items-start gap-2">
                    <input id="login-data-notice" type="checkbox" className="mt-1 size-4 accent-foreground"
                      checked={noticeAccepted} onChange={(event) => setNoticeAccepted(event.target.checked)} />
                    <Label htmlFor="login-data-notice" className="leading-6">
                      {MEMBER_DATA_NOTICE_CONFIRMATION}
                    </Label>
                  </div>
                </>
              ) : null}
            </>
          )}
          <Button type="submit" aria-busy={pending}>
            {isSetPassword ? "儲存新密碼" : isRegister ? "建立帳號" : isForgot ? "寄出重設連結" : "登入"}
          </Button>
        </form>

        {!isSetPassword && formMode === "login" ? (
          <div className="grid gap-3">
            <Button type="button" variant="outline" aria-busy={pending}
              onClick={() => void signInWithGoogle()}>
              <GoogleMark className="size-4 shrink-0" />
              使用 Google 登入
            </Button>
            <div className="flex flex-wrap justify-between gap-3 text-sm font-bold">
              <button type="button" className="min-h-11 underline underline-offset-4"
                onClick={() => changeMode("forgot")}>忘記密碼</button>
              <button type="button" className="min-h-11 underline underline-offset-4"
                onClick={() => changeMode("register")}>註冊會員</button>
            </div>
          </div>
        ) : null}
        {!isSetPassword && formMode !== "login" ? (
          <button type="button" className="min-h-11 justify-self-start text-sm font-bold underline underline-offset-4"
            onClick={() => changeMode("login")}>返回登入</button>
        ) : null}
        {config?.demoMode && !isSetPassword && formMode === "login" ? (
          <div className="grid gap-2 border-t border-foreground/20 pt-4">
            <p className="text-sm leading-6">本機示範可使用測試顧客身分。</p>
            <Button type="button" variant="outline" aria-busy={pending}
              onClick={() => void chooseDemo()}>以示範顧客進入</Button>
          </div>
        ) : null}
        {info ? <p role="status" className="text-sm leading-6">{info}</p> : null}
        {error ? <p role="alert" className="text-sm font-bold text-destructive">{error}</p> : null}
      </section>
    </main>
  );
}
