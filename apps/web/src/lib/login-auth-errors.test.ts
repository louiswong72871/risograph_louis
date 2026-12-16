import { describe, expect, it } from "vitest";

import {
  authCallbackFailureCode,
  mapSupabaseAuthError,
  messageForLoginAuthError,
} from "@/lib/login-auth-errors";

describe("login auth errors", () => {
  it("maps callback failure codes to Traditional Chinese messages", () => {
    expect(messageForLoginAuthError("google")).toContain("Google");
    expect(messageForLoginAuthError("confirm")).toContain("確認");
    expect(messageForLoginAuthError("reset")).toContain("重設");
    expect(messageForLoginAuthError("session")).toContain("工作階段");
    expect(messageForLoginAuthError("other")).toBeNull();
    expect(messageForLoginAuthError(null)).toBeNull();
  });

  it("picks distinct callback failure codes from type, next, and oauth error", () => {
    expect(authCallbackFailureCode({ oauthError: null, type: null, nextPath: "/reset-password?next=%2Fmember" })).toBe("reset");
    expect(authCallbackFailureCode({ oauthError: null, type: "recovery", nextPath: null })).toBe("reset");
    expect(authCallbackFailureCode({ oauthError: null, type: "signup", nextPath: null })).toBe("confirm");
    expect(authCallbackFailureCode({ oauthError: null, type: "email", nextPath: null })).toBe("confirm");
    expect(
      authCallbackFailureCode({
        oauthError: null,
        type: null,
        nextPath: "/login?mode=set-password",
      }),
    ).toBe("reset");
    expect(authCallbackFailureCode({ oauthError: "access_denied", type: null, nextPath: "/member" })).toBe(
      "google",
    );
    expect(authCallbackFailureCode({ oauthError: null, type: null, nextPath: "/member" })).toBe("session");
  });

  it("maps common Supabase auth errors without echoing raw secrets", () => {
    expect(mapSupabaseAuthError("User already registered", "signup")).toContain("Google");
    expect(mapSupabaseAuthError("Invalid login credentials", "login")).toContain("電郵或密碼不正確");
    expect(mapSupabaseAuthError("Email not confirmed", "login")).toContain("確認電郵");
    expect(mapSupabaseAuthError("Password should be at least 6 characters", "signup")).toContain("密碼太短");
    expect(mapSupabaseAuthError("sk_live_secret_value_should_not_appear", "login")).not.toContain("sk_live");
  });
});
