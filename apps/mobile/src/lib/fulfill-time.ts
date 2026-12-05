/** Keep parsing and display in sync with apps/web/src/lib/fulfill-time.ts. */
export const HONG_KONG_TIME_ZONE = "Asia/Hong_Kong";

const HONG_KONG_OFFSET = "+08:00";
const DATE_TIME_LOCAL = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const HAS_ZONE = /(?:Z|[+-]\d{2}:\d{2})$/i;

export type FulfillAtResult = { ok: true; iso: string } | { ok: false; error: string };

/**
 * Parse a customer-chosen handover time into an absolute ISO instant.
 * Timezone-less `datetime-local` values are interpreted as Asia/Hong_Kong,
 * never as the runtime's local zone. Instants with Z or an offset are kept as-is.
 */
export function parseFulfillAt(value: unknown, options?: { now?: Date }): FulfillAtResult {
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
  return { ok: true, iso: instant.toISOString() };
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

function hongKongParts(instant: Date): Record<string, string> | null {
  if (Number.isNaN(instant.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: HONG_KONG_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const values: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = part.value;
  }
  if (!values.year || !values.month || !values.day || !values.hour || !values.minute) return null;
  return values;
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

/** `min` value for a datetime-local picker: the current minute in Asia/Hong_Kong. */
export function hongKongDateTimeLocalMin(now = new Date()): string {
  return toHongKongDateTimeLocalFromDate(now) ?? "";
}

/** Display an absolute instant in Asia/Hong_Kong, e.g. 2026年12月10日 15:30. */
export function formatHongKongDateTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const instant = new Date(iso);
  const parts = hongKongParts(instant);
  if (!parts) return null;
  return `${parts.year}年${parts.month}月${parts.day}日 ${parts.hour}:${parts.minute}`;
}


/**
 * Date whose device-local calendar numbers equal a Hong Kong wall time.
 * Use only for native pickers that cannot set a timezone (Android).
 * Do not treat this Date as the stored instant.
 */
export function pickerDateFromHongKongLocal(local: string): Date {
  const match = DATE_TIME_LOCAL.exec(local);
  if (!match) return new Date();
  const [, date, hour, minute, second] = match;
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day, Number(hour), Number(minute), Number(second ?? "00"), 0);
}

/** Read device-local calendar numbers from a picker Date as a Hong Kong datetime-local string. */
export function hongKongLocalFromPickerDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hour}:${minute}`;
}

export function mergeHongKongLocalDate(existingLocal: string, picked: Date): string {
  const fallback = hongKongDateTimeLocalMin();
  const source = DATE_TIME_LOCAL.exec(existingLocal) ?? DATE_TIME_LOCAL.exec(fallback);
  const hour = source?.[2] ?? "00";
  const minute = source?.[3] ?? "00";
  return `${hongKongLocalFromPickerDate(picked).slice(0, 10)}T${hour}:${minute}`;
}

export function mergeHongKongLocalTime(existingLocal: string, picked: Date): string {
  const fallback = hongKongDateTimeLocalMin();
  const datePart = (DATE_TIME_LOCAL.exec(existingLocal) ?? DATE_TIME_LOCAL.exec(fallback))?.[1] ?? fallback.slice(0, 10);
  return `${datePart}T${hongKongLocalFromPickerDate(picked).slice(11, 16)}`;
}
