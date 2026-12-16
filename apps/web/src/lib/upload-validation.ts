export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const MAX_UPLOAD_ERROR = "檔案不可超過 20 MB。";

export type UploadKind = "artwork" | "proof";

const ARTWORK_TYPES: Record<string, readonly string[]> = {
  "application/pdf": ["pdf"],
  "application/postscript": ["ai"],
  "application/illustrator": ["ai"],
  "application/vnd.adobe.illustrator": ["ai"],
};

const PROOF_TYPES: Record<string, readonly string[]> = {
  "image/png": ["png"],
  "image/jpeg": ["jpg", "jpeg"],
};

const AI_CONTENT_TYPES = new Set([
  "",
  "application/octet-stream",
  "application/zip",
  "application/pdf",
  "application/postscript",
  "application/illustrator",
  "application/vnd.adobe.illustrator",
]);

export type UploadValidation =
  | { ok: true; contentType: string; safeFileName: string }
  | { ok: false; error: string };

function typeTable(kind: UploadKind): Record<string, readonly string[]> {
  return kind === "proof" ? PROOF_TYPES : ARTWORK_TYPES;
}

function resolveContentType(kind: UploadKind, contentType: string, extension: string): string | null {
  const raw = contentType.toLowerCase().split(";")[0]?.trim() ?? "";
  if (kind === "artwork" && extension === "ai") {
    if (!AI_CONTENT_TYPES.has(raw)) return null;
    return raw === "application/pdf" ? "application/pdf" : "application/illustrator";
  }
  const allowed = typeTable(kind)[raw];
  if (!allowed || !allowed.includes(extension)) return null;
  return raw;
}

function kindError(kind: UploadKind): string {
  return kind === "proof"
    ? "完稿預覽只接受 PNG 或 JPG。"
    : "分色稿只接受 PDF 或 Adobe Illustrator（.ai），請按專色分層。";
}

function extensionError(kind: UploadKind): string {
  return kind === "proof"
    ? "副檔名必須與檔案類型相符（png、jpg）。"
    : "副檔名必須與檔案類型相符（pdf、ai）。";
}

export function validateUploadRequest(
  input: {
    fileName: unknown;
    contentType: unknown;
    sizeBytes: unknown;
  },
  kind: UploadKind = "artwork",
): UploadValidation {
  if (typeof input.fileName !== "string" || input.fileName.trim() === "") {
    return { ok: false, error: "請提供檔名。" };
  }
  if (typeof input.contentType !== "string") {
    return { ok: false, error: "請提供檔案類型。" };
  }
  if (typeof input.sizeBytes !== "number" || !Number.isInteger(input.sizeBytes) || input.sizeBytes <= 0) {
    return { ok: false, error: "檔案大小不正確。" };
  }
  if (input.sizeBytes > MAX_UPLOAD_BYTES) {
    return { ok: false, error: MAX_UPLOAD_ERROR };
  }

  const baseName = input.fileName.replace(/\\/g, "/").split("/").pop() ?? "";
  if (baseName === "" || baseName.includes("..") || baseName.startsWith(".")) {
    return { ok: false, error: "檔名不正確。" };
  }
  const dot = baseName.lastIndexOf(".");
  const extension = dot >= 0 ? baseName.slice(dot + 1).toLowerCase() : "";
  const contentType = resolveContentType(kind, input.contentType, extension);
  if (!contentType) {
    const raw = input.contentType.toLowerCase().split(";")[0]?.trim() ?? "";
    return { ok: false, error: typeTable(kind)[raw] ? extensionError(kind) : kindError(kind) };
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
    safeFileName: `${safeStem || (kind === "proof" ? "proof" : "artwork")}.${extension}`,
  };
}

const USER_ID_PATTERN = /^[a-zA-Z0-9-]+$/;

export function buildObjectKey(userId: string, safeFileName: string, objectId: string): string {
  if (!USER_ID_PATTERN.test(userId) || !USER_ID_PATTERN.test(objectId)) {
    throw new Error("Object key parts must be plain ids.");
  }
  return `orders/${userId}/${objectId}-${safeFileName}`;
}

/** Browsers reject fetch headers that contain characters outside ISO-8859-1. */
export function encodeObjectKeyHeader(objectKey: string): string {
  return encodeURIComponent(objectKey);
}

export function decodeObjectKeyHeader(value: string | null): string | null {
  if (!value) return null;
  if (value.startsWith("orders/")) return value;
  try {
    const decoded = decodeURIComponent(value);
    return decoded.startsWith("orders/") ? decoded : null;
  } catch {
    return null;
  }
}

export function uploadUrlFor(path: "/api/uploads" | "/api/uploads/demo", objectKey: string): string {
  return `${path}?objectKey=${encodeObjectKeyHeader(objectKey)}`;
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
    case "ai":
      return "application/illustrator";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    default:
      return null;
  }
}

export function contentTypeForUpload(file: { name: string; type: string }, kind: UploadKind = "artwork"): string {
  const fromName = contentTypeFromFileName(file.name);
  const fromBrowser = file.type.toLowerCase().split(";")[0]?.trim() ?? "";
  if (fromName === "application/pdf" || fromName === "image/png" || fromName === "image/jpeg") return fromName;
  if (fromName === "application/illustrator") {
    return fromBrowser === "application/pdf" ? "application/pdf" : "application/illustrator";
  }
  if (fromBrowser) return fromBrowser;
  return kind === "artwork" ? "application/illustrator" : "image/png";
}

const GENERIC_UPLOAD_TYPES = new Set([
  "",
  "application/octet-stream",
  "application/x-download",
  "application/binary",
  "binary/octet-stream",
]);

export function storedUploadContentType(objectKey: string, declared: string): string | null {
  const inferred = contentTypeFromFileName(objectKey);
  if (!inferred) return null;
  const type = declared.toLowerCase().split(";")[0]?.trim() ?? "";
  if (GENERIC_UPLOAD_TYPES.has(type) || type === inferred) return inferred;
  if (
    inferred === "application/illustrator" &&
    (type === "application/pdf" || type === "application/postscript" || type === "application/vnd.adobe.illustrator")
  ) {
    return inferred;
  }
  return null;
}

export function isUploadKind(value: unknown): value is UploadKind {
  return value === "artwork" || value === "proof";
}
