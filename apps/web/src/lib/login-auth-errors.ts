export type LoginAuthErrorCode = "google" | "confirm" | "reset" | "session";

const LOGIN_ERROR_MESSAGES: Record<LoginAuthErrorCode, string> = {
  google: "無法完成 Google 登入。請再試一次。",
  confirm: "電郵確認連結無效或已過期。請重新建立帳號，或到信箱再點一次確認信。",
  reset: "重設密碼連結無效或已過期。請再按一次「忘記密碼」。",
  session: "無法建立登入工作階段。請再試一次。",
};

export function isLoginAuthErrorCode(value: string | null | undefined): value is LoginAuthErrorCode {
  return value === "google" || value === "confirm" || value === "reset" || value === "session";
}

export function messageForLoginAuthError(code: string | null | undefined): string | null {
  if (!isLoginAuthErrorCode(code)) return null;
  return LOGIN_ERROR_MESSAGES[code];
}

/** Decide which login error to show when /auth/callback cannot finish. */
export function authCallbackFailureCode(input: {
  oauthError: string | null;
  type: string | null;
  nextPath: string | null;
}): LoginAuthErrorCode {
  const type = (input.type ?? "").toLowerCase();
  if (type === "recovery") return "reset";
  if (type === "signup" || type === "email" || type === "invite") return "confirm";

  const next = input.nextPath ?? "";
  if (next.startsWith("/reset-password?") || next === "/reset-password" || next.includes("mode=set-password")) return "reset";

  if (input.oauthError) return "google";
  return "session";
}

export type AuthActionContext = "signup" | "login" | "reset" | "update";

/** Map common Supabase Auth messages into Traditional Chinese. Never echo secrets. */
export function mapSupabaseAuthError(message: string, context: AuthActionContext): string {
  const lower = message.toLowerCase();

  if (
    lower.includes("already registered") ||
    lower.includes("already been registered") ||
    lower.includes("user already exists") ||
    lower.includes("email address is already")
  ) {
    return "這個電郵已經有帳號。若你用 Google 建立過，請改用 Google 登入。";
  }

  if (lower.includes("invalid login credentials") || lower.includes("invalid credentials")) {
    return "電郵或密碼不正確。若你用 Google 建立過帳號，請改用 Google 登入。";
  }

  if (lower.includes("email not confirmed") || lower.includes("not confirmed")) {
    return "請先到信箱確認電郵，再回來登入。";
  }

  if (lower.includes("user not found")) {
    return "找不到這個電郵的帳號。請先建立帳號，或改用 Google 登入。";
  }

  if (
    lower.includes("password should be") ||
    lower.includes("password is too short") ||
    lower.includes("weak password") ||
    (lower.includes("password") && lower.includes("at least"))
  ) {
    return "密碼太短或不符合要求，請換一組再試。";
  }

  if (lower.includes("rate limit") || lower.includes("too many requests") || lower.includes("over_email_send_rate_limit")) {
    return "操作太頻繁，請稍後再試。";
  }

  if (lower.includes("same password") || lower.includes("should be different")) {
    return "新密碼不能與舊密碼相同。";
  }

  if (context === "signup") return "無法建立帳號。請再試一次，或改用 Google 登入。";
  if (context === "login") return "無法登入。請再試一次，或改用 Google 登入。";
  if (context === "reset") return "無法寄出重設密碼信。請確認電郵後再試。";
  return "無法更新密碼。請再試一次。";
}
