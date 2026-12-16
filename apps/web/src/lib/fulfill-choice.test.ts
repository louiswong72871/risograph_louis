import { describe, expect, it } from "vitest";

import {
  fulfillmentNeedsAddress,
  fulfillmentNeedsCustomerTime,
  parseFulfillmentChoice,
  PICKUP_EXAMPLE_ADDRESS,
} from "@/lib/fulfill-choice";

describe("fulfillment choice", () => {
  it("requires a method, stores no address for pickup, and requires an address for meetup and mail", () => {
    expect(parseFulfillmentChoice({ method: undefined })).toEqual({ ok: false, error: "請選擇交收方式。" });
    expect(parseFulfillmentChoice({ method: "pickup", address: "should be ignored" })).toEqual({
      ok: true,
      method: "pickup",
      address: null,
    });
    expect(parseFulfillmentChoice({ method: "meetup", address: "  " }).ok).toBe(false);
    expect(parseFulfillmentChoice({ method: "meetup", address: " 某街 1 號 " })).toEqual({
      ok: true,
      method: "meetup",
      address: "某街 1 號",
    });
    expect(parseFulfillmentChoice({ method: "mail", address: "" })).toEqual({
      ok: false,
      error: "請填寫郵寄地址。",
    });
    expect(parseFulfillmentChoice({ method: "mail", address: " 九龍某道 1 號 " })).toEqual({
      ok: true,
      method: "mail",
      address: "九龍某道 1 號",
    });
    expect(PICKUP_EXAMPLE_ADDRESS).toBe("例子地址：Nathenroad 9");
    expect(fulfillmentNeedsAddress("pickup")).toBe(false);
    expect(fulfillmentNeedsAddress("meetup")).toBe(true);
    expect(fulfillmentNeedsAddress("mail")).toBe(true);
    expect(fulfillmentNeedsCustomerTime("mail")).toBe(false);
    expect(fulfillmentNeedsCustomerTime("pickup")).toBe(true);
  });
});
