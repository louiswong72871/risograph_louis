export const CHECK_EMAIL = "若此電郵可註冊，請在同一瀏覽器開啟確認信內的連結。已有帳號可直接登入。";

export async function requestRegistration(
  email: string,
  password: string,
  next: string,
): Promise<string | null> {
  const response = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password, next }),
  });
  if (response.ok) return null;
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return body?.error ?? "目前無法建立帳號，請稍後再試。";
}
