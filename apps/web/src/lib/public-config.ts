import { integrationStatus } from "@/lib/env";

export type PublicConfig = {
  studioName: string;
  demoMode: boolean;
  integrations: {
    supabase: boolean;
    stripe: boolean;
    r2: boolean;
    n8n: boolean;
    payme: boolean;
  };
};

export function readPublicConfig(studioName: string): PublicConfig {
  const status = integrationStatus();
  return {
    studioName,
    demoMode: status.demoMode,
    integrations: {
      supabase: status.supabase,
      stripe: status.stripe,
      r2: status.r2,
      n8n: status.n8n,
      payme: status.payme,
    },
  };
}
