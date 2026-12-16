import { NextResponse, type NextRequest } from "next/server";

import { DEMO_COOKIE, demoActor } from "@/lib/auth";
import { corsHeadersFor } from "@/lib/cors";
import { integrationStatus } from "@/lib/env";

export async function POST(request: NextRequest) {
  const headers = corsHeadersFor(request.headers.get("origin"));
  if (!integrationStatus().demoMode) {
    return NextResponse.json(
      { error: "Supabase 已設定，請用正式登入。示範身分已關閉。" },
      { status: 403, headers },
    );
  }
  const body: unknown = await request.json().catch(() => null);
  const role =
    body && typeof body === "object" && "role" in body ? (body as { role?: unknown }).role : null;
  if (role !== "customer" && role !== "admin") {
    return NextResponse.json({ error: "請選擇顧客或店務管理員。" }, { status: 400, headers });
  }
  const response = NextResponse.json({ user: demoActor(role) }, { status: 200, headers });
  response.cookies.set(DEMO_COOKIE, role, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}

export async function DELETE(request: NextRequest) {
  const headers = corsHeadersFor(request.headers.get("origin"));
  const response = NextResponse.json({ ok: true }, { status: 200, headers });
  response.cookies.set(DEMO_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
