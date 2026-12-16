import { describe, expect, it } from "vitest";

import { objectKeyBelongsToUser, buildObjectKey } from "@/lib/upload-validation";
import {
  decodeGuestOrderCookie,
  encodeGuestOrderCookie,
  guestTokenMatchesHash,
  hashGuestAccessToken,
  isGuestObjectKey,
  isGuestOwnerId,
  newGuestOwnerId,
  ownerIdFromObjectKey,
  parseGuestContact,
  tokensMatch,
} from "@/lib/guest-order";

describe("guest contact", () => {
  it("accepts a complete contact and rejects incomplete or invalid values", () => {
    expect(
      parseGuestContact({ name: " 林同學 ", email: "Lin@Example.com", phone: "+852 9123 4567" }),
    ).toEqual({
      ok: true,
      value: { name: "林同學", email: "lin@example.com", phone: "+852 9123 4567" },
    });
    expect(parseGuestContact({ name: "", email: "a@b.com", phone: "91234567" }).ok).toBe(false);
    expect(parseGuestContact({ name: "林", email: "not-an-email", phone: "91234567" }).ok).toBe(false);
    expect(parseGuestContact({ name: "林", email: "a@b.com", phone: "123" }).ok).toBe(false);
  });
});

describe("guest artwork keys", () => {
  it("uses a guest- owner id and does not match a member uuid", () => {
    const ownerId = newGuestOwnerId();
    expect(isGuestOwnerId(ownerId)).toBe(true);
    const key = buildObjectKey(ownerId, "art.pdf", "abc123");
    expect(isGuestObjectKey(key)).toBe(true);
    expect(objectKeyBelongsToUser(key, ownerId)).toBe(true);
    expect(objectKeyBelongsToUser(key, "00000000-0000-4000-8000-000000000001")).toBe(false);
    expect(isGuestObjectKey(`orders/00000000-0000-4000-8000-000000000001/abc123-art.pdf`)).toBe(false);
    expect(ownerIdFromObjectKey(key)).toBe(ownerId);
  });
});

describe("guest access tokens", () => {
  it("hashes and compares tokens without confusing another order cookie", async () => {
    const token = "a".repeat(43);
    const hash = await hashGuestAccessToken(token);
    expect(await guestTokenMatchesHash(token, hash)).toBe(true);
    expect(await guestTokenMatchesHash("b".repeat(43), hash)).toBe(false);
    expect(tokensMatch(hash, hash)).toBe(true);
    const cookie = encodeGuestOrderCookie("11111111-1111-4111-8111-111111111111", token);
    expect(decodeGuestOrderCookie(cookie, "11111111-1111-4111-8111-111111111111")).toBe(token);
    expect(decodeGuestOrderCookie(cookie, "22222222-2222-4222-8222-222222222222")).toBeNull();
  });
});
