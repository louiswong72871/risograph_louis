import { fileResponse, json } from "@/lib/http";
import { materials } from "@/lib/materials";
import { published, photoKey, validId } from "@/lib/material-images";
import { getObject } from "@/lib/r2";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const id = params.get("id");
  try {
    const photos = await published();
    if (id === null) {
      if (new URL(request.url).pathname === "/api/content") {
        for (const photo of Object.values(photos)) {
          photo.src = photo.src.replace("/api/materials?", "/api/content?section=materials&");
        }
      }
      const response = json({ materials, photos }, 200, request);
      response.headers.set("cache-control", "no-store");
      return response;
    }
    const version = params.get("v");
    if (validId(id) && version && photos[id]?.src === "/api/materials?id=" + id + "&v=" + version) {
      const image = await getObject(photoKey(id, version));
      if (image.ok && ["image/png", "image/jpeg"].includes(image.contentType)) {
        return fileResponse(image.bytes, { contentType: image.contentType, fileName: id + (image.contentType === "image/png" ? ".png" : ".jpg"), request });
      }
    }
    return new Response(null, { status: 404 });
  } catch {
    return json({ error: "未能讀取參考圖。" }, 503, request);
  }
}
