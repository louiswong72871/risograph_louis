import { describe, expect, it } from "vitest";

import { sameOriginPath } from "@/lib/same-origin-path";

const appUrl = "http://127.0.0.1:43123";

describe("same origin next path", () => {
  it("keeps a local order path and rejects off-site targets", () => {
    expect(sameOriginPath("/\\evil.com", appUrl)).toBe("/member");
    expect(sameOriginPath("/\\\\evil.com", appUrl)).toBe("/member");
    expect(sameOriginPath("//evil.com", appUrl)).toBe("/member");
    expect(sameOriginPath("https://evil.com", appUrl)).toBe("/member");
    expect(sameOriginPath("/orders/abc", appUrl)).toBe("/orders/abc");
  });
});
