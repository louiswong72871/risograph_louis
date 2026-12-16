import { revalidateTag, unstable_cache } from "next/cache";
import { cache } from "react";

import { STUDIO_TAGLINE } from "@/lib/brand";
import {
  DEFAULT_SITE_COPY,
  isSiteContentKey,
  resolveSiteCopy,
  savedBodyOverridesDefault,
  validateSiteBannerBody,
  validateSiteBannerStatus,
  validateSiteContentBody,
  type SiteBannerStatus,
  type SiteContentKey,
} from "@/lib/site-copy";
import {
  getSiteContentRepository,
  type SiteContentRepository,
  type SiteContentRow,
  type SiteContentStoreOptions,
} from "@/lib/site-content-store";

const SITE_CONTENT_CACHE_TAG = "rs-site-content";
const PUBLISHED_COPY_REVALIDATE_SECONDS = 300;

export type AdminSiteContent = {
  defaults: Record<SiteContentKey, string>;
  saved: Partial<Record<SiteContentKey, string>>;
  content: Record<SiteContentKey, string>;
  rows: Partial<Record<SiteContentKey, SiteContentRow>>;
};

export type SiteContentResult<T> = { ok: true; data: T } | { ok: false; status: number; error: string };

async function readPublishedSiteCopyFromStore(
  repo?: SiteContentRepository,
  options?: SiteContentStoreOptions,
): Promise<Record<SiteContentKey, string>> {
  const rows = await (repo ?? getSiteContentRepository(options)).list();
  return resolveSiteCopy(savedMap(rows));
}

const readCachedPublishedSiteCopy = unstable_cache(
  async () => readPublishedSiteCopyFromStore(),
  ["rs-published-site-copy", STUDIO_TAGLINE],
  { tags: [SITE_CONTENT_CACHE_TAG], revalidate: PUBLISHED_COPY_REVALIDATE_SECONDS },
);

const readPublishedSiteCopyCached = cache(async () => readCachedPublishedSiteCopy());

export async function readPublishedSiteCopy(
  repo?: SiteContentRepository,
  options?: SiteContentStoreOptions,
): Promise<Record<SiteContentKey, string>> {
  try {
    if (repo || options) return await readPublishedSiteCopyFromStore(repo, options);
    return await readPublishedSiteCopyCached();
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "read failed";
    console.error("rs_site_content read failed", message);
    return { ...DEFAULT_SITE_COPY };
  }
}

function invalidatePublishedSiteCopy(repo?: SiteContentRepository, options?: SiteContentStoreOptions) {
  if (repo || options) return;
  revalidateTag(SITE_CONTENT_CACHE_TAG, { expire: 0 });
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
  const record =
    payload && typeof payload === "object"
      ? (payload as { key?: unknown; body?: unknown; status?: unknown })
      : null;
  if (!record) return { ok: false, status: 400, error: "請提供要儲存的欄位。" };
  if (!isSiteContentKey(record.key)) {
    return { ok: false, status: 400, error: "不接受這個內容欄位。" };
  }
  if (record.status !== undefined && record.key !== "site_banner") {
    return { ok: false, status: 400, error: "只有網站橫幅可以設定發佈或草稿。" };
  }
  const store = repo ?? getSiteContentRepository(options);
  if (record.key === "site_banner") {
    return writeSiteBanner(store, record.body, record.status, updatedBy, env, repo, options);
  }
  if (record.key === "site_banner_status") {
    const publication = validateSiteBannerStatus(record.body);
    if (!publication.ok) return publication;
    return writeContent(store, record.key, publication.publication, updatedBy, repo, options);
  }
  const valid = validateSiteContentBody(record.body, env);
  if (!valid.ok) return valid;
  return writeContent(store, record.key, valid.body, updatedBy, repo, options);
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
    if (key === "site_banner") await store.delete("site_banner_status");
    invalidatePublishedSiteCopy(repo, options);
    return { ok: true, data: await readAdminSiteContent(store) };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "還原失敗。";
    console.error("rs_site_content restore failed", message);
    return { ok: false, status: 500, error: "無法還原預設文案。" };
  }
}

async function writeSiteBanner(
  store: SiteContentRepository,
  body: unknown,
  status: unknown,
  updatedBy: string | null,
  env: NodeJS.Dict<string>,
  repo?: SiteContentRepository,
  options?: SiteContentStoreOptions,
): Promise<SiteContentResult<AdminSiteContent>> {
  const valid = validateSiteBannerBody(body, env);
  if (!valid.ok) return valid;
  let publication: SiteBannerStatus | null = null;
  if (status !== undefined) {
    const parsed = validateSiteBannerStatus(status);
    if (!parsed.ok) return parsed;
    publication = parsed.publication;
  }
  try {
    await store.upsert("site_banner", valid.body, updatedBy);
    if (publication) await store.upsert("site_banner_status", publication, updatedBy);
    invalidatePublishedSiteCopy(repo, options);
    return { ok: true, data: await readAdminSiteContent(store) };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "儲存失敗。";
    console.error("rs_site_content write failed", message);
    return { ok: false, status: 500, error: "無法儲存網站內容。" };
  }
}

async function writeContent(
  store: SiteContentRepository,
  key: SiteContentKey,
  body: string,
  updatedBy: string | null,
  repo?: SiteContentRepository,
  options?: SiteContentStoreOptions,
): Promise<SiteContentResult<AdminSiteContent>> {
  try {
    await store.upsert(key, body, updatedBy);
    invalidatePublishedSiteCopy(repo, options);
    return { ok: true, data: await readAdminSiteContent(store) };
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "儲存失敗。";
    console.error("rs_site_content write failed", message);
    return { ok: false, status: 500, error: "無法儲存網站內容。" };
  }
}

function savedMap(rows: SiteContentRow[]): Partial<Record<SiteContentKey, string>> {
  const saved: Partial<Record<SiteContentKey, string>> = {};
  for (const row of rows) {
    if (savedBodyOverridesDefault(row.body)) saved[row.key] = row.body;
  }
  return saved;
}
