type AuthCookieOptions = {
  domain?: string;
  expires?: Date | string;
  httpOnly?: boolean;
  maxAge?: number;
  path?: string;
  sameSite?: boolean | "lax" | "strict" | "none";
  secure?: boolean;
};

export type AuthCookie = {
  name: string;
  value: string;
  options?: AuthCookieOptions;
};

const pendingAuthCookies = new WeakMap<Request, AuthCookie[]>();

export function rememberAuthCookies(request: Request, cookies: AuthCookie[]) {
  pendingAuthCookies.set(request, cookies);
}

export function applyAuthCookies(response: Response, request?: Request): Response {
  if (!request) return response;
  const pending = pendingAuthCookies.get(request);
  if (!pending || pending.length === 0) return response;
  pendingAuthCookies.delete(request);
  const headers = new Headers(response.headers);
  for (const cookie of pending) {
    headers.append("set-cookie", serializeAuthCookie(cookie));
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function serializeAuthCookie(cookie: AuthCookie): string {
  const options = cookie.options ?? {};
  const parts = [`${cookie.name}=${encodeURIComponent(cookie.value)}`];
  if (typeof options.maxAge === "number" && Number.isFinite(options.maxAge)) {
    parts.push(`Max-Age=${Math.floor(options.maxAge)}`);
  }
  if (options.domain) parts.push(`Domain=${options.domain}`);
  if (options.path) parts.push(`Path=${options.path}`);
  const expires = options.expires instanceof Date
    ? options.expires
    : typeof options.expires === "string"
      ? new Date(options.expires)
      : null;
  if (expires && !Number.isNaN(expires.getTime())) parts.push(`Expires=${expires.toUTCString()}`);
  if (options.httpOnly) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  if (options.sameSite === true) parts.push("SameSite=Strict");
  else if (typeof options.sameSite === "string") {
    const value = options.sameSite.toLowerCase();
    const sameSite = value === "lax" || value === "strict" || value === "none" ? value : null;
    if (sameSite === "lax") parts.push("SameSite=Lax");
    else if (sameSite === "strict") parts.push("SameSite=Strict");
    else if (sameSite === "none") parts.push("SameSite=None");
  }
  return parts.join("; ");
}
