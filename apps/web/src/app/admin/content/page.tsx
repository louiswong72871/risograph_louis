"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useStudio } from "@/components/studio-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AdminSiteContent } from "@/lib/site-content";
import {
  SITE_BANNER_MAX_LENGTH,
  SITE_CONTENT_FIELDS,
  SITE_CONTENT_MAX_LENGTH,
  siteBannerStatus,
  type SiteBannerStatus,
  type SiteContentKey,
} from "@/lib/site-copy";

export default function AdminContentPage() {
  const { user, loading } = useStudio();
  const [data, setData] = useState<AdminSiteContent | null>(null);
  const [drafts, setDrafts] = useState<Record<SiteContentKey, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<SiteContentKey | null>(null);

  useEffect(() => {
    if (loading || user?.role !== "admin") return;
    let cancelled = false;
    fetch("/api/admin/content")
      .then(async (response) => {
        const body = (await response.json()) as AdminSiteContent & { error?: string };
        if (!response.ok) throw new Error(body.error ?? "讀取網站內容失敗。");
        if (!cancelled) {
          setError(null);
          applyPayload(body, setData, setDrafts);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : "讀取網站內容失敗。");
      });
    return () => {
      cancelled = true;
    };
  }, [loading, user]);

  if (!loading && user?.role !== "admin") {
    return (
      <main className="mx-auto max-w-lg px-6 py-12">
        <p>需要店務管理員身分。</p>
        <Button asChild className="mt-4">
          <Link href="/login">登入</Link>
        </Button>
      </main>
    );
  }

  async function save(key: SiteContentKey) {
    if (!drafts) return;
    setBusyKey(key);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/content", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, body: drafts[key] }),
      });
      const body = (await response.json()) as AdminSiteContent & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "儲存失敗。");
      applyPayload(body, setData, setDrafts);
      setNotice("已儲存。重新整理公開頁即可看到變更。");
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "儲存失敗。");
    } finally {
      setBusyKey(null);
    }
  }

  async function saveBanner(publication: SiteBannerStatus) {
    if (!drafts) return;
    setBusyKey("site_banner");
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/content", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key: "site_banner", body: drafts.site_banner, status: publication }),
      });
      const body = (await response.json()) as AdminSiteContent & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "儲存失敗。");
      applyPayload(body, setData, setDrafts);
      setNotice(bannerSavedNotice(publication));
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "儲存失敗。");
    } finally {
      setBusyKey(null);
    }
  }

  async function restore(key: SiteContentKey) {
    const message =
      key === "site_banner"
        ? "還原橫幅？已儲存的文字會刪除，並回到草稿。"
        : "還原這個欄位的預設文案？已儲存的內容會被刪除。";
    if (!window.confirm(message)) return;
    setBusyKey(key);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/content?key=${encodeURIComponent(key)}`, { method: "DELETE" });
      const body = (await response.json()) as AdminSiteContent & { error?: string };
      if (!response.ok) throw new Error(body.error ?? "還原失敗。");
      applyPayload(body, setData, setDrafts);
      setNotice(key === "site_banner" ? "橫幅已回到草稿。" : "已還原預設文案。");
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "還原失敗。");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-12">
      <Button asChild variant="ghost" size="sm">
        <Link href="/admin">回店務</Link>
      </Button>
      <h1 className="mt-3 text-3xl font-black">網站內容</h1>
      <div className="mt-3 grid gap-2 text-sm leading-relaxed">
        <p>這裡改的是公開頁的純文字。售價仍只來自程式裡的價目，不能在這裡改價。</p>
        <p>
          「還原預設」會刪掉該欄已儲存的內容，公開頁再回到程式裡的預設文案。手機 App 的名稱與標語仍在{" "}
          <code>apps/mobile/src/lib/brand.ts</code>，需另行同步。
        </p>
        <p>網站橫幅要按「發佈」才會出現在頁首。按「草稿」後，橫幅留在店務，公開頁保持原樣。</p>
      </div>
      {error ? <p className="mt-4 font-bold text-destructive">{error}</p> : null}
      {notice ? <p className="mt-4 text-sm font-bold">{notice}</p> : null}
      {!data || !drafts ? <p className="mt-6">{error ? null : "正在讀取網站內容…"}</p> : null}
      {data && drafts ? (
        <div className="mt-6 grid gap-4">
          <BannerCard
            text={drafts.site_banner}
            publication={siteBannerStatus(data.content.site_banner_status)}
            customized={"site_banner" in data.saved || "site_banner_status" in data.saved}
            busy={busyKey !== null}
            onChange={(value) =>
              setDrafts((current) => (current ? { ...current, site_banner: value } : current))
            }
            onPublish={() => void saveBanner("published")}
            onDraft={() => void saveBanner("draft")}
            onRestore={() => void restore("site_banner")}
          />
          {SITE_CONTENT_FIELDS.map((field) => {
            const customized = field.key in data.saved;
            return (
              <Card key={field.key}>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-baseline justify-between gap-2 text-base">
                    <span>{field.label}</span>
                    <span className="text-xs font-bold tracking-[0.16em] text-muted-foreground">
                      {customized ? "已自訂" : "目前使用預設"}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3">
                  <label className="grid gap-1">
                    <Label htmlFor={field.key}>{field.key}</Label>
                    {field.multiline ? (
                      <Textarea
                        id={field.key}
                        rows={5}
                        maxLength={SITE_CONTENT_MAX_LENGTH}
                        value={drafts[field.key]}
                        onChange={(event) =>
                          setDrafts((current) =>
                            current ? { ...current, [field.key]: event.target.value } : current,
                          )
                        }
                      />
                    ) : (
                      <Input
                        id={field.key}
                        maxLength={SITE_CONTENT_MAX_LENGTH}
                        value={drafts[field.key]}
                        onChange={(event) =>
                          setDrafts((current) =>
                            current ? { ...current, [field.key]: event.target.value } : current,
                          )
                        }
                      />
                    )}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" disabled={busyKey !== null} onClick={() => void save(field.key)}>
                      儲存
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyKey !== null || !customized}
                      onClick={() => void restore(field.key)}
                    >
                      還原預設
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : null}
    </main>
  );
}

function BannerCard({
  text,
  publication,
  customized,
  busy,
  onChange,
  onPublish,
  onDraft,
  onRestore,
}: {
  text: string;
  publication: SiteBannerStatus;
  customized: boolean;
  busy: boolean;
  onChange: (value: string) => void;
  onPublish: () => void;
  onDraft: () => void;
  onRestore: () => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-baseline justify-between gap-2 text-base">
          <span>網站橫幅</span>
          <span className="text-xs font-bold text-muted-foreground">{bannerStatusLabel(publication)}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-sm leading-6">{bannerStateCopy(publication, text)}</p>
        <label className="grid gap-1">
          <Label htmlFor="site_banner">橫幅文字</Label>
          <Textarea
            id="site_banner"
            rows={3}
            maxLength={SITE_BANNER_MAX_LENGTH}
            value={text}
            onChange={(event) => onChange(event.target.value)}
          />
        </label>
        <p className="text-xs font-bold text-muted-foreground">
          {text.length}/{SITE_BANNER_MAX_LENGTH}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={onPublish}>
            發佈
          </Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={onDraft}>
            草稿
          </Button>
          <Button size="sm" variant="outline" disabled={busy || !customized} onClick={onRestore}>
            還原預設
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function bannerStatusLabel(status: SiteBannerStatus): string {
  switch (status) {
    case "draft":
      return "草稿";
    case "published":
      return "已發佈";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

function bannerStateCopy(status: SiteBannerStatus, text: string): string {
  switch (status) {
    case "published":
      return text.trim()
        ? "已發佈。頁首會顯示這則橫幅。"
        : "已發佈。寫上文字後，頁首才會出現橫幅。";
    case "draft":
      return "草稿。按「發佈」之後，頁首才會出現橫幅。";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

function bannerSavedNotice(status: SiteBannerStatus): string {
  switch (status) {
    case "published":
      return "橫幅已發佈。重新整理公開頁即可看到。";
    case "draft":
      return "橫幅已存成草稿。";
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

function applyPayload(
  body: AdminSiteContent,
  setData: (data: AdminSiteContent) => void,
  setDrafts: (drafts: Record<SiteContentKey, string>) => void,
) {
  setData(body);
  setDrafts({ ...body.content });
}
