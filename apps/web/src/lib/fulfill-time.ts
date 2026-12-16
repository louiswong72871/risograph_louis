export const HONG_KONG_TIME_ZONE = "Asia/Hong_Kong";

const HONG_KONG_OFFSET = "+08:00";
const DATE_TIME_LOCAL = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const HAS_ZONE = /(?:Z|[+-]\d{2}:\d{2})$/i;
const MIN_WORKING_DAYS = 5;
const DEFAULT_CALENDAR_DAYS = 7;

export type FulfillAtResult = { ok: true; iso: string } | { ok: false; error: string };

type HongKongParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

/**
 * Parse a customer-chosen handover time into an absolute ISO instant.
 * Timezone-less `datetime-local` values are interpreted as Asia/Hong_Kong,
 * never as the runtime's local zone. Instants with Z or an offset are kept as-is.
 * Pickup / meetup must be at least 5 working days (Mon–Fri) after `orderedAt`
 * (defaults to `now` for new orders), and not in the past relative to `now`.
 */
export function parseFulfillAt(
  value: unknown,
  options?: { now?: Date; orderedAt?: Date },
): FulfillAtResult {
  if (value == null || (typeof value === "string" && value.trim() === "")) {
    return { ok: false, error: "請選擇交收時間。" };
  }
  if (typeof value !== "string") {
    return { ok: false, error: "交收時間無效。" };
  }
  const instant = parseAbsoluteInstant(value.trim());
  if (!instant) return { ok: false, error: "交收時間無效。" };
  const now = options?.now ?? new Date();
  // datetime-local is minute precision; allow the current minute.
  if (instant.getTime() < now.getTime() - 60_000) {
    return { ok: false, error: "請選擇尚未過去的交收時間。" };
  }
  const earliest = earliestSelectableFulfillAt(options?.orderedAt ?? now);
  if (instant.getTime() < earliest.getTime() - 60_000) {
    return { ok: false, error: "交收時間須至少在 5 個工作天之後。" };
  }
  return { ok: true, iso: instant.toISOString() };
}

/** 1 calendar week after `now`, same Hong Kong clock time. Used as default and 郵寄 send-out. */
export function defaultFulfillAtOneWeek(now = new Date()): Date {
  return addHongKongCalendarDays(now, DEFAULT_CALENDAR_DAYS);
}

/**
 * Earliest selectable handover: 5 working days (Mon–Fri) after the order instant,
 * same Hong Kong clock time. Order day itself is not counted; weekend days are skipped.
 * Sat → count Mon…Fri (= that Friday). Thu → next Thursday.
 */
export function earliestSelectableFulfillAt(now = new Date()): Date {
  return addHongKongWorkingDays(now, MIN_WORKING_DAYS);
}

function parseAbsoluteInstant(value: string): Date | null {
  const local = DATE_TIME_LOCAL.exec(value);
  if (local) {
    const [, date, hour, minute, second] = local;
    const parsed = new Date(`${date}T${hour}:${minute}:${second ?? "00"}${HONG_KONG_OFFSET}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (!HAS_ZONE.test(value)) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function hongKongCivilParts(instant: Date): HongKongParts | null {
  if (Number.isNaN(instant.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: HONG_KONG_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = part.value;
  }
  if (!values.year || !values.month || !values.day || !values.hour || !values.minute) return null;
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second ?? "0"),
  };
}

function fromHongKongParts(parts: HongKongParts): Date {
  const y = String(parts.year).padStart(4, "0");
  const m = String(parts.month).padStart(2, "0");
  const d = String(parts.day).padStart(2, "0");
  const hh = String(parts.hour).padStart(2, "0");
  const mm = String(parts.minute).padStart(2, "0");
  const ss = String(parts.second).padStart(2, "0");
  return new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}${HONG_KONG_OFFSET}`);
}

function addHongKongCalendarDays(instant: Date, days: number): Date {
  const parts = hongKongCivilParts(instant);
  if (!parts) return new Date(NaN);
  // Noon UTC on the civil date avoids DST edge cases when rolling days via Date.UTC.
  const noon = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
  noon.setUTCDate(noon.getUTCDate() + days);
  return fromHongKongParts({
    year: noon.getUTCFullYear(),
    month: noon.getUTCMonth() + 1,
    day: noon.getUTCDate(),
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  });
}

function addHongKongWorkingDays(instant: Date, workingDays: number): Date {
  const parts = hongKongCivilParts(instant);
  if (!parts) return new Date(NaN);
  let remaining = workingDays;
  const cursor = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const weekday = cursor.getUTCDay(); // 0 Sun … 6 Sat on the civil date we seeded
    if (weekday !== 0 && weekday !== 6) remaining -= 1;
  }
  return fromHongKongParts({
    year: cursor.getUTCFullYear(),
    month: cursor.getUTCMonth() + 1,
    day: cursor.getUTCDate(),
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  });
}

function hongKongParts(instant: Date): Record<string, string> | null {
  const parts = hongKongCivilParts(instant);
  if (!parts) return null;
  return {
    year: String(parts.year).padStart(4, "0"),
    month: String(parts.month).padStart(2, "0"),
    day: String(parts.day).padStart(2, "0"),
    hour: String(parts.hour).padStart(2, "0"),
    minute: String(parts.minute).padStart(2, "0"),
  };
}

/** Format an absolute instant as a `datetime-local` value in Asia/Hong_Kong. */
export function toHongKongDateTimeLocal(iso: string): string | null {
  const instant = new Date(iso);
  const parts = hongKongParts(instant);
  if (!parts) return null;
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function toHongKongDateTimeLocalFromDate(instant: Date): string | null {
  const parts = hongKongParts(instant);
  if (!parts) return null;
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/**
 * `min` for datetime-local: 5 working days after `from` (order createdAt on edit,
 * or now on create), floored to `now` so the picker never sits in the past.
 */
export function hongKongDateTimeLocalMin(from = new Date(), now = new Date()): string {
  const earliest = earliestSelectableFulfillAt(from);
  const floor = earliest.getTime() > now.getTime() ? earliest : now;
  return toHongKongDateTimeLocalFromDate(floor) ?? "";
}

/** Default picker value: 1 calendar week after now in Asia/Hong_Kong. */
export function hongKongDateTimeLocalDefault(now = new Date()): string {
  return toHongKongDateTimeLocalFromDate(defaultFulfillAtOneWeek(now)) ?? "";
}

/** Display an absolute instant in Asia/Hong_Kong, e.g. 2026年12月10日 15:30. */
export function formatHongKongDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const instant = new Date(iso);
  const parts = hongKongParts(instant);
  if (!parts) return null;
  return `${parts.year}年${parts.month}月${parts.day}日 ${parts.hour}:${parts.minute}`;
}
