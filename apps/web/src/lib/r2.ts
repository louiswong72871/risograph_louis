import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { integrationStatus } from "@/lib/env";
import { contentTypeFromFileName, MAX_UPLOAD_BYTES } from "@/lib/upload-validation";

const UPLOAD_TTL_SECONDS = 120;
const DOWNLOAD_TTL_SECONDS = 60;

function client(): S3Client {
  const accountId = process.env.R2_ACCOUNT_ID ?? "";
  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
    },
  });
}

function bucket(): string {
  const name = process.env.R2_BUCKET;
  if (!name) throw new Error("R2 bucket is not configured.");
  return name;
}

export async function presignUpload(input: {
  objectKey: string;
  contentType: string;
}): Promise<{ uploadUrl: string; expiresIn: number }> {
  if (!integrationStatus().r2) {
    throw new Error("R2 is not configured.");
  }
  const command = new PutObjectCommand({
    Bucket: bucket(),
    Key: input.objectKey,
    ContentType: input.contentType,
  });
  const uploadUrl = await getSignedUrl(client(), command, { expiresIn: UPLOAD_TTL_SECONDS });
  return { uploadUrl, expiresIn: UPLOAD_TTL_SECONDS };
}

export async function presignDownload(objectKey: string): Promise<{ downloadUrl: string; expiresIn: number }> {
  if (!integrationStatus().r2) {
    throw new Error("R2 is not configured.");
  }
  const command = new GetObjectCommand({ Bucket: bucket(), Key: objectKey });
  const downloadUrl = await getSignedUrl(client(), command, { expiresIn: DOWNLOAD_TTL_SECONDS });
  return { downloadUrl, expiresIn: DOWNLOAD_TTL_SECONDS };
}

export async function assertUploadedObject(input: {
  objectKey: string;
  contentType: string;
  sizeBytes: number;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!integrationStatus().r2) {
    return { ok: false, error: "Cloudflare R2 尚未設定，無法確認檔案。" };
  }
  try {
    const head = await client().send(new HeadObjectCommand({ Bucket: bucket(), Key: input.objectKey }));
    const length = head.ContentLength ?? 0;
    const type = (head.ContentType ?? "").toLowerCase().split(";")[0]?.trim();
    if (length <= 0 || length > MAX_UPLOAD_BYTES) {
      return { ok: false, error: "上傳的檔案大小不符合限制（最大 20 MB）。" };
    }
    if (type !== input.contentType) {
      return { ok: false, error: "上傳的檔案類型與訂單不符。" };
    }
    if (length !== input.sizeBytes) {
      return { ok: false, error: "上傳的檔案大小與申報的大小不符。" };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "在 R2 找不到這個檔案。請先完成上傳再建立訂單。" };
  }
}

export async function getObject(
  objectKey: string,
): Promise<{ ok: true; bytes: Uint8Array; contentType: string } | { ok: false }> {
  if (!integrationStatus().r2) {
    throw new Error("R2 is not configured.");
  }
  try {
    const response = await client().send(new GetObjectCommand({ Bucket: bucket(), Key: objectKey }));
    if (!response.Body) return { ok: false };
    const bytes = await response.Body.transformToByteArray();
    if (bytes.byteLength <= 0) return { ok: false };
    const contentType =
      (response.ContentType ?? "").toLowerCase().split(";")[0]?.trim() ||
      contentTypeFromFileName(objectKey) ||
      "application/octet-stream";
    return { ok: true, bytes, contentType };
  } catch {
    return { ok: false };
  }
}

