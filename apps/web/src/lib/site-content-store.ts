import fs from "node:fs";
import path from "node:path";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { integrationStatus, type IntegrationStatus } from "@/lib/env";
import { isSiteContentKey, type SiteContentKey } from "@/lib/site-copy";

export type SiteContentRow = {
  key: SiteContentKey;
  body: string;
  updatedAt: string;
  updatedBy: string | null;
};

export type SiteContentRepository = {
  list(): Promise<SiteContentRow[]>;
  upsert(key: SiteContentKey, body: string, updatedBy: string | null): Promise<SiteContentRow>;
  delete(key: SiteContentKey): Promise<void>;
};

type DemoEntry = {
  body: string;
  updatedAt: string;
  updatedBy: string | null;
};

type DemoFile = {
  entries: Partial<Record<SiteContentKey, DemoEntry>>;
};

const DEFAULT_DEMO_FILE = path.join(process.cwd(), ".data", "site-content.json");

export class DemoSiteContentRepository implements SiteContentRepository {
  private queue: Promise<void> = Promise.resolve();
  private db: DemoFile;
  private readonly filePath: string;

  constructor(filePath = DEFAULT_DEMO_FILE) {
    this.filePath = filePath;
    this.db = readDemoFile(filePath);
  }

  list(): Promise<SiteContentRow[]> {
    return this.run(() => rowsFromDemo(this.db));
  }

  upsert(key: SiteContentKey, body: string, updatedBy: string | null): Promise<SiteContentRow> {
    return this.run(() => {
      const row: SiteContentRow = {
        key,
        body,
        updatedAt: new Date().toISOString(),
        updatedBy,
      };
      this.db.entries[key] = { body: row.body, updatedAt: row.updatedAt, updatedBy: row.updatedBy };
      this.persist();
      return row;
    });
  }

  delete(key: SiteContentKey): Promise<void> {
    return this.run(() => {
      delete this.db.entries[key];
      this.persist();
    });
  }

  private run<T>(fn: () => T): Promise<T> {
    const result = this.queue.then(fn, fn);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private persist() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.db, null, 2));
  }
}

export class SupabaseSiteContentRepository implements SiteContentRepository {
  constructor(private readonly clientFactory: () => SupabaseClient) {}

  async list(): Promise<SiteContentRow[]> {
    const { data, error } = await this.clientFactory()
      .from("rs_site_content")
      .select("key, body, updated_at, updated_by");
    if (error) throw new Error(error.message);
    return (data ?? []).flatMap((row) => {
      const mapped = mapRow(row);
      return mapped ? [mapped] : [];
    });
  }

  async upsert(key: SiteContentKey, body: string, updatedBy: string | null): Promise<SiteContentRow> {
    const { data, error } = await this.clientFactory()
      .from("rs_site_content")
      .upsert(
        {
          key,
          body,
          updated_at: new Date().toISOString(),
          updated_by: updatedBy,
        },
        { onConflict: "key" },
      )
      .select("key, body, updated_at, updated_by")
      .single();
    if (error) throw new Error(error.message);
    const mapped = mapRow(data);
    if (!mapped) throw new Error("儲存後讀不到內容。");
    return mapped;
  }

  async delete(key: SiteContentKey): Promise<void> {
    const { error } = await this.clientFactory().from("rs_site_content").delete().eq("key", key);
    if (error) throw new Error(error.message);
  }
}

export type SiteContentStoreOptions = {
  status?: IntegrationStatus;
  demoFilePath?: string;
  serviceClient?: () => SupabaseClient;
};

export function getSiteContentRepository(options: SiteContentStoreOptions = {}): SiteContentRepository {
  const status = options.status ?? integrationStatus();
  if (status.demoMode) {
    return new DemoSiteContentRepository(options.demoFilePath);
  }
  const factory = options.serviceClient ?? defaultServiceClient;
  return new SupabaseSiteContentRepository(factory);
}

let sharedClient: SupabaseClient | null = null;

function defaultServiceClient(): SupabaseClient {
  const status = integrationStatus();
  if (!status.supabaseUrl || !status.serviceRoleKey) {
    throw new Error("Supabase service role is not configured.");
  }
  if (!sharedClient) {
    sharedClient = createClient(status.supabaseUrl, status.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return sharedClient;
}

function readDemoFile(filePath: string): DemoFile {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (!parsed || typeof parsed !== "object") return { entries: {} };
    const record = parsed as { entries?: unknown };
    return { entries: readEntries(record.entries) };
  } catch {
    return { entries: {} };
  }
}

function readEntries(value: unknown): Partial<Record<SiteContentKey, DemoEntry>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const entries: Partial<Record<SiteContentKey, DemoEntry>> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (!isSiteContentKey(key) || !raw || typeof raw !== "object") continue;
    const item = raw as Partial<DemoEntry>;
    if (typeof item.body !== "string") continue;
    entries[key] = {
      body: item.body,
      updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : new Date(0).toISOString(),
      updatedBy: typeof item.updatedBy === "string" ? item.updatedBy : null,
    };
  }
  return entries;
}

function rowsFromDemo(db: DemoFile): SiteContentRow[] {
  return (Object.entries(db.entries) as [SiteContentKey, DemoEntry][]).map(([key, entry]) => ({
    key,
    body: entry.body,
    updatedAt: entry.updatedAt,
    updatedBy: entry.updatedBy,
  }));
}

function mapRow(row: unknown): SiteContentRow | null {
  if (!row || typeof row !== "object") return null;
  const record = row as { key?: unknown; body?: unknown; updated_at?: unknown; updated_by?: unknown };
  if (!isSiteContentKey(record.key) || typeof record.body !== "string") return null;
  return {
    key: record.key,
    body: record.body,
    updatedAt: typeof record.updated_at === "string" ? record.updated_at : new Date(0).toISOString(),
    updatedBy: typeof record.updated_by === "string" ? record.updated_by : null,
  };
}
