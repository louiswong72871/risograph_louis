import { STUDIO_NAME } from "@/lib/brand";
import { integrationStatus } from "@/lib/env";
import { json } from "@/lib/http";

export async function GET(request: Request) {
  const status = integrationStatus();
  return json(
    {
      studioName: STUDIO_NAME,
      demoMode: status.demoMode,
      integrations: {
        supabase: status.supabase,
        stripe: status.stripe,
        r2: status.r2,
        n8n: status.n8n,
        payme: status.payme,
      },
    },
    200,
    request,
  );
}
