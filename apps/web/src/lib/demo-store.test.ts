import { describe, expect, it } from "vitest";

import { emptyDatabase, parseDemoDatabase } from "@/lib/demo-store";

describe("parseDemoDatabase", () => {
  it("returns an empty database for invalid payloads", () => {
    expect(parseDemoDatabase(null)).toEqual(emptyDatabase());
    expect(parseDemoDatabase("nope")).toEqual(emptyDatabase());
    expect(parseDemoDatabase({})).toEqual(emptyDatabase());
  });

  it("keeps orders, stripe event ids, and valid roles", () => {
    const parsed = parseDemoDatabase({
      orders: [{ id: "ord_1" }],
      stripeEventIds: ["evt_1"],
      roles: { user_1: "admin", user_2: "customer", user_3: "other" },
    });
    expect(parsed.orders).toEqual([{ id: "ord_1" }]);
    expect(parsed.stripeEventIds).toEqual(["evt_1"]);
    expect(parsed.roles).toEqual({ user_1: "admin", user_2: "customer" });
  });
});
