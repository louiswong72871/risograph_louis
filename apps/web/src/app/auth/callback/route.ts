import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { integrationStatus } from "@/lib/env";
import { sameOriginPath } from "@/lib/same-origin-path";

export async function GET(request: NextRequest) {
  const status = integrationStatus();
  const nextPath = sameOriginPath(request.nextUrl.searchParams.get("next"), status.appUrl);
  function failedLogin() {
    const login = new URL("/login", status.appUrl);
    login.searchParams.set("error", "auth");
    login.searchParams.set("next", nextPath);
    return NextResponse.redirect(login);
  }
  const oauthError = request.nextUrl.searchParams.get("error");
  if (oauthError) {
    return failedLogin();
  }
  const redirectUrl = new URL(nextPath, status.appUrl);
  const response = NextResponse.redirect(redirectUrl);
  const code = request.nextUrl.searchParams.get("code");
  if (!code || !status.supabaseUrl || !status.supabaseAnonKey) {
    return failedLogin();
  }

  const supabase = createServerClient(status.supabaseUrl, status.supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookies) {
        for (const cookie of cookies) {
          response.cookies.set(cookie.name, cookie.value, cookie.options);
        }
      },
    },
  });
  const exchanged = await supabase.auth.exchangeCodeForSession(code);
  if (exchanged.error) {
    return failedLogin();
  }
  return response;
}
