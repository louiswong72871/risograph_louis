import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { apiUrl, requestAuthHeaders } from "@/lib/api";

function localArtworkName(orderId: string, fileName: string | null, contentType: string | null): string {
  const fromType =
    contentType === "application/pdf"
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
    throw new Error("尚未設定 EXPO_PUBLIC_API_URL。請填已部署的 Worker 網址，或本機開發時填電腦的區網 IP，不要用 localhost。");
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
