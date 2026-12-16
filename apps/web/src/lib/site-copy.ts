import { STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";

export const SITE_CONTENT_KEYS = [
  "studio_name",
  "studio_tagline",
  "home_intro",
  // Unused on public pages after the standalone 印刷說明 page was removed.
  // Kept so existing CMS/DB rows still validate; not shown in the admin editor.
  "home_step_1_title",
  "home_step_1_body",
  "home_step_2_title",
  "home_step_2_body",
  "home_step_3_title",
  "home_step_3_body",
  "services_body",
  "site_banner",
  "site_banner_status",
] as const;

export type SiteContentKey = (typeof SITE_CONTENT_KEYS)[number];

export const SITE_CONTENT_MAX_LENGTH = 4000;

export const SECRET_ENV_NAMES = [
  "PAYME_PAYMENT_URL",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "SUPABASE_SERVICE_ROLE_KEY",
  "N8N_WEBHOOK_URL",
  "N8N_WEBHOOK_SECRET",
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
] as const;

/** Fallback copy extracted from the current public pages. Do not treat this as a second price list. */
export const DEFAULT_SITE_COPY: Record<SiteContentKey, string> = {
  studio_name: STUDIO_NAME,
  studio_tagline: STUDIO_TAGLINE,
  home_intro:
    "這裡接專色、小量的孔版印刷。套印可能有一點偏差，墨色也可能有濃淡。那是孔版的手感，不是保證印得和螢幕完全一樣。",
  home_step_1_title: "印刷說明",
  home_step_1_body: "下單前先看規格、檔案怎麼交，以及孔版會有的不完美。",
  home_step_2_title: "建立印單",
  home_step_2_body: "小量專色，孔版印刷",
  home_step_3_title: "關於",
  home_step_3_body: "這裡做小量專色的孔版印刷。",
  services_body: "下單前先看規格、檔案怎麼交，以及孔版會有的不完美。",
  site_banner: "",
  site_banner_status: "draft",
};

export const SITE_BANNER_MAX_LENGTH = 280;

export const SITE_BANNER_STATUSES = ["draft", "published"] as const;

export type SiteBannerStatus = (typeof SITE_BANNER_STATUSES)[number];

export const SITE_CONTENT_FIELDS: { key: SiteContentKey; label: string; multiline: boolean }[] = [
  { key: "studio_name", label: "工作室名稱", multiline: false },
  { key: "studio_tagline", label: "工作室標語", multiline: false },
  { key: "home_intro", label: "首頁介紹", multiline: true },
  { key: "home_step_2_title", label: "首頁區塊 2 標題", multiline: false },
  { key: "home_step_2_body", label: "首頁區塊 2 說明", multiline: true },
  { key: "home_step_3_title", label: "首頁區塊 3 標題", multiline: false },
  { key: "home_step_3_body", label: "首頁區塊 3 說明", multiline: true },
];

export function isSiteContentKey(value: unknown): value is SiteContentKey {
  return typeof value === "string" && (SITE_CONTENT_KEYS as readonly string[]).includes(value);
}

export function savedBodyOverridesDefault(body: string | null | undefined): boolean {
  return typeof body === "string" && body.trim() !== "";
}

export function resolveSiteCopy(saved: Partial<Record<SiteContentKey, string>>): Record<SiteContentKey, string> {
  const resolved = { ...DEFAULT_SITE_COPY };
  for (const key of SITE_CONTENT_KEYS) {
    const body = saved[key];
    if (savedBodyOverridesDefault(body) && body) resolved[key] = body;
  }
  return resolved;
}

export function bodyContainsForbiddenSecret(
  body: string,
  env: NodeJS.Dict<string> = process.env,
): boolean {
  for (const name of SECRET_ENV_NAMES) {
    const value = env[name]?.trim();
    if (value && body.includes(value)) return true;
  }
  return false;
}

export type SiteContentValidation =
  | { ok: true; body: string }
  | { ok: false; status: 400; error: string };

export function validateSiteContentBody(
  body: unknown,
  env: NodeJS.Dict<string> = process.env,
): SiteContentValidation {
  if (typeof body !== "string") {
    return { ok: false, status: 400, error: "請提供文案內容。" };
  }
  if (body.length > SITE_CONTENT_MAX_LENGTH) {
    return { ok: false, status: 400, error: `文案不能超過 ${SITE_CONTENT_MAX_LENGTH} 字。` };
  }
  if (bodyContainsForbiddenSecret(body, env)) {
    return { ok: false, status: 400, error: "這個欄位不能存放付款連結或秘密。" };
  }
  return { ok: true, body };
}

export function isSiteBannerStatus(value: unknown): value is SiteBannerStatus {
  return value === "draft" || value === "published";
}

export function siteBannerStatus(value: string): SiteBannerStatus {
  return value === "published" ? "published" : "draft";
}

/** Published text is shown under the site header. Draft, blank, and whitespace stay off the public site. */
export function visibleSiteBanner(copy: {
  site_banner: string;
  site_banner_status: string;
}): string | null {
  if (siteBannerStatus(copy.site_banner_status) !== "published") return null;
  const text = copy.site_banner.trim();
  return text.length > 0 ? text : null;
}

export function validateSiteBannerBody(
  body: unknown,
  env: NodeJS.Dict<string> = process.env,
): SiteContentValidation {
  const valid = validateSiteContentBody(body, env);
  if (!valid.ok) return valid;
  if (valid.body.length > SITE_BANNER_MAX_LENGTH) {
    return { ok: false, status: 400, error: `橫幅不能超過 ${SITE_BANNER_MAX_LENGTH} 字。` };
  }
  return { ok: true, body: valid.body.trim() };
}

export type SiteBannerStatusValidation =
  | { ok: true; publication: SiteBannerStatus }
  | { ok: false; status: 400; error: string };

export function validateSiteBannerStatus(status: unknown): SiteBannerStatusValidation {
  if (isSiteBannerStatus(status)) return { ok: true, publication: status };
  return { ok: false, status: 400, error: "橫幅狀態只可以是發佈或草稿。" };
}
