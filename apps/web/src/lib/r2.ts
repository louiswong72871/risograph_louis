import { readDocumentsBucket } from "@/lib/r2-env";
import { contentTypeFromFileName, MAX_UPLOAD_BYTES } from "@/lib/upload-validation";
import type { DocumentsBucket } from "@/types/cloudflare-workers";

let bucketOverride: DocumentsBucket | null | undefined;

export function setDocumentsBucketForTests(bucket: DocumentsBucket | null | undefined): void {
  bucketOverride = bucket;
}

export function getDocumentsBucket(): DocumentsBucket | null {
  if (bucketOverride !== undefined) return bucketOverride;
  return readDocumentsBucket();
}

export function isDocumentsBucketBound(): boolean {
  return getDocumentsBucket() != null;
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
  if (!bucket) return { ok: false, error: missingConfig() };
  if (input.bytes.byteLength <= 0 || input.bytes.byteLength > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "上傳的檔案大小不符合限制（最大 20 MB）。" };
  }
  try {
    await bucket.put(input.objectKey, input.bytes, {
      httpMetadata: { contentType: input.contentType },
    });
    return { ok: true };
  } catch {
    return { ok: false, error: "無法把檔案存進 R2。" };
  }
}

export async function assertUploadedObject(input: {
  objectKey: string;
  contentType: string;
  sizeBytes: number;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const bucket = getDocumentsBucket();
  if (!bucket) {
    return { ok: false, error: "Cloudflare R2 尚未設定，無法確認檔案。" };
  }
  try {
    const head = await bucket.head(input.objectKey);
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
    return { ok: false, error: "在 R2 找不到這個檔案。請先完成上傳再建立訂單。" };
  }
}

export async function getObject(
  objectKey: string,
): Promise<{ ok: true; bytes: Uint8Array; contentType: string } | { ok: false }> {
  const bucket = getDocumentsBucket();
  if (!bucket) {
    throw new Error("R2 is not configured.");
  }
  try {
    const object = await bucket.get(objectKey);
    if (!object) return { ok: false };
    const bytes = new Uint8Array(await object.arrayBuffer());
    if (bytes.byteLength <= 0) return { ok: false };
    const contentType =
      normalizeContentType(object.httpMetadata?.contentType) ||
      contentTypeFromFileName(objectKey) ||
      "application/octet-stream";
    return { ok: true, bytes, contentType };
  } catch {
    return { ok: false };
  }
}
