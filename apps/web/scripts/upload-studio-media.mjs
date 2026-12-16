import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(here, "..");
const studioDir = path.join(webRoot, "public", "studio");
const allowed = /^[A-Za-z0-9._-]+\.(png|webp|jpe?g)$/;

const env = await readEnv(path.join(webRoot, ".env.local"));
const accountId = required(env, "R2_ACCOUNT_ID");
const bucket = required(env, "R2_BUCKET");
const client = new S3Client({
  region: "auto",
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: required(env, "R2_ACCESS_KEY_ID"),
    secretAccessKey: required(env, "R2_SECRET_ACCESS_KEY"),
  },
});

const names = (await readdir(studioDir)).filter((name) => allowed.test(name)).sort();
if (names.length === 0) {
  console.log("public/studio 沒有 png、webp 或 jpg。");
  process.exit(0);
}

for (const name of names) {
  const body = await readFile(path.join(studioDir, name));
  const key = `studio/${name}`;
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType(name),
      CacheControl: "public, max-age=86400",
    }),
  );
  console.log(key);
}

function contentType(name) {
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
}

function required(values, key) {
  const value = values[key]?.trim();
  if (!value) throw new Error(`${key} 尚未設定。`);
  return value;
}

async function readEnv(file) {
  const text = await readFile(file, "utf8");
  const values = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    values[trimmed.slice(0, index)] = trimmed.slice(index + 1);
  }
  return values;
}
