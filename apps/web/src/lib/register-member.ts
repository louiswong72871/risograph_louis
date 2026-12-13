import { createClient } from "@supabase/supabase-js";

import { integrationStatus } from "@/lib/env";
import { sendRegistrationNotice } from "@/lib/shop-notices";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type RegisterMemberResult =
  | { ok: true }
  | { ok: false; error: string; status: number };

export async function registerConfirmedMember(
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
  if (!status.supabaseUrl || !status.serviceRoleKey) {
    return { ok: false, error: "會員服務尚未設定，目前無法註冊。", status: 503 };
  }
  const admin = createClient(status.supabaseUrl, status.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const created = await admin.auth.admin.createUser({
    email: trimmed,
    password,
    email_confirm: true,
  });
  if (!created.error) {
    await sendRegistrationNotice({
      email: trimmed,
      userId: created.data.user?.id ?? trimmed,
    });
    return { ok: true };
  }
  const code = created.error.code ?? "";
  const message = created.error.message.toLowerCase();
  if (
    code === "email_exists" ||
    code === "user_already_exists" ||
    message.includes("already")
  ) {
    return { ok: false, error: "此 email 已註冊，請直接登入。", status: 409 };
  }
  if (code === "weak_password" || message.includes("password")) {
    return { ok: false, error: "密碼強度不足，請使用更長且不易猜測的密碼。", status: 400 };
  }
  return { ok: false, error: "目前無法建立帳號，請稍後再試。", status: 400 };
}
