"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CHECK_EMAIL, requestRegistration } from "@/lib/register-account";
import { sameOriginPath } from "@/lib/same-origin-path";

type Mode = "login" | "register" | "forgot" | "reset";
const TITLES: Record<Mode, string> = { login: "會員登入", register: "註冊會員", forgot: "忘記密碼", reset: "設定新密碼" };

function authMessage(code?: string) {
  switch (code) {
    case "invalid_credentials": return "email 或密碼不正確，請重新輸入。";
    case "email_not_confirmed": return "請先到信箱完成 email 驗證，再回來登入。";
    case "signup_disabled": return "目前尚未開放註冊，請稍後再試。";
    case "email_provider_disabled": return "email 登入尚未啟用，請聯絡工作室。";
    case "weak_password": return "密碼強度不足，請使用更長且不易猜測的密碼。";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit": return "嘗試次數過多，請稍後再試。";
    default: return "這次操作未完成，請稍後再試。";
  }
}

export function MemberAuthForm({ returnTo = "/member", inline = false, reset = false, initialError = false, beforeExternalAuth }: {
  returnTo?: string; inline?: boolean; reset?: boolean; initialError?: boolean;
  beforeExternalAuth?: () => Promise<void>;
}) {
  const { config, loading, refresh } = useStudio();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(reset ? "reset" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(initialError ? "驗證連結無效或已過期，請重新登入或申請重設密碼。" : "");
  const [message, setMessage] = useState("");
  const prefix = inline ? "checkout-member" : "member";

  function changeMode(next: Mode) {
    if (pending) {
      setError("正在處理，請稍候。");
      return;
    }
    setMode(next); setPassword(""); setConfirmation(""); setError(""); setMessage("");
  }

  async function googleLogin() {
    if (loading || !config) {
      setError("正在確認登入狀態，請再按一次。");
      return;
    }
    if (pending) {
      setError("正在處理，請稍候。");
      return;
    }
    setError(""); setMessage("");
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key || config?.demoMode) {
      setError("會員服務尚未設定，目前無法使用 Google 登入。"); return;
    }
    setPending(true);
    try {
      if (beforeExternalAuth) {
        try { await beforeExternalAuth(); }
        catch { setError("無法在此瀏覽器暫存稿件，因此未離開頁面。請改用下方 email 登入，或先登入再選稿件。"); return; }
      }
      const client = createBrowserClient(url, key);
      const callback = new URL("/auth/callback", window.location.origin);
      callback.searchParams.set("next", sameOriginPath(returnTo, window.location.origin));
      const result = await client.auth.signInWithOAuth({
        provider: "google", options: { redirectTo: callback.toString() },
      });
      if (result.error) { setError("無法開始 Google 登入，請稍後重試或使用 email 登入。"); }
    } catch {
      setError("目前無法連線，請稍後重試。");
    } finally { setPending(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !config) {
      setError("正在確認登入狀態，請再按一次。");
      return;
    }
    if (pending) {
      setError("正在處理，請稍候。");
      return;
    }
    setError(""); setMessage("");
    if (mode === "reset" && (password.length < 8 || password.length > 72)) { setError("密碼須為 8 至 72 個字元。"); return; }
    if ((mode === "register" || mode === "reset") && password !== confirmation) {
      setError("兩次輸入的密碼不一致。"); return;
    }
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key || config?.demoMode) {
      setError("會員服務尚未設定，目前無法註冊或使用 email 登入。"); return;
    }
    setPending(true);
    try {
      const client = createBrowserClient(url, key);
      const destination = sameOriginPath(returnTo, window.location.origin);
      const callback = new URL("/auth/callback", window.location.origin);
      callback.searchParams.set("next", mode === "forgot" ? `/reset-password?next=${encodeURIComponent(destination)}` : destination);
      if (beforeExternalAuth && mode !== "reset") {
        try { await beforeExternalAuth(); }
        catch {
          setError(mode === "login" ? "無法暫存印單，因此未登入。請稍後再試。" : "無法暫存印單，請保持此頁並稍後再試。");
          return;
        }
      }
      if (mode === "forgot") {
        const result = await client.auth.resetPasswordForEmail(email.trim(), { redirectTo: callback.toString() });
        if (result.error) { setError(authMessage(result.error.code)); return; }
        setMessage("若此 email 可重設密碼，你將收到重設連結。請在這個瀏覽器開啟郵件連結。");
        return;
      }
      if (mode === "reset") {
        const identity = await client.auth.getUser();
        if (!identity.data.user) { setError("重設連結無效或已過期，請重新申請。"); return; }
        const result = await client.auth.updateUser({ password });
        if (result.error) { setError(authMessage(result.error.code)); return; }
        setPassword(""); setConfirmation("");
        const logout = await client.auth.signOut({ scope: "local" });
        if (logout.error) { setError("已更新密碼，請先登出再登入。"); return; }
        await refresh();
        setMode("login"); setMessage("密碼已更新，請使用新密碼登入。");
        return;
      }
      if (mode === "register") {
        const failure = await requestRegistration(email.trim(), password, destination);
        if (failure) { setError(failure); return; }
        setPassword(""); setConfirmation(""); setMode("login"); setMessage(CHECK_EMAIL);
        return;
      }
      const result = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) { setError(authMessage(result.error.code)); return; }
      setPassword(""); setConfirmation("");
      if (!result.data.session) {
        setError("未能完成登入，請再試一次。");
        return;
      }
      await refresh();
      if (!inline) { router.push(destination); router.refresh(); }
    } catch {
      setError("目前無法連線，請保留填寫內容並稍後重試。");
    } finally { setPending(false); }
  }

  return (
    <section aria-labelledby={`${prefix}-title`} className="grid gap-5">
      <div className="grid gap-2">
        <h2 id={`${prefix}-title`} className="text-2xl font-black">{TITLES[mode]}</h2>
        {mode === "forgot" ? <p className="text-sm leading-7">輸入註冊 email，我們會寄送重設密碼連結。</p> : null}
        {mode === "reset" ? <p className="text-sm leading-7">請設定新的會員密碼。</p> : null}
      </div>
      {mode === "login" || mode === "register" ? <div className="grid gap-3">
        <Button type="button" aria-busy={pending} variant="outline" className="h-auto min-h-11 border-current py-3 text-inherit hover:bg-foreground/10" onClick={() => void googleLogin()}>使用 Google 登入</Button>
        <hr className="border-foreground" />
      </div> : null}
      <form onSubmit={(event) => void submit(event)} className="grid gap-4" aria-busy={pending}>
        <fieldset className="grid min-w-0 gap-4">
          <legend className="sr-only">{TITLES[mode]}</legend>
          {mode !== "reset" ? <label className="grid gap-2 text-sm font-bold" htmlFor={`${prefix}-email`}>帳號（email）<Input id={`${prefix}-email`} type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label> : null}
          {mode !== "forgot" ? <label className="grid gap-2 text-sm font-bold" htmlFor={`${prefix}-password`}>{mode === "reset" ? "新密碼" : "密碼"}<Input id={`${prefix}-password`} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "login" ? undefined : 8} value={password} onChange={(event) => setPassword(event.target.value)} aria-describedby={mode !== "login" ? `${prefix}-password-hint` : undefined} /></label> : null}
          {mode === "register" || mode === "reset" ? <><p id={`${prefix}-password-hint`} className="text-sm leading-6">至少 8 個字元，避免使用容易猜到的密碼。</p><label className="grid gap-2 text-sm font-bold" htmlFor={`${prefix}-confirm`}>再次輸入密碼<Input id={`${prefix}-confirm`} type="password" autoComplete="new-password" required minLength={8} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label></> : null}
          <Button type="submit" className="h-auto min-h-11 whitespace-normal py-3 text-foreground">{pending ? "處理中…" : mode === "login" ? "登入" : mode === "register" ? "註冊會員" : mode === "forgot" ? "寄送重設連結" : "更新密碼"}</Button>
        </fieldset>
        {error ? <p role="alert" className="text-sm font-bold leading-7">{error}</p> : null}
        {message ? <p role="status" className="text-sm leading-7">{message}</p> : null}
      </form>
      {config?.demoMode ? <p className="text-sm leading-7">目前為示範模式，會員登入與註冊尚未接通。</p> : null}
      <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
        {mode === "login" ? <><button type="button" className="py-2 underline underline-offset-4" onClick={() => changeMode("forgot")}>忘記密碼</button><button type="button" className="py-2 underline underline-offset-4" onClick={() => changeMode("register")}>註冊會員</button></> : <button type="button" className="py-2 underline underline-offset-4" onClick={() => changeMode("login")}>返回登入</button>}
      </div>
    </section>
  );
}
