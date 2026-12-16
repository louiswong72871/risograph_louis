import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";

import { DELETE, PUT } from "@/app/api/admin/content/route";
import { STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";
import { integrationStatus } from "@/lib/env";
import {
  readPublishedSiteCopy,
  restoreSiteContent,
  saveSiteContent,
} from "@/lib/site-content";
import {
  DemoSiteContentRepository,
  getSiteContentRepository,
  type SiteContentRepository,
} from "@/lib/site-content-store";
import {
  DEFAULT_SITE_COPY,
  SITE_BANNER_MAX_LENGTH,
  SITE_CONTENT_MAX_LENGTH,
  validateSiteContentBody,
  visibleSiteBanner,
} from "@/lib/site-copy";

const tempDirs: string[] = [];

function tempFile(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rs-site-content-"));
  tempDirs.push(dir);
  return path.join(dir, "site-content.json");
}

function demoRepo(filePath = tempFile()): DemoSiteContentRepository {
  return new DemoSiteContentRepository(filePath);
}

function failingRepo(): SiteContentRepository {
  return {
    async list() {
      throw new Error("simulated read failure");
    },
    async upsert() {
      throw new Error("simulated write failure");
    },
    async delete() {
      throw new Error("simulated delete failure");
    },
  };
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("site content fallback", () => {
  it("uses current studio name and step themes when nothing is saved", async () => {
    const copy = await readPublishedSiteCopy(demoRepo());
    expect(copy.studio_name).toBe(STUDIO_NAME);
    expect(copy.studio_tagline).toBe(STUDIO_TAGLINE);
    expect(copy.home_step_1_title).toBe("印刷說明");
    expect(copy.home_step_2_title).toBe("建立印單");
    expect(copy.home_step_3_title).toBe("關於");
    expect(copy).toEqual(DEFAULT_SITE_COPY);
  });

  it("falls back to the same defaults when a read fails", async () => {
    const copy = await readPublishedSiteCopy(failingRepo());
    expect(copy.studio_name).toBe(STUDIO_NAME);
    expect(copy.home_step_1_title).toBe(DEFAULT_SITE_COPY.home_step_1_title);
    expect(copy.home_step_2_title).toBe(DEFAULT_SITE_COPY.home_step_2_title);
    expect(copy.home_step_3_title).toBe(DEFAULT_SITE_COPY.home_step_3_title);
    expect(copy).toEqual(DEFAULT_SITE_COPY);
  });

  it("treats a blank saved body as unset so the default returns", async () => {
    const repo = demoRepo();
    await repo.upsert("studio_name", "自訂名稱", "admin");
    await repo.upsert("home_intro", "   ", "admin");
    const copy = await readPublishedSiteCopy(repo);
    expect(copy.studio_name).toBe("自訂名稱");
    expect(copy.home_intro).toBe(DEFAULT_SITE_COPY.home_intro);
  });
});

describe("site content validation", () => {
  it("rejects an unknown key on save and restore", async () => {
    const repo = demoRepo();
    const saved = await saveSiteContent({ key: "not_a_real_key", body: "x" }, "admin", repo);
    expect(saved).toMatchObject({ ok: false, status: 400, error: "不接受這個內容欄位。" });
    const restored = await restoreSiteContent("secret_url", repo);
    expect(restored).toMatchObject({ ok: false, status: 400, error: "不接受這個內容欄位。" });
    expect(await repo.list()).toEqual([]);
  });

  it("rejects a body that is too long or contains a secret value", () => {
    const long = "甲".repeat(SITE_CONTENT_MAX_LENGTH + 1);
    expect(validateSiteContentBody(long)).toMatchObject({ ok: false, status: 400 });
    const env = { PAYME_PAYMENT_URL: "https://example.invalid/payme-test-link" };
    expect(
      validateSiteContentBody("請付款 https://example.invalid/payme-test-link", env),
    ).toMatchObject({
      ok: false,
      status: 400,
      error: "這個欄位不能存放付款連結或秘密。",
    });
    expect(validateSiteContentBody("請參考印刷說明。", env)).toMatchObject({
      ok: true,
      body: "請參考印刷說明。",
    });
  });
});

describe("demo mode site content store", () => {
  it("reads and writes a local file and does not touch Supabase", async () => {
    const filePath = tempFile();
    let supabaseCalls = 0;
    const repo = getSiteContentRepository({
      status: { ...integrationStatus(), demoMode: true, supabase: false },
      demoFilePath: filePath,
      serviceClient: () => {
        supabaseCalls += 1;
        throw new Error("demo mode must not construct a Supabase client");
      },
    });

    expect(await readPublishedSiteCopy(repo)).toEqual(DEFAULT_SITE_COPY);
    const saved = await saveSiteContent({ key: "studio_name", body: "示範工作室" }, "demo-admin", repo);
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    expect(saved.data.saved.studio_name).toBe("示範工作室");
    expect(saved.data.content.studio_name).toBe("示範工作室");
    expect(saved.data.content.home_step_1_title).toBe(DEFAULT_SITE_COPY.home_step_1_title);
    expect(JSON.parse(fs.readFileSync(filePath, "utf8")).entries.studio_name.body).toBe("示範工作室");

    const restored = await restoreSiteContent("studio_name", repo);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;
    expect(restored.data.saved.studio_name).toBeUndefined();
    expect(restored.data.content.studio_name).toBe(STUDIO_NAME);
    expect(JSON.parse(fs.readFileSync(filePath, "utf8")).entries.studio_name).toBeUndefined();
    expect(supabaseCalls).toBe(0);
  });
});

describe("site banner publication", () => {
  it("stays off the public site until it is published with text", async () => {
    const repo = demoRepo();
    expect(visibleSiteBanner(await readPublishedSiteCopy(repo))).toBeNull();

    const drafted = await saveSiteContent(
      { key: "site_banner", body: "本週四休息", status: "draft" },
      "admin",
      repo,
    );
    expect(drafted.ok).toBe(true);
    expect(visibleSiteBanner(await readPublishedSiteCopy(repo))).toBeNull();

    const published = await saveSiteContent(
      { key: "site_banner", body: "本週四休息", status: "published" },
      "admin",
      repo,
    );
    expect(published.ok).toBe(true);
    expect(visibleSiteBanner(await readPublishedSiteCopy(repo))).toBe("本週四休息");
  });

  it("hides a published banner that is only whitespace", async () => {
    const repo = demoRepo();
    const saved = await saveSiteContent(
      { key: "site_banner", body: "   ", status: "published" },
      "admin",
      repo,
    );
    expect(saved.ok).toBe(true);
    expect(visibleSiteBanner(await readPublishedSiteCopy(repo))).toBeNull();
  });

  it("rejects an unknown publication, an oversized banner, and publication on other fields", async () => {
    const repo = demoRepo();
    expect(
      await saveSiteContent({ key: "site_banner", body: "公告", status: "live" }, "admin", repo),
    ).toMatchObject({ ok: false, status: 400, error: "橫幅狀態只可以是發佈或草稿。" });
    expect(
      await saveSiteContent(
        { key: "site_banner", body: "甲".repeat(SITE_BANNER_MAX_LENGTH + 1), status: "published" },
        "admin",
        repo,
      ),
    ).toMatchObject({ ok: false, status: 400 });
    expect(
      await saveSiteContent({ key: "studio_name", body: "名稱", status: "published" }, "admin", repo),
    ).toMatchObject({ ok: false, status: 400, error: "只有網站橫幅可以設定發佈或草稿。" });
    expect(await repo.list()).toEqual([]);
  });

  it("clears the banner text and publication together", async () => {
    const repo = demoRepo();
    await saveSiteContent({ key: "site_banner", body: "本週四休息", status: "published" }, "admin", repo);
    const restored = await restoreSiteContent("site_banner", repo);
    expect(restored.ok).toBe(true);
    const copy = await readPublishedSiteCopy(repo);
    expect(copy.site_banner).toBe("");
    expect(copy.site_banner_status).toBe("draft");
    expect(visibleSiteBanner(copy)).toBeNull();
    expect(await repo.list()).toEqual([]);
  });
});

describe("admin content API guards", () => {
  it("rejects an unknown key with 400", async () => {
    const response = await PUT(adminRequest({ key: "not_allowed", body: "x" }));
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: "不接受這個內容欄位。" });
  });

  it("rejects an unauthenticated write with 401", async () => {
    const response = await PUT(
      new NextRequest("http://127.0.0.1:43123/api/admin/content", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: "studio_name", body: "不該寫入" }),
      }),
    );
    expect(response.status).toBe(401);
  });

  it("rejects a non-admin write with 403", async () => {
    const response = await PUT(
      new NextRequest("http://127.0.0.1:43123/api/admin/content", {
        method: "PUT",
        headers: { "content-type": "application/json", "x-demo-role": "customer" },
        body: JSON.stringify({ key: "studio_name", body: "不該寫入" }),
      }),
    );
    expect(response.status).toBe(403);
  });

  it("rejects restoring an unknown key with 400", async () => {
    const response = await DELETE(
      new NextRequest("http://127.0.0.1:43123/api/admin/content?key=secret_slot", {
        method: "DELETE",
        headers: { "x-demo-role": "admin" },
      }),
    );
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error: "不接受這個內容欄位。" });
  });
});

function adminRequest(body: unknown): NextRequest {
  return new NextRequest("http://127.0.0.1:43123/api/admin/content", {
    method: "PUT",
    headers: { "content-type": "application/json", "x-demo-role": "admin" },
    body: JSON.stringify(body),
  });
}
