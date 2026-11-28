import type { PublicConfig } from "@/lib/types";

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
  } = {},
): Promise<T> {
  const base = apiBaseUrl();
  if (!base) {
    throw new ApiError("尚未設定 EXPO_PUBLIC_API_URL。請填電腦的區網 IP，不要用 localhost。");
  }
  const headers: Record<string, string> = {
    accept: "application/json",
    "content-type": "application/json",
  };
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.demoRole) headers["x-demo-role"] = options.demoRole;

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError("連不到後端。確認 apps/web 已啟動，且手機與電腦在同一個網路。");
  }

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as { error?: string }) : {};
  if (!response.ok) {
    throw new ApiError(payload.error ?? `請求失敗（${response.status}）`);
  }
  return payload as T;
}

export async function loadConfig(): Promise<PublicConfig> {
  return api<PublicConfig>("/api/config");
}
