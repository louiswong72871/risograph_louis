export async function requestConfirmedRegistration(
  email: string,
  password: string,
): Promise<string | null> {
  const response = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (response.ok) return null;
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return body?.error ?? "目前無法建立帳號，請稍後再試。";
}
