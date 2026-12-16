import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";

import { integrationStatus } from "@/lib/env";
import { rememberAuthCookies } from "@/lib/auth-cookies";
import { sameOriginPath } from "@/lib/same-origin-path";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type RegisterMemberResult =
  | { ok: true }
  | { ok: false; error: string; status: number };

export async function registerMember(
  request: NextRequest,
  next: string | null,
  email: string,
  password: string,
): Promise<RegisterMemberResult> {
  const trimmed = email.trim().toLowerCase();
  if (!EMAIL.test(trimmed) || trimmed.length > 320) {
    return { ok: false, error: "請填寫有效的 email。", status: 400 };
  }
  if (password.length < 8 || password.length > 72) {
    return { ok: false, error: "密碼至少 8 個字元。", status: 400 };
  }
  const status = integrationStatus();
  if (!status.supabaseUrl || !status.supabaseAnonKey || !status.supabase) {
    return { ok: false, error: "會員服務尚未設定，目前無法註冊。", status: 503 };
  }
  const callback = new URL("/auth/callback", status.appUrl);
  callback.searchParams.set("type", "signup");
  callback.searchParams.set("next", sameOriginPath(next, status.appUrl));
  const client = createServerClient(status.supabaseUrl, status.supabaseAnonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookies) => { rememberAuthCookies(request, cookies); },
    },
  });
  const created = await client.auth.signUp({
    email: trimmed, password, options: { emailRedirectTo: callback.toString() },
  });
  if (!created.error) {
    if (created.data.session) {
      return { ok: false, error: "會員服務尚未啟用電郵確認，請聯絡工作室。", status: 503 };
    }
    return { ok: true };
  }
  if (created.error.status === 429) {
    return { ok: false, error: "操作太頻繁，請稍後再試。", status: 429 };
  }
  const code = created.error.code ?? "";
  const message = created.error.message.toLowerCase();
  if (
    code === "email_exists" ||
    code === "user_already_exists" ||
    message.includes("already")
  ) {
    return { ok: true };
  }
  if (code === "weak_password" || message.includes("password")) {
    return { ok: false, error: "密碼強度不足，請使用更長且不易猜測的密碼。", status: 400 };
  }
  return { ok: false, error: "目前無法建立帳號，請稍後再試。", status: 400 };
}
