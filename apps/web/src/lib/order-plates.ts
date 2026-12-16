import { isInkColorId, type InkColorId } from "@/lib/ink-colors";
import type { Order, OrderInkPlate } from "@/lib/types";
import { validateUploadRequest } from "@/lib/upload-validation";

export type OrderPlateInput = {
  colorId: InkColorId;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  objectKey: string;
  safeFileName: string;
};

export type ParsedOrderArtwork = {
  mode: "plates" | "legacy";
  plates: OrderPlateInput[];
  primary: OrderPlateInput;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function parsePlateRecord(
  value: unknown,
): { ok: true; value: OrderPlateInput } | { ok: false; error: string } {
  const record = asRecord(value);
  if (!record) return { ok: false, error: "請為每個專色上傳稿件（PDF 或 AI）。" };
  if (!isInkColorId(record.colorId)) return { ok: false, error: "墨色不在提供的八色之內。" };
  const upload = validateUploadRequest({
    fileName: record.fileName,
    contentType: record.contentType,
    sizeBytes: record.sizeBytes,
  });
  if (!upload.ok) return upload;
  if (typeof record.objectKey !== "string" || record.objectKey.trim() === "") {
    return { ok: false, error: "檔案路徑不屬於這位使用者。" };
  }
  if (!record.objectKey.endsWith(upload.safeFileName)) {
    return { ok: false, error: "檔案路徑與檔名不符。" };
  }
  return {
    ok: true,
    value: {
      colorId: record.colorId,
      fileName: typeof record.fileName === "string" ? record.fileName : upload.safeFileName,
      contentType: upload.contentType,
      sizeBytes: Number(record.sizeBytes),
      objectKey: record.objectKey,
      safeFileName: upload.safeFileName,
    },
  };
}

/**
 * Web and Expo multi-plate create send `plates` (one file per selected color).
 * Older clients omit `plates` and send a single objectKey; that remains accepted
 * and is stored as the first plate only.
 */
export function parseOrderArtwork(input: {
  inkColorIds: readonly InkColorId[];
  plates: unknown;
  fileName: unknown;
  contentType: unknown;
  sizeBytes: unknown;
  objectKey: unknown;
}): { ok: true; value: ParsedOrderArtwork } | { ok: false; error: string } {
  if (input.inkColorIds.length === 0) {
    return { ok: false, error: "請選擇墨色。" };
  }

  if (input.plates !== undefined && input.plates !== null) {
    if (!Array.isArray(input.plates)) {
      return { ok: false, error: "請為每個專色上傳稿件（PDF 或 AI）。" };
    }
    if (input.plates.length !== input.inkColorIds.length) {
      return { ok: false, error: "請為每個專色上傳稿件（PDF 或 AI）。" };
    }
    const byColor = new Map<InkColorId, OrderPlateInput>();
    for (const raw of input.plates) {
      const parsed = parsePlateRecord(raw);
      if (!parsed.ok) return parsed;
      if (byColor.has(parsed.value.colorId)) {
        return { ok: false, error: "同一墨色不能選兩次。" };
      }
      byColor.set(parsed.value.colorId, parsed.value);
    }
    const plates: OrderPlateInput[] = [];
    for (const colorId of input.inkColorIds) {
      const plate = byColor.get(colorId);
      if (!plate) return { ok: false, error: "請為每個專色上傳稿件（PDF 或 AI）。" };
      plates.push(plate);
    }
    if (byColor.size !== input.inkColorIds.length) {
      return { ok: false, error: "請為每個專色上傳稿件（PDF 或 AI）。" };
    }
    const primary = plates[0];
    if (!primary) return { ok: false, error: "請為每個專色上傳稿件（PDF 或 AI）。" };
    return { ok: true, value: { mode: "plates", plates, primary } };
  }

  const upload = validateUploadRequest({
    fileName: input.fileName,
    contentType: input.contentType,
    sizeBytes: input.sizeBytes,
  });
  if (!upload.ok) return upload;
  if (typeof input.objectKey !== "string" || input.objectKey.trim() === "") {
    return { ok: false, error: "檔案路徑不屬於這位使用者。" };
  }
  if (!input.objectKey.endsWith(upload.safeFileName)) {
    return { ok: false, error: "檔案路徑與檔名不符。" };
  }
  const firstColor = input.inkColorIds[0];
  if (!firstColor) return { ok: false, error: "請選擇墨色。" };
  const primary: OrderPlateInput = {
    colorId: firstColor,
    fileName: typeof input.fileName === "string" ? input.fileName : upload.safeFileName,
    contentType: upload.contentType,
    sizeBytes: Number(input.sizeBytes),
    objectKey: input.objectKey,
    safeFileName: upload.safeFileName,
  };
  return {
    ok: true,
    value: {
      mode: "legacy",
      plates: [primary],
      primary,
    },
  };
}

export function inkPlatesFromColors(
  colorIds: readonly InkColorId[],
  artwork: ParsedOrderArtwork,
): OrderInkPlate[] {
  return colorIds.map((colorId, index) => {
    const plate = artwork.plates.find((item) => item.colorId === colorId);
    return {
      colorId,
      position: index + 1,
      r2ObjectKey: plate?.objectKey ?? null,
      fileName: plate?.safeFileName ?? null,
    };
  });
}

export function normalizeInkPlates(value: unknown, colorIds: readonly InkColorId[]): OrderInkPlate[] {
  if (Array.isArray(value) && value.length > 0) {
    const plates: OrderInkPlate[] = [];
    for (const raw of value) {
      const record = asRecord(raw);
      if (!record || !isInkColorId(record.colorId)) continue;
      const position =
        typeof record.position === "number" && Number.isInteger(record.position) && record.position >= 1
          ? record.position
          : plates.length + 1;
      plates.push({
        colorId: record.colorId,
        position,
        r2ObjectKey: typeof record.r2ObjectKey === "string" ? record.r2ObjectKey : null,
        fileName: typeof record.fileName === "string" ? record.fileName : null,
      });
    }
    if (plates.length > 0) {
      return plates.sort((a, b) => a.position - b.position);
    }
  }
  return colorIds.map((colorId, index) => ({
    colorId,
    position: index + 1,
    r2ObjectKey: null,
    fileName: null,
  }));
}

export function plateForColor(order: Pick<Order, "inkPlates" | "r2ObjectKey" | "fileName" | "inkColorIds">, colorId?: string | null): {
  colorId: InkColorId | null;
  r2ObjectKey: string | null;
  fileName: string | null;
} | null {
  const plates = order.inkPlates ?? [];
  if (colorId) {
    if (!isInkColorId(colorId)) return null;
    const match = plates.find((plate) => plate.colorId === colorId);
    if (match) {
      return {
        colorId: match.colorId,
        r2ObjectKey: match.r2ObjectKey,
        fileName: match.fileName,
      };
    }
    if (order.inkColorIds[0] === colorId) {
      return {
        colorId,
        r2ObjectKey: order.r2ObjectKey,
        fileName: order.fileName,
      };
    }
    return null;
  }
  const first = plates.find((plate) => plate.r2ObjectKey || plate.fileName) ?? plates[0];
  if (first) {
    return {
      colorId: first.colorId,
      r2ObjectKey: first.r2ObjectKey ?? order.r2ObjectKey,
      fileName: first.fileName ?? order.fileName,
    };
  }
  if (order.r2ObjectKey || order.fileName) {
    return {
      colorId: order.inkColorIds[0] ?? null,
      r2ObjectKey: order.r2ObjectKey,
      fileName: order.fileName,
    };
  }
  return null;
}

export function contentPathForPlate(orderId: string, colorId?: InkColorId | null): string {
  const base = `/api/orders/${orderId}/file/content`;
  if (!colorId) return base;
  return `${base}?color=${encodeURIComponent(colorId)}`;
}
