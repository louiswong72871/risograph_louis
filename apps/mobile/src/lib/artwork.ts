import { File, Paths } from "expo-file-system";
import { fetch } from "expo/fetch";
import * as Sharing from "expo-sharing";
import { validateUploadRequest } from "../../../web/src/lib/upload-validation";

import { api, apiUrl, requestAuthHeaders, resolveUploadUrl } from "@/lib/api";
import type { UploadedPlate } from "./pending-order";

export type Artwork = { uri: string; fileName: string; contentType: string; sizeBytes: number };

export function selectArtwork(asset: { uri: string; name: string; size?: number; mimeType?: string }): Artwork {
  const { uri, name: fileName } = asset;
  const sizeBytes = asset.size ?? new File(uri).size;
  const mime = asset.mimeType || "application/octet-stream";
  const contentType = /\.pdf$/i.test(fileName) && mime === "application/octet-stream" ? "application/pdf" : mime;
  const result = validateUploadRequest({ fileName, contentType, sizeBytes });
  if (!result.ok) throw new Error(result.error);
  return { uri, fileName, sizeBytes, contentType: result.contentType };
}

export async function uploadArtwork(colorId: string, artwork: Artwork, auth: Parameters<typeof requestAuthHeaders>[0], signal: AbortSignal): Promise<UploadedPlate> {
  const { uri, ...body } = artwork;
  const source = new File(uri);
  if (!source.exists || source.size !== body.sizeBytes) throw new Error("原稿已變更或無法讀取，請重新選擇檔案。");
  if (signal.aborted) throw new Error("已停止上傳。");
  const presign = await api<{ objectKey: string; uploadUrl: string | null; headers: Record<string, string> }>(
    "/api/uploads/presign", { ...auth, method: "POST", body },
  );
  if (signal.aborted) throw new Error("已停止上傳。");
  const target = resolveUploadUrl(presign.uploadUrl);
  if (!target) throw new Error("無法取得上傳網址，請重試。");
  const response = await fetch(target.url, {
    method: "PUT", body: source, signal,
    headers: { ...presign.headers, ...(target.attachAuth ? requestAuthHeaders(auth) : {}) },
  });
  if (!response.ok) {
    const payload: { error?: string } | null = await response.json().catch(() => null);
    throw new Error(payload?.error || "上傳失敗，請重試。");
  }
  return { ...body, colorId, objectKey: presign.objectKey };
}

function localArtworkName(orderId: string, fileName: string | null, contentType: string | null): string {
  const fromType =
    fileName?.toLowerCase().endsWith(".ai") || contentType === "application/illustrator"
      ? "ai"
      : contentType === "application/pdf"
      ? "pdf"
      : contentType === "image/png"
        ? "png"
        : contentType === "image/jpeg"
          ? "jpg"
          : null;
  const fromName = fileName?.toLowerCase().match(/\.(pdf|png|jpe?g)$/)?.[1] ?? null;
  const ext = fromType ?? (fromName === "jpeg" ? "jpg" : fromName) ?? "bin";
  const id = orderId.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 80) || "order";
  return `${id}.${ext}`;
}

export async function downloadArtworkFile(input: {
  orderId: string;
  contentPath: string;
  fileName: string | null;
  contentType: string | null;
  token?: string | null;
  demoRole?: "customer" | null;
  guestOrderToken?: string | null;
}): Promise<File> {
  const url = apiUrl(input.contentPath);
  if (!url) {
    throw new Error("服務暫時無法使用，請稍後再試。");
  }
  const destination = new File(Paths.cache, localArtworkName(input.orderId, input.fileName, input.contentType));
  return File.downloadFileAsync(url, destination, {
    headers: requestAuthHeaders({ token: input.token, demoRole: input.demoRole, guestOrderToken: input.guestOrderToken }),
    idempotent: true,
  });
}

export async function viewArtworkFile(file: File, contentType: string | null): Promise<void> {
  if (await File.canPreview(file)) {
    await File.preview(file, contentType ? { mimeType: contentType } : undefined);
    return;
  }
  await shareArtworkFile(file);
}

export async function shareArtworkFile(file: File): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("這個裝置無法分享或儲存檔案。");
  }
  await Sharing.shareAsync(file.uri);
}
