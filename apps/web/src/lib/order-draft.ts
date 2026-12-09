import { INK_COLORS, type InkColorId } from "@/lib/ink-colors";
import { ORDERABLE_PAPER_SIZES, type OrderablePaperSize } from "@/lib/types";
import type { CheckoutMethod } from "@/lib/payme";
import { validateUploadRequest } from "@/lib/upload-validation";

const DATABASE = "risograph-local-drafts";
const STORE = "drafts";
const POINTER = "risograph-order-draft";
export const DRAFT_LIFETIME_MS = 60 * 60 * 1000;

export type OrderDraft = {
  version: 1;
  savedAt: number;
  paperSize: OrderablePaperSize;
  customWidth: string;
  customHeight: string;
  selectedColors: InkColorId[];
  copyQuantity: number;
  method: CheckoutMethod;
  file: { bytes: Blob; name: string; lastModified: number } | null;
};

// Browser storage is untrusted; restore input only, never prices or payment state.
export function parseOrderDraft(value: unknown, now = Date.now()): OrderDraft | null {
  if (!value || typeof value !== "object") return null;
  const d = value as Partial<OrderDraft>;
  if (d.version !== 1 || typeof d.savedAt !== "number" || !Number.isFinite(d.savedAt) ||
      d.savedAt > now || now - d.savedAt >= DRAFT_LIFETIME_MS ||
      !ORDERABLE_PAPER_SIZES.includes(d.paperSize as OrderablePaperSize) ||
      typeof d.customWidth !== "string" || d.customWidth.length > 20 ||
      typeof d.customHeight !== "string" || d.customHeight.length > 20 ||
      !Array.isArray(d.selectedColors) || d.selectedColors.length > 3 ||
      new Set(d.selectedColors).size !== d.selectedColors.length ||
      !d.selectedColors.every((id) => INK_COLORS.some((color) => color.id === id)) ||
      ![10, 50, 100].includes(d.copyQuantity as number) ||
      (d.method !== "stripe" && d.method !== "payme")) return null;
  if (d.file !== null) {
    if (!d.file || !(d.file.bytes instanceof Blob) || typeof d.file.name !== "string" ||
        typeof d.file.lastModified !== "number" || !Number.isFinite(d.file.lastModified) ||
        !validateUploadRequest({ fileName: d.file.name, contentType: d.file.bytes.type, sizeBytes: d.file.bytes.size }).ok) return null;
  }
  return {
    version: 1, savedAt: d.savedAt, paperSize: d.paperSize!, customWidth: d.customWidth,
    customHeight: d.customHeight, selectedColors: [...d.selectedColors],
    copyQuantity: d.copyQuantity!, method: d.method, file: d.file,
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("無法開啟本機草稿儲存空間。"));
    request.onblocked = () => reject(new Error("本機草稿儲存空間正被使用。"));
  });
}

async function transaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(new Error("本機草稿讀寫失敗。"));
    });
  } finally { db.close(); }
}

export async function saveOrderDraft(input: Omit<OrderDraft, "version" | "savedAt" | "file"> & { file: File | null }): Promise<void> {
  const draft: OrderDraft = {
    ...input, version: 1, savedAt: Date.now(),
    file: input.file ? { bytes: input.file, name: input.file.name, lastModified: input.file.lastModified } : null,
  };
  if (!parseOrderDraft(draft)) throw new Error("無法暫存目前的印單。");
  const key = sessionStorage.getItem(POINTER) ?? crypto.randomUUID();
  // Test tab-scoped storage before writing a potentially large file.
  sessionStorage.setItem(POINTER, key);
  try {
    await transaction("readwrite", (store) => {
      const cursor = store.openCursor();
      cursor.onsuccess = () => {
        const entry = cursor.result;
        if (!entry) return;
        if (!parseOrderDraft(entry.value)) entry.delete();
        entry.continue();
      };
      return store.put(draft, key);
    });
  } catch (error) {
    // A failed overwrite must never revive a previously saved set of specs.
    sessionStorage.removeItem(POINTER);
    throw error;
  }
}

export async function loadOrderDraft(): Promise<OrderDraft | null> {
  const key = sessionStorage.getItem(POINTER);
  if (!key) return null;
  const value = await transaction("readonly", (store) => store.get(key));
  if (!value) { sessionStorage.removeItem(POINTER); return null; }
  const draft = parseOrderDraft(value);
  if (!draft) { await clearOrderDraft(); throw new Error("草稿已過期或無法恢復，請重新選擇規格與稿件。"); }
  return draft;
}

export async function clearOrderDraft(): Promise<void> {
  const key = sessionStorage.getItem(POINTER);
  if (!key) return;
  await transaction("readwrite", (store) => store.delete(key));
  sessionStorage.removeItem(POINTER);
}
