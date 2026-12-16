import { describe, expect, it } from "vitest";

import { parseProfileContact } from "@/lib/profile-contact";

describe("member profile contact", () => {
  it("requires 稱呼, phone, and address, and rejects a role-like extra silently by ignoring it", () => {
    expect(
      parseProfileContact({
        displayName: " 林同學 ",
        phone: "91234567",
        address: "香港某處 1 號",
        role: "admin",
      } as { displayName: string; phone: string; address: string }),
    ).toEqual({
      ok: true,
      value: { displayName: "林同學", phone: "91234567", address: "香港某處 1 號" },
    });
    expect(parseProfileContact({ displayName: "林", phone: "91234567", address: "" }).ok).toBe(false);
    expect(parseProfileContact({ displayName: "林", phone: "", address: "香港" }).ok).toBe(false);
  });
});
