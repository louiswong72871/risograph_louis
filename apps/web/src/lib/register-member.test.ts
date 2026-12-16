import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/auth/register/route";
import { GET } from "@/app/auth/callback/route";

const { signUp, exchange, notify } = vi.hoisted(() => ({
  signUp: vi.fn(), exchange: vi.fn(), notify: vi.fn(),
}));
const origin = "http://127.0.0.1:43123";
vi.mock("@/lib/env", () => ({
  integrationStatus: () => ({ supabase: true, supabaseUrl: "https://example.invalid", supabaseAnonKey: "test", appUrl: origin }),
}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { signUp, exchangeCodeForSession: exchange } }),
}));
vi.mock("@/lib/shop-notices", () => ({ sendRegistrationNotice: notify }));

beforeEach(() => {
  vi.resetAllMocks();
  notify.mockResolvedValue({});
});

function register(next: string) {
  return POST(new NextRequest(origin + "/api/auth/register", {
    method: "POST", body: JSON.stringify({ email: "person@example.invalid", password: "test-only", next }),
  }));
}

it.each(["/member", "/orders/new"])("requests confirmation before returning to %s", async next => {
  signUp.mockResolvedValue({ data: { session: null }, error: null });
  expect((await register(next)).status).toBe(200);
  const callback = new URL(signUp.mock.calls[0][0].options.emailRedirectTo);
  expect(callback.origin + callback.pathname).toBe(origin + "/auth/callback");
  expect(callback.searchParams.get("next")).toBe(next);
  expect(notify).not.toHaveBeenCalled();
  exchange.mockResolvedValue({ data: { user: { id: "member", email: "person@example.invalid", email_confirmed_at: "confirmed" } } });
  callback.searchParams.set("code", "test");
  expect((await GET(new NextRequest(callback))).headers.get("location")).toBe(origin + next);
  expect(notify).toHaveBeenCalledTimes(1);
});

it("handles an existing account without claiming a new session", async () => {
  signUp.mockResolvedValue({ error: { code: "user_already_exists", message: "already registered" } });
  expect(await (await register("/member")).json()).toEqual({ ok: true });
  expect(notify).not.toHaveBeenCalled();
});

it("flags automatic confirmation", async () => {
  signUp.mockResolvedValue({ data: { session: {} }, error: null });
  expect((await register("/member")).status).toBe(503);
});

it("returns Google sign-ins to the order without a registration notice", async () => {
  exchange.mockResolvedValue({ data: { user: {} } });
  const response = await GET(new NextRequest(origin + "/auth/callback?code=test&next=/orders/new"));
  expect(response.headers.get("location")).toBe(origin + "/orders/new");
  expect(notify).not.toHaveBeenCalled();
});
