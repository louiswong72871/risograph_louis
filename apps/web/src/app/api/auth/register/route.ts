import { type NextRequest } from "next/server";

import { json } from "@/lib/http";
import { registerMember } from "@/lib/register-member";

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
  const next = body && typeof body === "object" && "next" in body && typeof body.next === "string" ? body.next : null;
  const result = await registerMember(request, next, email, password);
  if (!result.ok) return json({ error: result.error }, result.status);
  return json({ ok: true }, 200, request);
}
