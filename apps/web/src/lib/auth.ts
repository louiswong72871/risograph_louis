import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

import { rememberAuthCookies } from "@/lib/auth-cookies";
import { adminEmails, integrationStatus } from "@/lib/env";
import { json } from "@/lib/http";
import { getOrderRepository } from "@/lib/orders-repo";
import { GUEST_ORDER_COOKIE, GUEST_ORDER_HEADER, readGuestOrderToken } from "@/lib/guest-order";
import { DEMO_USERS, type Actor, type Role } from "@/lib/types";

export const DEMO_COOKIE = "riso_demo_role";
export const DEMO_ROLE_HEADER = "x-demo-role";

export function demoActor(role: Role): Actor {
  const user = role === "admin" ? DEMO_USERS.admin : DEMO_USERS.customer;
  return { ...user, source: "demo" };
}

export function readDemoRole(request: NextRequest): Role | null {
  const header = request.headers.get(DEMO_ROLE_HEADER)?.trim().toLowerCase();
  const cookie = request.cookies.get(DEMO_COOKIE)?.value;
  const value = header || cookie;
  if (value === "customer" || value === "admin") return value;
  return null;
}

export async function getActor(request: NextRequest): Promise<Actor | null> {
  const status = integrationStatus();
  if (status.demoMode) {
    const role = readDemoRole(request);
    if (!role) return null;
    const actor = demoActor(role);
    const profile = await getOrderRepository().getProfile(actor.id);
    if (!profile) return actor;
    return {
      ...actor,
      displayName: profile.displayName,
      phone: profile.phone ?? null,
      address: profile.address ?? null,
    };
  }
  return actorFromSupabase(request);
}

export function guestTokenFromRequest(request: NextRequest, orderId?: string): string | null {
  const raw = request.cookies.get(GUEST_ORDER_COOKIE)?.value ?? null;
  let cookie = raw;
  if (raw) {
    try {
      cookie = decodeURIComponent(raw);
    } catch {
      cookie = raw;
    }
  }
  return readGuestOrderToken({
    header: request.headers.get(GUEST_ORDER_HEADER),
    cookie,
    query: request.nextUrl.searchParams.get("access"),
    orderId,
  });
}

export async function requireActor(
  request: NextRequest,
): Promise<{ actor: Actor } | { response: Response }> {
  const actor = await getActor(request);
  if (!actor) {
    return { response: json({ error: "請先登入。" }, 401, request) };
  }
  return { actor };
}

export async function requireAdmin(
  request: NextRequest,
): Promise<{ actor: Actor } | { response: Response }> {
  const result = await requireActor(request);
  if ("response" in result) return result;
  if (result.actor.role !== "admin") {
    return { response: json({ error: "需要店務管理員身分。" }, 403, request) };
  }
  return result;
}

async function actorFromSupabase(request: NextRequest): Promise<Actor | null> {
  const status = integrationStatus();
  if (!status.supabaseUrl || !status.supabaseAnonKey || !status.serviceRoleKey) return null;

  const bearer = request.headers.get("authorization");
  const token = bearer?.toLowerCase().startsWith("bearer ") ? bearer.slice(7).trim() : "";

  const user = token
    ? await userFromBearer(status.supabaseUrl, status.supabaseAnonKey, token)
    : await userFromCookies(request, status.supabaseUrl, status.supabaseAnonKey);
  if (!user) return null;

  const admin = createClient(status.supabaseUrl, status.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // on_auth_user_created_rs only runs for new auth.users rows. Existing accounts
  // need a row in rs_profiles on first sign-in. Conflict does nothing so a later
  // login cannot overwrite role. Role never comes from user_metadata.
  const ensured = await admin.from("rs_profiles").upsert(
    {
      id: user.id,
      email: user.email,
      display_name: user.displayName,
      role: "customer",
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (ensured.error) {
    console.error("rs_profiles upsert failed", ensured.error.message);
    return null;
  }

  const { data: profile, error } = await admin
    .from("rs_profiles")
    .select("id, email, display_name, role, phone, address")
    .eq("id", user.id)
    .maybeSingle();
  if (error || !profile) {
    console.error("rs_profiles lookup failed", error?.message ?? "missing row");
    return null;
  }

  const promote = adminEmails().has(user.email.toLowerCase());
  if (promote && profile.role !== "admin") {
    const updated = await admin.from("rs_profiles").update({ role: "admin" }).eq("id", user.id);
    if (updated.error) {
      console.error("admin promotion failed", updated.error.message);
    } else {
      profile.role = "admin";
    }
  }

  return toActor(profile);
}

async function userFromBearer(
  url: string,
  anonKey: string,
  token: string,
): Promise<{ id: string; email: string; displayName: string } | null> {
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return null;
  return identityFromUser(data.user.id, data.user.email, data.user.user_metadata);
}

async function userFromCookies(
  request: NextRequest,
  url: string,
  anonKey: string,
): Promise<{ id: string; email: string; displayName: string } | null> {
  let cookieStore: Awaited<ReturnType<typeof cookies>> | null = null;
  try {
    cookieStore = await cookies();
  } catch {
    cookieStore = null;
  }
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        // An expired access token is refreshed here. The new cookies must be on
        // this response, or the next upload sees no session and rejects the key.
        if (!cookieStore) return;
        try {
          for (const cookie of cookiesToSet) {
            cookieStore.set(cookie.name, cookie.value, cookie.options);
          }
        } catch (error) {
          console.error("auth cookie refresh failed", error instanceof Error ? error.message : "unknown");
        }
      },
    },
  });
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  return identityFromUser(data.user.id, data.user.email, data.user.user_metadata);
}

function identityFromUser(
  id: string,
  email: string | undefined,
  metadata: unknown,
): { id: string; email: string; displayName: string } {
  const record = metadata && typeof metadata === "object" ? (metadata as Record<string, unknown>) : {};
  const fullName = typeof record.full_name === "string" ? record.full_name : "";
  const name = typeof record.name === "string" ? record.name : "";
  const safeEmail = email ?? "";
  return {
    id,
    email: safeEmail,
    displayName: fullName || name || safeEmail.split("@")[0] || "顧客",
  };
}

function toActor(profile: {
  id: string;
  email: string | null;
  display_name: string | null;
  role: string;
  phone?: string | null;
  address?: string | null;
}): Actor {
  return {
    id: profile.id,
    email: profile.email ?? "",
    displayName: profile.display_name ?? "顧客",
    role: profile.role === "admin" ? "admin" : "customer",
    source: "supabase",
    phone: profile.phone ?? null,
    address: profile.address ?? null,
  };
}
