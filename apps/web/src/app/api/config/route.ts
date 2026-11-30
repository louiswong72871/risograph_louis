import { integrationStatus } from "@/lib/env";
import { json } from "@/lib/http";
import { readPublishedSiteCopy } from "@/lib/site-content";

export async function GET(request: Request) {
  const status = integrationStatus();
  const copy = await readPublishedSiteCopy();
  return json(
    {
      studioName: copy.studio_name,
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
