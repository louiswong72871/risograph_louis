import { getStripe } from "@/lib/stripe-server";

export const dynamic = "force-dynamic";

export async function GET() {
  if (process.env.VERCEL_ENV !== "preview") {
    return new Response(null, { status: 404 });
  }
  const key = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  const mode = /^[sr]k_test_/.test(key) ? "sandbox" : /^[sr]k_live_/.test(key) ? "live" : "unknown";
  let matchesRisographSandbox = false;
  let accountReadable = false;
  if (mode === "sandbox") {
    try {
      const account = await getStripe().accounts.retrieveCurrent({}, { timeout: 5_000, maxNetworkRetries: 0 });
      accountReadable = true;
      matchesRisographSandbox = account.id === "acct_1Ugf69GUOor4gpgS";
    } catch {
      // Restricted keys can disable account lookup.
    }
  }
  return Response.json({ mode, accountReadable, matchesRisographSandbox }, {
    headers: { "cache-control": "no-store" },
  });
}
