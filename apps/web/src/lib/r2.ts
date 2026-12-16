import { readDocumentsBucket } from "@/lib/r2-env";
import { contentTypeFromFileName, MAX_UPLOAD_BYTES } from "@/lib/upload-validation";
import type { DocumentsBucket } from "@/types/cloudflare-workers";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

let bucketOverride: DocumentsBucket | null | undefined;
let s3Client: S3Client | null = null;

function s3Config() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET?.trim();
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  return {
    bucket,
    endpoint: process.env.R2_ENDPOINT?.trim() || `https://${accountId}.r2.cloudflarestorage.com`,
    accessKeyId,
    secretAccessKey,
  };
}

export function r2S3ClientSettings(): {
  requestChecksumCalculation: "WHEN_REQUIRED";
  responseChecksumValidation: "WHEN_REQUIRED";
} {
  // SDK >= 3.729 adds CRC32 checksum headers on every PutObject. R2 rejects them.
  return {
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  };
}

function getS3Client(config: NonNullable<ReturnType<typeof s3Config>>): S3Client {
  s3Client ??= new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    ...r2S3ClientSettings(),
  });
  return s3Client;
}

export function setDocumentsBucketForTests(bucket: DocumentsBucket | null | undefined): void {
  bucketOverride = bucket;
}

export function getDocumentsBucket(): DocumentsBucket | null {
  if (bucketOverride !== undefined) return bucketOverride;
  return readDocumentsBucket();
}

export function isDocumentsBucketBound(): boolean {
  return getDocumentsBucket() != null || s3Config() != null;
}

function missingConfig(): string {
  return "Cloudflare R2 尚未設定，無法處理稿件。";
}

function normalizeContentType(value: string | null | undefined): string {
  return (value ?? "").toLowerCase().split(";")[0]?.trim() ?? "";
}

export async function putObject(input: {
  objectKey: string;
  contentType: string;
  bytes: Uint8Array;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const bucket = getDocumentsBucket();
  const config = s3Config();
  if (!bucket && !config) return { ok: false, error: missingConfig() };
  if (input.bytes.byteLength <= 0 || input.bytes.byteLength > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "上傳的檔案大小不符合限制（最大 20 MB）。" };
  }
  try {
    if (bucket) {
      await bucket.put(input.objectKey, input.bytes, { httpMetadata: { contentType: input.contentType } });
    } else if (config) {
      await getS3Client(config).send(new PutObjectCommand({
        Bucket: config.bucket, Key: input.objectKey, Body: input.bytes, ContentType: input.contentType,
      }));
    }
    return { ok: true };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown";
    console.error("r2 put failed", detail.slice(0, 300));
    return { ok: false, error: "無法把檔案存進 R2。" };
  }
}

export async function assertUploadedObject(input: {
  objectKey: string;
  contentType: string;
  sizeBytes: number;
}): Promise<{ ok: true } | { ok: false; error: string; unavailable?: boolean }> {
  const bucket = getDocumentsBucket();
  const config = s3Config();
  if (!bucket && !config) {
    return { ok: false, unavailable: true, error: "Cloudflare R2 尚未設定，無法確認檔案。" };
  }
  try {
    const head = bucket
      ? await bucket.head(input.objectKey)
      : await getS3Client(config!).send(new HeadObjectCommand({ Bucket: config!.bucket, Key: input.objectKey })).then((result) => ({
          size: result.ContentLength,
          httpMetadata: { contentType: result.ContentType },
        })).catch((error: unknown) => {
          if (typeof error === "object" && error !== null && "$metadata" in error
            && (error.$metadata as { httpStatusCode?: number } | undefined)?.httpStatusCode === 404) return null;
          throw error;
        });
    if (!head) {
      return { ok: false, error: "在 R2 找不到這個檔案。請先完成上傳再建立訂單。" };
    }
    const length = head.size ?? 0;
    const type = normalizeContentType(head.httpMetadata?.contentType);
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
    return { ok: false, unavailable: true, error: "暫時無法確認上傳的稿件，請稍後重試。" };
  }
}

export async function getObject(
  objectKey: string,
  options: { strict?: boolean } = {},
): Promise<{ ok: true; bytes: Uint8Array; contentType: string } | { ok: false }> {
  const bucket = getDocumentsBucket();
  const config = s3Config();
  if (!bucket && !config) {
    throw new Error("R2 is not configured.");
  }
  try {
    let bytes: Uint8Array;
    let storedContentType: string | undefined;
    if (bucket) {
      const object = await bucket.get(objectKey);
      if (!object) return { ok: false };
      bytes = new Uint8Array(await object.arrayBuffer());
      storedContentType = object.httpMetadata?.contentType;
    } else {
      const object = await getS3Client(config!).send(new GetObjectCommand({ Bucket: config!.bucket, Key: objectKey }));
      if (!object.Body) return { ok: false };
      bytes = new Uint8Array(await object.Body.transformToByteArray());
      storedContentType = object.ContentType;
    }
    if (bytes.byteLength <= 0) return { ok: false };
    const contentType =
      normalizeContentType(storedContentType) ||
      contentTypeFromFileName(objectKey) ||
      "application/octet-stream";
    return { ok: true, bytes, contentType };
  } catch (error) {
    if (options.strict && !(error instanceof Error && error.name === "NoSuchKey")) throw error;
    return { ok: false };
  }
}
