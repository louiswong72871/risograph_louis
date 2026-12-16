import { expect, it, vi } from "vitest";
import { authMessage, recoveryOwner, validateNewPassword, singleExchange, validate } from "../../../mobile/src/lib/member-login";

const email = "member@example.com";
it("matches registration limits without changing existing login requirements", () => {
  expect(validate("register", email, "1234567", "1234567")).toBeTruthy();
  expect(validate("register", email, "a".repeat(73), "a".repeat(73))).toBeTruthy();
  expect(validate("register", email, "12345678", "different")).toBeTruthy();
  expect(validate("register", email, "12345678", "12345678")).toBeUndefined();
  expect(validate("login", email, "short", "")).toBeUndefined();
  expect(validate("login", email, "", "")).toBeTruthy();
});
it("requires only a valid address for resend", () => {
  expect(validate("resend", "bad", "", "")).toBeTruthy();
  expect(validate("resend", email, "", "")).toBeUndefined();
});
it("distinguishes unconfirmed email and rate limits", () => {
  expect(authMessage("email_not_confirmed")).toContain("重寄");
  expect(authMessage(undefined, 429)).toContain("稍後");
});
it("handles duplicate callbacks and a new attempt after failure", async () => {
  const run = vi.fn(async (_code: string, _flow?: string) => {});
  const finish = singleExchange(run);
  await Promise.all([finish("one", "flow"), finish("one")]);
  expect(run).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledWith("one", "flow");
  run.mockRejectedValueOnce(new Error("expired"));
  await expect(finish("two")).rejects.toThrow("expired");
  await finish("three");
  expect(run).toHaveBeenCalledTimes(3);
});

it("routes recovery separately from ordinary login", () => {
  const user = { id: "example" };
  const recovery = { user, redirectType: "recovery" };
  expect(recoveryOwner(recovery)).toBe(user.id);
  expect(recoveryOwner({ user })).toBeNull();
  const ordinary = { user, redirectType: null };
  expect(recoveryOwner(ordinary)).toBeNull();
});
it("checks reset length and confirmation", () => {
  for (const n of [0, 7, 73]) expect(validateNewPassword("x".repeat(n), "x".repeat(n))).toBeTruthy();
  for (const n of [8, 72]) expect(validateNewPassword("x".repeat(n), "x".repeat(n))).toBeUndefined();
  expect(validateNewPassword("abcdefgh", "abcdefgi")).toBeTruthy();
  expect(authMessage("same_password")).toContain("不同");
});
