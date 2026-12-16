export type Action = "login" | "register" | "resend";

export function validate(action: Action, email: string, password: string, confirm: string) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.trim().length > 320) return "請輸入有效電郵。";
  if (action === "resend") return;
  if (!password) return "請輸入密碼。";
  if (action === "register") return validateNewPassword(password, confirm);
}

export function validateNewPassword(password: string, confirm: string) {
    if (password.length < 8 || password.length > 72) return "密碼須為 8 至 72 個字元。";
    if (password !== confirm) return "兩次輸入的密碼不同。";
}

export function authMessage(code?: string, status?: number) {
  if (status === 429) return "操作太頻繁，請稍後再試。";
  switch (code) {
    case "invalid_credentials": return "電郵或密碼不正確。";
    case "email_not_confirmed": return "請先到信箱確認電郵，或重寄驗證信。";
    case "same_password": return "新密碼須與原有密碼不同。";
    case "weak_password": return "請使用更長且不易猜測的密碼。";
    case "signup_disabled": return "目前暫停註冊。";
    default: return "未能完成驗證，請檢查網絡後重試。";
  }
}

export function recoveryOwner(data: { user: { id: string } }) {
  return "redirectType" in data && data.redirectType === "recovery" ? data.user.id : null;
}

// Both the browser and Expo Router may receive the same single-use callback.
export function singleExchange<T>(run: (code: string, flowId?: string) => Promise<T>) {
  let last: { code: string; task: Promise<T> } | undefined;
  return (code: string, flowId?: string) => {
    if (!last || last.code !== code) last = { code, task: run(code, flowId) };
    return last.task;
  };
}
