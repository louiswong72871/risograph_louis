import { applyAuthCookies } from "@/lib/auth-cookies";
import { corsHeadersFor } from "@/lib/cors";

export function json(data: unknown, status = 200, request?: Request): Response {
  const headers = corsHeadersFor(request?.headers.get("origin") ?? null);
  return applyAuthCookies(Response.json(data, { status, headers }), request);
}

export function fileResponse(
  body: Uint8Array,
  options: {
    contentType: string;
    fileName: string;
    download?: boolean;
    request?: Request;
  },
): Response {
  const headers = corsHeadersFor(options.request?.headers.get("origin") ?? null);
  headers.set("content-type", options.contentType);
  headers.set("cache-control", "private, no-store");
  headers.set("x-content-type-options", "nosniff");
  headers.set("content-disposition", contentDisposition(options.fileName, options.download === true));
  headers.set("content-length", String(body.byteLength));
  return new Response(Buffer.from(body), { status: 200, headers });
}

export function contentDisposition(fileName: string, download = false): string {
  const disposition = download ? "attachment" : "inline";
  const ascii = fileName.replace(/[^\x20-\x7E]+/g, "_").replace(/["\\]/g, "_") || "artwork";
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export function appendSetCookie(response: Response, cookie: string): Response {
  const headers = new Headers(response.headers);
  headers.append("set-cookie", cookie);
  return new Response(response.body, { status: response.status, headers });
}
