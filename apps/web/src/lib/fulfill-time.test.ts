import { describe, expect, it } from "vitest";

import {
  defaultFulfillAtOneWeek,
  earliestSelectableFulfillAt,
  formatHongKongDateTime,
  hongKongDateTimeLocalDefault,
  hongKongDateTimeLocalMin,
  parseFulfillAt,
  toHongKongDateTimeLocal,
} from "@/lib/fulfill-time";

const saturday = new Date("2026-12-05T09:09:00.000Z"); // Sat 17:09 HK
const thursday = new Date("2026-12-03T07:30:00.000Z"); // Thu 15:30 HK

describe("working-day earliest and one-week default", () => {
  it("counts 5 weekdays after a Saturday order starting Monday → that Friday", () => {
    // Sat 5 Dec → Mon 7, Tue 8, Wed 9, Thu 10, Fri 11 Dec at same HK time
    expect(earliestSelectableFulfillAt(saturday).toISOString()).toBe("2026-12-11T09:09:00.000Z");
  });

  it("counts 5 weekdays after a Thursday order → next Thursday", () => {
    // Thu 3 Dec → Fri 4, Mon 7, Tue 8, Wed 9, Thu 10 Dec
    expect(earliestSelectableFulfillAt(thursday).toISOString()).toBe("2026-12-10T07:30:00.000Z");
  });

  it("defaults to one calendar week later at the same Hong Kong clock time", () => {
    expect(defaultFulfillAtOneWeek(saturday).toISOString()).toBe("2026-12-12T09:09:00.000Z");
    expect(hongKongDateTimeLocalDefault(saturday)).toBe("2026-12-12T17:09");
    expect(hongKongDateTimeLocalMin(saturday, saturday)).toBe("2026-12-11T17:09");
  });
});

describe("parseFulfillAt", () => {
  it("treats timezone-less datetime-local values as Asia/Hong_Kong, not the runtime zone", () => {
    expect(parseFulfillAt("2026-12-18T15:30", { now: saturday })).toEqual({
      ok: true,
      iso: "2026-12-18T07:30:00.000Z",
    });
  });

  it("rejects times before the 5-working-day minimum even if still in the future", () => {
    // Wed 9 Dec is only 3 weekdays after Sat 5 Dec
    expect(parseFulfillAt("2026-12-09T17:09", { now: saturday })).toEqual({
      ok: false,
      error: "交收時間須至少在 5 個工作天之後。",
    });
    expect(parseFulfillAt("2026-12-11T17:09", { now: saturday }).ok).toBe(true);
  });

  it("still rejects past times", () => {
    expect(parseFulfillAt(null, { now: saturday })).toEqual({ ok: false, error: "請選擇交收時間。" });
    expect(parseFulfillAt("2026-12-05T17:00", { now: saturday })).toEqual({
      ok: false,
      error: "請選擇尚未過去的交收時間。",
    });
  });

  it("keeps instants that already include a zone or offset", () => {
    expect(parseFulfillAt("2026-12-18T07:30:00.000Z", { now: saturday })).toEqual({
      ok: true,
      iso: "2026-12-18T07:30:00.000Z",
    });
  });
});

describe("Hong Kong display helpers", () => {
  it("formats instants back to Hong Kong wall time without a UTC shift", () => {
    expect(toHongKongDateTimeLocal("2026-12-10T07:30:00.000Z")).toBe("2026-12-10T15:30");
    expect(formatHongKongDateTime("2026-12-10T07:30:00.000Z")).toBe("2026年12月10日 15:30");
    expect(formatHongKongDateTime(null)).toBe(null);
  });
});

describe("parseFulfillAt with original order time", () => {
  it("measures the 5-working-day minimum from orderedAt, not from now", () => {
    const orderedAt = saturday; // Sat 5 Dec
    const now = new Date("2026-12-08T01:00:00.000Z"); // Mon 9:00 HK, a few days later
    // Fri 11 Dec is earliest from Sat 5 Dec; still valid when editing on Monday
    expect(parseFulfillAt("2026-12-11T17:09", { now, orderedAt }).ok).toBe(true);
    // Wed 9 Dec is only 3 weekdays after order — still too early even though now is Monday
    expect(parseFulfillAt("2026-12-09T17:09", { now, orderedAt })).toEqual({
      ok: false,
      error: "交收時間須至少在 5 個工作天之後。",
    });
  });

  it("still rejects times that are already past relative to now", () => {
    const orderedAt = new Date("2026-11-01T01:00:00.000Z");
    const now = saturday;
    expect(parseFulfillAt("2026-12-05T17:00", { now, orderedAt })).toEqual({
      ok: false,
      error: "請選擇尚未過去的交收時間。",
    });
  });

  it("floors datetime-local min to now when the order-based earliest is already past", () => {
    const orderedAt = new Date("2026-11-01T01:00:00.000Z");
    expect(hongKongDateTimeLocalMin(orderedAt, saturday)).toBe("2026-12-05T17:09");
  });
});
