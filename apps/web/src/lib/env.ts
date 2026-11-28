export type IntegrationStatus = {
  demoMode: boolean;
  supabase: boolean;
  stripe: boolean;
  r2: boolean;
  n8n: boolean;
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
  const r2 = Boolean(
    filled("R2_ACCOUNT_ID") &&
      filled("R2_ACCESS_KEY_ID") &&
      filled("R2_SECRET_ACCESS_KEY") &&
      filled("R2_BUCKET"),
  );
  const n8n = Boolean(filled("N8N_WEBHOOK_URL") && filled("N8N_WEBHOOK_SECRET"));
  return {
    demoMode: !supabase,
    supabase,
    stripe,
    r2,
    n8n,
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
