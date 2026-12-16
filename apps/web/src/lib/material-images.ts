import { getObject, isDocumentsBucketBound, putObject } from "./r2";
import { materials, type Photos } from "./materials";

const indexKey = "materials/v1/published.json";
export const validId = (id: string) => materials.some(item => item.id === id);
export const photoKey = (id: string, version: string) => "materials/v1/" + id + "/" + version;

export async function published() {
  const photos: Photos = {};
  if (!isDocumentsBucketBound()) return photos;
  const index = await getObject(indexKey, { strict: true });
  if (!index.ok) return photos;
  const data = JSON.parse(new TextDecoder().decode(index.bytes));
  for (const { id } of materials) {
    const item = data[id];
    if (typeof item?.version !== "string" || !/^[a-f0-9-]{36}$/.test(item.version)
      || typeof item.alt !== "string" || !item.alt.trim()) continue;
    photos[id] = { src: "/api/materials?id=" + id + "&v=" + item.version, alt: item.alt.slice(0, 120) };
  }
  return photos;
}

export async function publish(id: string, file: File | null, alt: string) {
  if (!validId(id) || !isDocumentsBucketBound()) throw new Error("Unavailable");
  const photos = await published();
  const index = Object.fromEntries(Object.entries(photos).map(([key, value]) =>
    [key, { version: value.src.split("&v=")[1], alt: value.alt }]));
  if (file) {
    if (!alt.trim() || alt.length > 120 || !file.size || file.size > 3 * 1024 * 1024) return false;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? "image/jpeg"
      : [137,80,78,71,13,10,26,10].every((n,i) => bytes[i] === n) ? "image/png" : null;
    if (!type || file.type !== type) return false;
    const version = crypto.randomUUID();
    const saved = await putObject({ objectKey: photoKey(id, version), bytes, contentType: type });
    if (!saved.ok) throw new Error("Upload failed");
    index[id] = { version, alt: alt.trim() };
  } else delete index[id];
  const saved = await putObject({ objectKey: indexKey, bytes: new TextEncoder().encode(JSON.stringify(index)), contentType: "application/json" });
  if (!saved.ok) throw new Error("Publish failed");
  return true;
}
