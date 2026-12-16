"use client";

import { createBrowserClient } from "@supabase/ssr";

export async function refreshBrowserSession(): Promise<"ready" | "signed-out" | "unconfigured"> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return "unconfigured";
  const supabase = createBrowserClient(url, key);
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return "signed-out";
  return "ready";
}
