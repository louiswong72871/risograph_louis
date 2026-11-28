import type { NextRequest } from "next/server";

import { getActor } from "@/lib/auth";
import { integrationStatus } from "@/lib/env";
import { json } from "@/lib/http";

export async function GET(request: NextRequest) {
  const actor = await getActor(request);
  return json({ user: actor, demoMode: integrationStatus().demoMode }, 200, request);
}
