import { describe, expect, it } from "vitest";

import {
  formatHongKongDateTime,
  hongKongDateTimeLocalMin,
  parseFulfillAt,
  toHongKongDateTimeLocal,
} from "@/lib/fulfill-time";

const now = new Date("2026-12-05T09:09:00.000Z"); // 17:09 in Hong Kong

describe("parseFulfillAt", () => {
  it("treats timezone-less datetime-local values as Asia/Hong_Kong, not the runtime zone", () => {
    expect(parseFulfillAt("2026-12-10T15:30", { now })).toEqual({
      ok: true,
      iso: "2026-12-10T07:30:00.000Z",
    });
    expect(parseFulfillAt("2026-12-10T15:30:00", { now })).toEqual({
      ok: true,
      iso: "2026-12-10T07:30:00.000Z",
    });
  });

  it("keeps instants that already include a zone or offset", () => {
    expect(parseFulfillAt("2026-12-10T07:30:00.000Z", { now })).toEqual({
      ok: true,
      iso: "2026-12-10T07:30:00.000Z",
    });
    expect(parseFulfillAt("2026-12-10T15:30:00+08:00", { now })).toEqual({
      ok: true,
      iso: "2026-12-10T07:30:00.000Z",
    });
  });

  it("requires a valid future time for new orders", () => {
    expect(parseFulfillAt(null, { now })).toEqual({ ok: false, error: "請選擇交收時間。" });
    expect(parseFulfillAt("", { now })).toEqual({ ok: false, error: "請選擇交收時間。" });
    expect(parseFulfillAt("not-a-date", { now })).toEqual({ ok: false, error: "交收時間無效。" });
    // A timezone-less value must not be parsed as runtime-local UTC.
    expect(parseFulfillAt("2026-12-10 15:30", { now }).ok).toBe(false);
    expect(parseFulfillAt("2026-12-05T17:00", { now })).toEqual({
      ok: false,
      error: "請選擇尚未過去的交收時間。",
    });
    expect(parseFulfillAt("2026-12-05T17:09", { now }).ok).toBe(true);
    expect(parseFulfillAt("2026-12-05T17:08", { now }).ok).toBe(true);
    expect(parseFulfillAt("2026-12-05T17:07", { now }).ok).toBe(false);
  });
});

describe("Hong Kong display helpers", () => {
  it("formats instants back to Hong Kong wall time without a UTC shift", () => {
    expect(toHongKongDateTimeLocal("2026-12-10T07:30:00.000Z")).toBe("2026-12-10T15:30");
    expect(formatHongKongDateTime("2026-12-10T07:30:00.000Z")).toBe("2026年12月10日 15:30");
    expect(formatHongKongDateTime(null)).toBe(null);
    expect(hongKongDateTimeLocalMin(now)).toBe("2026-12-05T17:09");
  });
});
