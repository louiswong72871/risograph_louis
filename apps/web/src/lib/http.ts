import { corsHeadersFor } from "@/lib/cors";

export function json(data: unknown, status = 200, request?: Request): Response {
  const headers = corsHeadersFor(request?.headers.get("origin") ?? null);
  return Response.json(data, { status, headers });
}
