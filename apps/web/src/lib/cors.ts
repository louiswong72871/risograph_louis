const LOCAL_ORIGINS = ["http://127.0.0.1:43123", "http://localhost:43123"];

export function allowedOrigin(requestOrigin: string | null): string | null {
  if (!requestOrigin) return null;
  const configured = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const allow = new Set<string>([...LOCAL_ORIGINS, ...configured]);
  if (appUrl) allow.add(appUrl);
  return allow.has(requestOrigin) ? requestOrigin : null;
}

export function corsHeadersFor(requestOrigin: string | null): Headers {
  const headers = new Headers();
  const origin = allowedOrigin(requestOrigin);
  if (origin) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-credentials", "true");
    headers.set("vary", "origin");
  }
  headers.set("access-control-allow-methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  headers.set("access-control-allow-headers", "content-type, authorization, x-demo-role, x-object-key, x-upload-grant, x-guest-order-token");
  headers.set("access-control-max-age", "600");
  return headers;
}
