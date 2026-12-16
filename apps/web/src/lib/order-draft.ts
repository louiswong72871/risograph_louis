import { parseFulfillmentMethod, type FulfillmentMethod } from "@/lib/fulfill-choice";
import { isInkColorId, type InkColorId } from "@/lib/ink-colors";
import { ORDERABLE_PAPER_SIZES, type OrderablePaperSize } from "@/lib/types";
import { contentTypeForUpload, validateUploadRequest } from "@/lib/upload-validation";

const DATABASE = "risograph-local-drafts";
const STORE = "drafts";
const POINTER = "risograph-order-draft";
export const DRAFT_LIFETIME_MS = 60 * 60 * 1000;

type CopyQuantity = 10 | 50 | 100;
const GENERIC_BLOB_TYPES = new Set([
  "",
  "application/octet-stream",
  "application/x-download",
  "application/binary",
  "binary/octet-stream",
]);

export type OrderDraftFile = {
  bytes: Blob;
  name: string;
  lastModified: number;
  contentType: string;
};

export type OrderDraftPhase = "specs" | "account";

export type OrderDraft = {
  version: 2;
  savedAt: number;
  paperSize: OrderablePaperSize;
  customWidth: string;
  customHeight: string;
  inkColorCount: 1 | 2 | 3;
  selectedColors: InkColorId[];
  copyQuantity: CopyQuantity;
  fulfillmentMethod: FulfillmentMethod | null;
  fulfillAddress: string;
  fulfillAtLocal: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  orderId: string | null;
  orderRecordKey: string;
  phase: OrderDraftPhase;
  artwork: Partial<Record<InkColorId, OrderDraftFile>>;
};

export type OrderDraftInput = {
  paperSize: OrderablePaperSize;
  customWidth: string;
  customHeight: string;
  inkColorCount: 1 | 2 | 3;
  selectedColors: readonly InkColorId[];
  copyQuantity: CopyQuantity;
  fulfillmentMethod: FulfillmentMethod | null;
  fulfillAddress: string;
  fulfillAtLocal: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  orderId: string | null;
  orderRecordKey: string;
  phase: OrderDraftPhase;
  artwork: Partial<Record<InkColorId, File | null>>;
};

export type ParsedOrderDraft = {
  draft: OrderDraft;
  artworkDropped: boolean;
};

export function orderDraftHasChoices(input: OrderDraftInput): boolean {
  const artworkPresent = Object.values(input.artwork).some((file) => file instanceof File);
  return input.phase === "account"
    || input.paperSize !== "A4"
    || input.inkColorCount !== 2
    || input.selectedColors.length > 0
    || input.copyQuantity !== 50
    || input.fulfillmentMethod !== null
    || input.fulfillAddress.trim() !== ""
    || input.fulfillAtLocal !== ""
    || input.guestName.trim() !== ""
    || input.guestEmail.trim() !== ""
    || input.guestPhone.trim() !== ""
    || artworkPresent;
}

// Browser storage is untrusted. Restore the customer's choices only, never prices or payment state.
export function parseOrderDraft(value: unknown, now = Date.now()): ParsedOrderDraft | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Partial<OrderDraft>;
  if (record.version !== 2 || !isSavedAt(record.savedAt, now)) return null;
  if (!isOrderablePaper(record.paperSize)) return null;
  if (typeof record.customWidth !== "string" || record.customWidth.length > 20) return null;
  if (typeof record.customHeight !== "string" || record.customHeight.length > 20) return null;
  if (record.inkColorCount !== 1 && record.inkColorCount !== 2 && record.inkColorCount !== 3) return null;
  const selectedColors = parseSelectedColors(record.selectedColors, record.inkColorCount);
  if (!selectedColors) return null;
  if (!isCopyQuantity(record.copyQuantity)) return null;
  const fulfillmentMethod = parseStoredFulfillment(record.fulfillmentMethod);
  if (fulfillmentMethod === undefined) return null;
  if (typeof record.fulfillAddress !== "string" || record.fulfillAddress.length > 300) return null;
  if (!isFulfillAtLocal(record.fulfillAtLocal)) return null;
  const guestName = optionalContact(record.guestName, 80);
  const guestEmail = optionalContact(record.guestEmail, 200);
  const guestPhone = optionalContact(record.guestPhone, 40);
  if (guestName === null || guestEmail === null || guestPhone === null) return null;
  const orderId = optionalOrderId(record.orderId);
  const orderRecordKey = optionalContact(record.orderRecordKey, 2000);
  if (orderId === undefined || orderRecordKey === null) return null;
  if (orderId && !orderRecordKey) return null;
  if (!isDraftPhase(record.phase)) return null;
  const artwork = parseArtwork(record.artwork, selectedColors);
  if (!artwork) return null;
  return {
    draft: {
      version: 2,
      savedAt: record.savedAt,
      paperSize: record.paperSize,
      customWidth: record.customWidth,
      customHeight: record.customHeight,
      inkColorCount: record.inkColorCount,
      selectedColors,
      copyQuantity: record.copyQuantity,
      fulfillmentMethod,
      fulfillAddress: record.fulfillAddress,
      fulfillAtLocal: record.fulfillAtLocal,
      guestName,
      guestEmail,
      guestPhone,
      orderId,
      orderRecordKey,
      phase: record.phase,
      artwork: artwork.files,
    },
    artworkDropped: artwork.dropped,
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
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
      tx.onerror = () => reject(new Error("本機草稿讀寫失敗。"));
      tx.onabort = () => reject(new Error("本機草稿讀寫失敗。"));
    });
  } finally {
    db.close();
  }
}

