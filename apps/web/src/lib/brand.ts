/** Change `STUDIO_NAME` and reload the dev server. See the root README exercise. */
export const STUDIO_NAME = "孔版印務社";

export const STUDIO_TAGLINE = "小量專色，孔版印刷";

export const STUDIO_EN = "Risograph";

/** Shown on /about when a contact line is still an empty string. */
export const CONTACT_PENDING_LABEL = "待填";

/**
 * Public contact lines for /about. Leave `value` as "" until that detail is
 * decided. Do not guess an address, phone, email, hours, or location.
 */
export const STUDIO_CONTACT_FIELDS: readonly {
  id: string;
  label: string;
  value: string;
}[] = [
  { id: "email", label: "電郵", value: "" },
  { id: "phone", label: "電話", value: "" },
  { id: "address", label: "地址", value: "" },
  { id: "hours", label: "營業時間", value: "" },
];

export function displayContactValue(value: string): string {
  const trimmed = value.trim();
  return trimmed === "" ? CONTACT_PENDING_LABEL : trimmed;
}
