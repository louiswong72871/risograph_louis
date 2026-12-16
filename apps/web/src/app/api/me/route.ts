import type { NextRequest } from "next/server";

import { getActor, requireActor } from "@/lib/auth";
import { integrationStatus } from "@/lib/env";
import { json } from "@/lib/http";
import { updateOwnProfile } from "@/lib/orders-service";

export async function GET(request: NextRequest) {
  const actor = await getActor(request);
  return json({ user: actor, demoMode: integrationStatus().demoMode }, 200, request);
}

export async function PATCH(request: NextRequest) {
  const auth = await requireActor(request);
  if ("response" in auth) return auth.response;
  const body: unknown = await request.json().catch(() => null);
  try {
    const result = await updateOwnProfile(auth.actor, body);
    if (!result.ok) return json({ error: result.error }, result.status, request);
    const user = {
      ...auth.actor,
      displayName: result.data.profile.displayName,
      phone: result.data.profile.phone ?? null,
      address: result.data.profile.address ?? null,
      role: result.data.profile.role,
    };
    return json({ user, profile: result.data.profile }, 200, request);
  } catch (error) {
    console.error("update profile failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "無法更新資料。" }, 500, request);
  }
}
