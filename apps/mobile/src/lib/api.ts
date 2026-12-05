import { STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";
import type { PublicConfig, SiteContent } from "@/lib/types";

export function apiBaseUrl(): string {
  return (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");
}

export class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiError";
  }
}

export async function api<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
    demoRole?: "customer" | null;
    guestOrderToken?: string | null;
  } = {},
): Promise<T> {
  const base = apiBaseUrl();
  if (!base) {
    throw new ApiError("尚未設定 EXPO_PUBLIC_API_URL。請填已部署的 Worker 網址，或本機開發時填電腦的區網 IP，不要用 localhost。");
  }
  const headers: Record<string, string> = {
    accept: "application/json",
    "content-type": "application/json",
  };
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.demoRole) headers["x-demo-role"] = options.demoRole;
  if (options.guestOrderToken) headers["x-guest-order-token"] = options.guestOrderToken;

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError("連不到後端。若指向公開 Worker，請確認網址是 https://risograph-studio.louis72871.workers.dev。本機開發時，確認 apps/web 已啟動，且手機與電腦在同一個網路。");
  }

  const text = await response.text();
  let payload: { error?: string } = {};
  if (text) {
    try {
      payload = JSON.parse(text) as { error?: string };
    } catch {
      throw new ApiError(`請求失敗（${response.status}）`);
    }
  }
  if (!response.ok) {
    throw new ApiError(payload.error ?? `請求失敗（${response.status}）`);
  }
  return payload as T;
}

export async function loadConfig(): Promise<PublicConfig> {
  return api<PublicConfig>("/api/config");
}

export async function loadSiteContent(): Promise<SiteContent> {
  const body = await api<{ content?: Partial<Record<string, unknown>> }>("/api/content");
  return resolveSiteContent(body.content);
}

export function resolveSiteContent(content: Partial<Record<string, unknown>> | null | undefined): SiteContent {
  return {
    studio_name: readCopy(content?.studio_name, STUDIO_NAME),
    studio_tagline: readCopy(content?.studio_tagline, STUDIO_TAGLINE),
    home_intro: readCopy(content?.home_intro, ""),
  };
}

function readCopy(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

/**
 * Only absolute http(s) URLs are safe to open in the system browser.
 * Relative /api/checkout/payme paths need website cookies, so they are ignored.
 */
export function resolveCheckoutBrowserUrl(payload: {
  openUrl?: string | null;
  url?: string | null;
}): string | null {
  for (const candidate of [payload.openUrl, payload.url]) {
    const value = candidate?.trim();
    if (value && /^https?:\/\//i.test(value)) {
      try {
        return new URL(value).toString();
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function resolveUploadUrl(uploadUrl: string | null | undefined): { url: string; attachAuth: boolean } | null {
  const value = uploadUrl?.trim();
  if (!value) return null;
  if (value.startsWith("/")) {
    const base = apiBaseUrl();
    if (!base) return null;
    return { url: `${base}${value}`, attachAuth: true };
  }
  if (/^https?:\/\//i.test(value)) {
    try {
      return { url: new URL(value).toString(), attachAuth: false };
    } catch {
      return null;
    }
  }
  return null;
}

export function apiUrl(path: string): string | null {
  const base = apiBaseUrl();
  if (!base) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export function requestAuthHeaders(options: {
  token?: string | null;
  demoRole?: "customer" | null;
  guestOrderToken?: string | null;
}): Record<string, string> {
  const headers: Record<string, string> = {};
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.demoRole) headers["x-demo-role"] = options.demoRole;
  if (options.guestOrderToken) headers["x-guest-order-token"] = options.guestOrderToken;
  return headers;
}
