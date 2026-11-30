export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

const ALLOWED_TYPES: Record<string, readonly string[]> = {
  "application/pdf": ["pdf"],
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
};

export type UploadValidation =
  | { ok: true; contentType: string; safeFileName: string }
  | { ok: false; error: string };

export function validateUploadRequest(input: {
  fileName: unknown;
  contentType: unknown;
  sizeBytes: unknown;
}): UploadValidation {
  if (typeof input.fileName !== "string" || input.fileName.trim() === "") {
    return { ok: false, error: "請提供檔名。" };
  }
  if (typeof input.contentType !== "string") {
    return { ok: false, error: "請提供檔案類型。" };
  }
  const contentType = input.contentType.toLowerCase().split(";")[0]?.trim() ?? "";
  const extensions = ALLOWED_TYPES[contentType];
  if (!extensions) {
    return { ok: false, error: "只接受 PDF、PNG 或 JPG。" };
  }
  if (typeof input.sizeBytes !== "number" || !Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0) {
    return { ok: false, error: "檔案大小不正確。" };
  }
  if (input.sizeBytes > MAX_UPLOAD_BYTES) {
    return { ok: false, error: "檔案不可超過 20 MB。" };
  }

  const baseName = input.fileName.replace(/\\/g, "/").split("/").pop() ?? "";
  if (baseName === "" || baseName.includes("..") || baseName.startsWith(".")) {
    return { ok: false, error: "檔名不正確。" };
  }
  const dot = baseName.lastIndexOf(".");
  const extension = dot >= 0 ? baseName.slice(dot + 1).toLowerCase() : "";
  if (!extensions.includes(extension)) {
    return { ok: false, error: "副檔名必須與檔案類型相符（pdf、png、jpg）。" };
  }
  const stem = baseName.slice(0, dot);
  const safeStem = stem
    .normalize("NFKC")
    .replace(/[^a-zA-Z0-9._\-\u4e00-\u9fff]/g, "_")
    .replace(/_+/g, "_")
    .slice(0, 80);
  return {
    ok: true,
    contentType,
    safeFileName: `${safeStem || "artwork"}.${extension}`,
  };
}

const USER_ID_PATTERN = /^[a-zA-Z0-9-]+$/;

export function buildObjectKey(userId: string, safeFileName: string, objectId: string): string {
  if (!USER_ID_PATTERN.test(userId) || !USER_ID_PATTERN.test(objectId)) {
    throw new Error("Object key parts must be plain ids.");
  }
  return `orders/${userId}/${objectId}-${safeFileName}`;
}

export function objectKeyBelongsToUser(objectKey: string, userId: string): boolean {
  if (!USER_ID_PATTERN.test(userId)) return false;
  const prefix = `orders/${userId}/`;
  if (!objectKey.startsWith(prefix)) return false;
  if (objectKey.length > 400) return false;
  if (objectKey.includes("..") || objectKey.includes("\\") || objectKey.includes("//")) return false;
  const rest = objectKey.slice(prefix.length);
  return rest.length > 0 && !rest.includes("/");
}

export function contentTypeFromFileName(fileName: string | null | undefined): string | null {
  if (!fileName || fileName.trim() === "") return null;
  const base = fileName.replace(/\\/g, "/").split("/").pop()?.toLowerCase() ?? "";
  const dot = base.lastIndexOf(".");
  const extension = dot >= 0 ? base.slice(dot + 1) : "";
  switch (extension) {
    case "pdf":
      return "application/pdf";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    default:
      return null;
  }
}
