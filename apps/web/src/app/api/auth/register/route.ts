import { type NextRequest } from "next/server";

import { json } from "@/lib/http";
import { registerConfirmedMember } from "@/lib/register-member";

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const email =
    body && typeof body === "object" && "email" in body
      ? (body as { email?: unknown }).email
      : null;
  const password =
    body && typeof body === "object" && "password" in body
      ? (body as { password?: unknown }).password
      : null;
  if (typeof email !== "string" || typeof password !== "string") {
    return json({ error: "請填寫 email 和密碼。" }, 400, request);
  }
  const result = await registerConfirmedMember(email, password);
  if (!result.ok) return json({ error: result.error }, result.status, request);
  return json({ ok: true }, 200, request);
}
