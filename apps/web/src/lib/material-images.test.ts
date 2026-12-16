import { afterEach, beforeEach, expect, it } from "vitest";
import { GET } from "@/app/api/materials/route";
import { publish, published } from "./material-images";
import { setDocumentsBucketForTests } from "./r2";

const files = new Map<string, { arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } }>();
const image = new File([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64")], "sample.png", { type: "image/png" });
const read = (path: string) => GET(new Request("http://localhost" + path));

beforeEach(() => {
  files.clear();
  setDocumentsBucketForTests({
    head: async () => null,
    get: async key => files.get(key) ?? null,
    put: async (key, bytes, options) => {
      const copy = new Uint8Array(bytes as Uint8Array);
      files.set(key, { arrayBuffer: async () => copy.buffer, httpMetadata: options?.httpMetadata });
    },
  });
});
afterEach(() => setDocumentsBucketForTests(undefined));

it("serves only display fields with no photos by default", async () => {
  const body = await (await read("/api/materials")).json();
  expect(body.photos).toEqual({});
  expect(body.materials).toHaveLength(13);
  expect(body.materials.find((m: { id: string }) => m.id === "black"))
    .toEqual({ kind: "ink", id: "black", name: "黑", hex: "#000000" });
});

it("publishes, replaces and withdraws a sample while preserving other entries", async () => {
  await publish("A4", image, "紙張");
  await publish("pink", image, "粉紅");
  const mobile = await (await read("/api/content?section=materials")).json();
  expect(mobile.photos.pink.src).toMatch(/^\/api\/content\?section=materials&/);
  expect((await read(mobile.photos.pink.src)).status).toBe(200);
  const first = (await published()).pink;
  expect((await read(first.src)).headers.get("content-type")).toBe("image/png");
  await publish("pink", image, "新版");
  const second = (await published()).pink;
  expect(second.alt).toBe("新版");
  expect((await read(first.src)).status).toBe(404);
  expect((await read(second.src)).status).toBe(200);
  await publish("pink", null, "");
  expect((await read(second.src)).status).toBe(404);
  expect(Object.keys(await published())).toEqual(["A4"]);
});

it("requires a description and supported image format", async () => {
  expect(await publish("black", image, " ")).toBe(false);
  expect(await publish("black", new File(["text"], "sample.png", { type: "image/png" }), "圖")).toBe(false);
  expect(files.size).toBe(0);
});
