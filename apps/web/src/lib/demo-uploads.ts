import fs from "node:fs/promises";
import path from "node:path";

import { contentTypeFromFileName, MAX_UPLOAD_BYTES, objectKeyBelongsToUser } from "@/lib/upload-validation";

export function defaultDemoUploadsRoot(): string {
  return path.join(process.cwd(), ".data", "uploads");
}

export function resolveDemoUploadPath(objectKey: string, root = defaultDemoUploadsRoot()): string | null {
  if (
    objectKey.length === 0 ||
    objectKey.length > 400 ||
    objectKey.includes("\0") ||
    objectKey.includes("..") ||
    objectKey.includes("\\") ||
    objectKey.includes("//")
  ) {
    return null;
  }
  const parts = objectKey.split("/");
  if (parts.length !== 3 || parts[0] !== "orders" || parts.some((part) => part.length === 0)) {
    return null;
  }
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, ...parts);
  const relative = path.relative(resolvedRoot, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
  return resolved;
}

export async function saveDemoUpload(input: {
  objectKey: string;
  userId: string;
  contentType: string;
  bytes: Uint8Array;
  root?: string;
}): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  if (!objectKeyBelongsToUser(input.objectKey, input.userId)) {
    return { ok: false, error: "檔案路徑不屬於這位使用者。" };
  }
  const dest = resolveDemoUploadPath(input.objectKey, input.root);
  if (!dest) return { ok: false, error: "檔案路徑不正確。" };
  const type = input.contentType.toLowerCase().split(";")[0]?.trim() ?? "";
  const inferred = contentTypeFromFileName(input.objectKey);
  if (!inferred || inferred !== type) {
    return { ok: false, error: "只接受 PDF、PNG 或 JPG。" };
  }
  if (input.bytes.byteLength <= 0 || input.bytes.byteLength > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "檔案大小不正確。" };
  }
  await fs.mkdir(path.dirname(dest), { recursive: true });
  await fs.writeFile(dest, input.bytes);
  return { ok: true, path: dest };
}

export async function readDemoUpload(
  objectKey: string,
  root = defaultDemoUploadsRoot(),
): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  const dest = resolveDemoUploadPath(objectKey, root);
  const contentType = contentTypeFromFileName(objectKey);
  if (!dest || !contentType) return null;
  try {
    const bytes = await fs.readFile(dest);
    if (bytes.byteLength <= 0) return null;
    return { bytes, contentType };
  } catch {
    return null;
  }
}

export async function hasDemoUpload(objectKey: string, root = defaultDemoUploadsRoot()): Promise<boolean> {
  return (await readDemoUpload(objectKey, root)) != null;
}