export async function saveOrderDraft(input: OrderDraftInput): Promise<void> {
  const artwork: OrderDraft["artwork"] = {};
  for (const id of input.selectedColors) {
    const file = input.artwork[id];
    if (!file) continue;
    artwork[id] = {
      bytes: file,
      name: file.name,
      lastModified: file.lastModified,
      contentType: contentTypeForUpload(file, "artwork"),
    };
  }
  const draft: OrderDraft = {
    version: 2,
    savedAt: Date.now(),
    paperSize: input.paperSize,
    customWidth: input.customWidth,
    customHeight: input.customHeight,
    inkColorCount: input.inkColorCount,
    selectedColors: [...input.selectedColors],
    copyQuantity: input.copyQuantity,
    fulfillmentMethod: input.fulfillmentMethod,
    fulfillAddress: input.fulfillAddress,
    fulfillAtLocal: input.fulfillAtLocal,
    guestName: input.guestName,
    guestEmail: input.guestEmail,
    guestPhone: input.guestPhone,
    orderId: input.orderId,
    orderRecordKey: input.orderRecordKey,
    phase: input.phase,
    artwork,
  };
  if (!parseOrderDraft(draft)) throw new Error("無法暫存目前的印單。");
  const key = readPointer() ?? crypto.randomUUID();
  writePointer(key);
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
    removePointer();
    throw error;
  }
}

export async function loadOrderDraft(): Promise<ParsedOrderDraft | null> {
  const key = readPointer();
  if (!key) return null;
  const value = await transaction("readonly", (store) => store.get(key));
  if (!value) {
    removePointer();
    return null;
  }
  const parsed = parseOrderDraft(value);
  if (!parsed) {
    await clearOrderDraft();
    throw new Error("草稿已過期或無法恢復，請重新選擇規格與稿件。");
  }
  return parsed;
}

export async function clearOrderDraft(): Promise<void> {
  const key = readPointer();
  removePointer();
  if (!key) return;
  await transaction("readwrite", (store) => store.delete(key));
}

function readPointer(): string | null {
  try {
    return localStorage.getItem(POINTER);
  } catch {
    return null;
  }
}

function writePointer(key: string) {
  localStorage.setItem(POINTER, key);
}

function removePointer() {
  try {
    localStorage.removeItem(POINTER);
  } catch {
    // The IndexedDB record is removed by key when the pointer can still be read.
  }
}

function isSavedAt(value: unknown, now: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value <= now && now - value < DRAFT_LIFETIME_MS;
}

function isOrderablePaper(value: unknown): value is OrderablePaperSize {
  return typeof value === "string" && (ORDERABLE_PAPER_SIZES as readonly string[]).includes(value);
}

function isCopyQuantity(value: unknown): value is CopyQuantity {
  return value === 10 || value === 50 || value === 100;
}

function optionalOrderId(value: unknown): string | null | undefined {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !/^[0-9a-f-]{36}$/i.test(value)) return undefined;
  return value;
}

function optionalContact(value: unknown, max: number): string | null {
  if (value == null) return "";
  if (typeof value !== "string" || value.length > max) return null;
  return value;
}

function isDraftPhase(value: unknown): value is OrderDraftPhase {
  switch (value) {
    case "specs":
    case "account":
      return true;
    default:
      return false;
  }
}

function isFulfillAtLocal(value: unknown): value is string {
  return typeof value === "string" && (value === "" || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value));
}

function parseSelectedColors(value: unknown, inkColorCount: 1 | 2 | 3): InkColorId[] | null {
  if (!Array.isArray(value) || value.length > inkColorCount) return null;
  const colors: InkColorId[] = [];
  for (const id of value) {
    if (!isInkColorId(id) || colors.includes(id)) return null;
    colors.push(id);
  }
  return colors;
}

function parseStoredFulfillment(value: unknown): FulfillmentMethod | null | undefined {
  if (value === null) return null;
  return parseFulfillmentMethod(value) ?? undefined;
}

function parseArtwork(
  value: unknown,
  selectedColors: readonly InkColorId[],
): { files: OrderDraft["artwork"]; dropped: boolean } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Partial<Record<InkColorId, unknown>>;
  const files: OrderDraft["artwork"] = {};
  let dropped = false;
  for (const id of selectedColors) {
    if (!Object.prototype.hasOwnProperty.call(record, id)) continue;
    const file = parseDraftFile(record[id]);
    if (!file) {
      dropped = true;
      continue;
    }
    files[id] = file;
  }
  return { files, dropped };
}

function parseDraftFile(value: unknown): OrderDraftFile | null {
  if (!value || typeof value !== "object") return null;
  const file = value as Partial<OrderDraftFile>;
  if (!(file.bytes instanceof Blob) || typeof file.name !== "string" || typeof file.contentType !== "string") return null;
  if (typeof file.lastModified !== "number" || !Number.isFinite(file.lastModified)) return null;
  if (!blobTypeAgrees(file.bytes.type, file.contentType)) return null;
  const upload = validateUploadRequest({
    fileName: file.name,
    contentType: file.contentType,
    sizeBytes: file.bytes.size,
  });
  if (!upload.ok) return null;
  return {
    bytes: file.bytes,
    name: file.name,
    lastModified: file.lastModified,
    contentType: upload.contentType,
  };
}

function blobTypeAgrees(blobType: string, contentType: string): boolean {
  const type = blobType.toLowerCase().split(";")[0]?.trim() ?? "";
  if (GENERIC_BLOB_TYPES.has(type) || type === contentType) return true;
  return contentType === "application/illustrator"
    && (type === "application/pdf" || type === "application/postscript" || type === "application/vnd.adobe.illustrator");
}
