import { readPaymePaymentUrl } from "@/lib/payme";
import { isDocumentsBucketBound } from "@/lib/r2";

export type IntegrationStatus = {
  demoMode: boolean;
  supabase: boolean;
  stripe: boolean;
  r2: boolean;
  n8n: boolean;
  payme: boolean;
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  serviceRoleKey: string | null;
  appUrl: string;
};

function filled(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

export function integrationStatus(): IntegrationStatus {
  const supabaseUrl = filled("NEXT_PUBLIC_SUPABASE_URL");
  const supabaseAnonKey = filled("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  const serviceRoleKey = filled("SUPABASE_SERVICE_ROLE_KEY");
  const supabase = Boolean(supabaseUrl && supabaseAnonKey && serviceRoleKey);
  const stripe = Boolean(filled("STRIPE_SECRET_KEY") && filled("STRIPE_WEBHOOK_SECRET"));
  const r2 = isDocumentsBucketBound();
  const n8n = Boolean(filled("N8N_WEBHOOK_URL") && filled("N8N_WEBHOOK_SECRET"));
  const payme = Boolean(readPaymePaymentUrl(process.env.PAYME_PAYMENT_URL));
  return {
    demoMode: !supabase,
    supabase,
    stripe,
    r2,
    n8n,
    payme,
    supabaseUrl,
    supabaseAnonKey,
    serviceRoleKey,
    appUrl: filled("NEXT_PUBLIC_APP_URL") ?? "http://127.0.0.1:43123",
  };
}

export function adminEmails(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter((email) => email.length > 0),
  );
}
