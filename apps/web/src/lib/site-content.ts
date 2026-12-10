import {
  DEFAULT_SITE_COPY,
  isSiteContentKey,
  resolveSiteCopy,
  savedBodyOverridesDefault,
  validateSiteContentBody,
  type SiteContentKey,
} from "@/lib/site-copy";
import {
  getSiteContentRepository,
  type SiteContentRepository,
  type SiteContentRow,
  type SiteContentStoreOptions,
} from "@/lib/site-content-store";

export type AdminSiteContent = {
  defaults: Record<SiteContentKey, string>;
  saved: Partial<Record<SiteContentKey, string>>;
  content: Record<SiteContentKey, string>;
  rows: Partial<Record<SiteContentKey, SiteContentRow>>;
};

export type SiteContentResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string };

export async function readPublishedSiteCopy(
  repo?: SiteContentRepository,
  options?: SiteContentStoreOptions,
): Promise<Record<SiteContentKey, string>> {
  try {
    const rows = await (repo ?? getSiteContentRepository(options)).list();
    return resolveSiteCopy(savedMap(rows));
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "read failed";
    console.error("rs_site_content read failed", message);
    return { ...DEFAULT_SITE_COPY };
  }
}

export async function readAdminSiteContent(
  repo?: SiteContentRepository,
  options?: SiteContentStoreOptions,
): Promise<AdminSiteContent> {
  const rows = await (repo ?? getSiteContentRepository(options)).list();
  const list = Object.fromEntries(rows.map((row) => [row.key, row])) as Partial<
    Record<SiteContentKey, SiteContentRow>
  >;
  const saved = savedMap(rows);
  return {
    defaults: { ...DEFAULT_SITE_COPY },
    saved,
    content: resolveSiteCopy(saved),
    rows: list,
  };
}

export async function saveSiteContent(
  payload: unknown,
  updatedBy: string | null,
  repo?: SiteContentRepository,
  options?: SiteContentStoreOptions,
  env: NodeJS.Dict<string> = process.env,
): Promise<SiteContentResult<AdminSiteContent>> {
  const record = payload && typeof payload === "object" ? (payload as { key?: unknown; body?: unknown }) : null;
  if (!record) return { ok: false, status: 400, error: "請提供要儲存的欄位。" };
  if (!isSiteContentKey(record.key)) {
    return { ok: false, status: 400, error: "不接受這個內容欄位。" };
  }
  const valid = validateSiteContentBody(record.body, env);
  if (!valid.ok) return valid;
  const store = repo ?? getSiteContentRepository(options);
  try {
    await store.upsert(record.key, valid.body, updatedBy);
    return { ok: true, data: await readAdminSiteContent(store) };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "儲存失敗。";
    console.error("rs_site_content write failed", message);
    return { ok: false, status: 500, error: "無法儲存網站內容。" };
  }
}

export async function restoreSiteContent(
  key: unknown,
  repo?: SiteContentRepository,
  options?: SiteContentStoreOptions,
): Promise<SiteContentResult<AdminSiteContent>> {
  if (!isSiteContentKey(key)) {
    return { ok: false, status: 400, error: "不接受這個內容欄位。" };
  }
  const store = repo ?? getSiteContentRepository(options);
  try {
    await store.delete(key);
    return { ok: true, data: await readAdminSiteContent(store) };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "還原失敗。";
    console.error("rs_site_content restore failed", message);
    return { ok: false, status: 500, error: "無法還原預設文案。" };
  }
}

function savedMap(rows: SiteContentRow[]): Partial<Record<SiteContentKey, string>> {
  const saved: Partial<Record<SiteContentKey, string>> = {};
  for (const row of rows) {
    if (savedBodyOverridesDefault(row.body)) saved[row.key] = row.body;
  }
  return saved;
}
