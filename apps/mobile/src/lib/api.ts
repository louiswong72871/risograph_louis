import { STUDIO_NAME, STUDIO_TAGLINE } from "@/lib/brand";
import type { PublicConfig, SiteContent } from "@/lib/types";

export function apiBaseUrl(): string {
  return (process.env.EXPO_PUBLIC_API_URL ?? "").replace(/\/$/, "");
}

export class ApiError extends Error {
  constructor(message: string, readonly status?: number, readonly code?: string, readonly colorId?: string) {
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
    throw new ApiError("服務暫時無法使用，請稍後再試。");
  }
  const headers: Record<string, string> = {
    accept: "application/json",
    "content-type": "application/json",
  };
  if (options.body instanceof FormData) delete headers["content-type"];
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.demoRole) headers["x-demo-role"] = options.demoRole;
  if (options.guestOrderToken) headers["x-guest-order-token"] = options.guestOrderToken;

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body instanceof FormData ? options.body : options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError("無法連線，請檢查網絡後重試。");
  }

  const text = await response.text();
  let payload: { error?: string; code?: string; colorId?: string } = {};
  if (text) {
    try {
      payload = JSON.parse(text) ?? {};
    } catch {
      throw new ApiError(`請求失敗（${response.status}）`);
    }
  }
  if (!response.ok) {
    throw new ApiError(payload.error ?? `請求失敗（${response.status}）`, response.status, payload.code, payload.colorId);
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
