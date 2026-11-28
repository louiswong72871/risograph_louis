import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { integrationStatus } from "@/lib/env";

export async function GET(request: NextRequest) {
  const status = integrationStatus();
  const nextPath = request.nextUrl.searchParams.get("next") ?? "/orders";
  const redirectUrl = new URL(nextPath, status.appUrl);
  const response = NextResponse.redirect(redirectUrl);
  const code = request.nextUrl.searchParams.get("code");
  if (!code || !status.supabaseUrl || !status.supabaseAnonKey) {
    return response;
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
  await supabase.auth.exchangeCodeForSession(code);
  return response;
}
