const STUDIO_FILE = /^[A-Za-z0-9._-]+\.(png|webp|jpe?g)$/;

export function studioImage(fileName: string): string {
  if (!STUDIO_FILE.test(fileName)) {
    throw new Error("工作室圖片檔名只能是英文、數字、底線，以及 png、webp、jpg。");
  }
  const path = `/studio/${fileName}`;
  const base = process.env.NEXT_PUBLIC_MEDIA_BASE_URL?.trim().replace(/\/$/, "") ?? "";
  return base ? `${base}${path}` : path;
}
