const STUDIO_FILE = /^studio\/[A-Za-z0-9._-]+\.(png|webp|jpe?g)$/;

export default {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("只接受讀取。", { status: 405 });
    }
    const key = studioKey(new URL(request.url).pathname);
    if (!key) return new Response("找不到。", { status: 404 });
    const object = await env.MEDIA.get(key);
    if (!object) return new Response("找不到。", { status: 404 });
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("cache-control", "public, max-age=86400");
    headers.set("access-control-allow-origin", "*");
    if (!headers.has("content-type")) headers.set("content-type", contentType(key));
    return new Response(request.method === "HEAD" ? null : object.body, { headers });
  },
};

function studioKey(pathname) {
  let key = "";
  try {
    key = decodeURIComponent(pathname).replace(/^\/+/, "");
  } catch {
    return null;
  }
  if (key.includes("..") || key.includes("\\") || key.includes("//")) return null;
  if (!STUDIO_FILE.test(key)) return null;
  if (key.startsWith("orders/")) return null;
  return key;
}

function contentType(key) {
  if (key.endsWith(".png")) return "image/png";
  if (key.endsWith(".webp")) return "image/webp";
  if (key.endsWith(".jpg") || key.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
}
