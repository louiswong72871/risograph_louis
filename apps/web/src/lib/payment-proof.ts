import { randomUUID } from "node:crypto";
import { hasOrderAccess } from "@/lib/orders-service";
import { getOrderRepository, type OrderRepository } from "@/lib/orders-repo";
import { artworkOwnerId } from "@/lib/guest-order";
import { integrationStatus } from "@/lib/env";
import { readDemoUpload, saveDemoUpload } from "@/lib/demo-uploads";
import { getObject, isDocumentsBucketBound, putObject } from "@/lib/r2";
import { buildObjectKey, contentTypeFromFileName, validateUploadRequest } from "@/lib/upload-validation";
import type { Actor, Order } from "@/lib/types";

export type PaymentProofFailure = { ok: false; status: number; error: string };

type StoredFile = { ok: true } | { ok: false; error: string };

type ProofStore = (input: {
  objectKey: string;
  userId: string;
  contentType: string;
  bytes: Uint8Array;
}) => Promise<StoredFile>;

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

export function paymentProofObjectKey(ownerId: string, orderId: string, safeFileName: string): string {
  return buildObjectKey(ownerId, `payment-${randomUUID()}-${safeFileName}`, orderId);
}

export async function savePaymentProof(
  actor: Actor | null,
  orderId: string,
  file: { fileName: string; contentType: string; bytes: Uint8Array },
  guestToken?: string | null,
  deps?: { repo?: OrderRepository; store?: ProofStore },
): Promise<{ ok: true; order: Order } | PaymentProofFailure> {
  const repo = deps?.repo ?? getOrderRepository();
  const order = await repo.get(orderId);
  if (!order || !(await hasOrderAccess(actor, order, guestToken))) {
    return { ok: false, status: 404, error: "找不到這張訂單。" };
  }
  if (order.paymentStatus !== "awaiting_payme" && order.paymentStatus !== "unpaid") {
    return { ok: false, status: 409, error: "只有待付款或待核對的訂單可以上傳付款截圖。" };
  }
  const declared = file.contentType.toLowerCase().split(";")[0]?.trim() ?? "";
  const contentType = declared === "image/jpg" ? "image/jpeg" : declared || contentTypeFromFileName(file.fileName) || "";
  const checked = validateUploadRequest(
    { fileName: file.fileName, contentType, sizeBytes: file.bytes.byteLength },
    "proof",
  );
  if (!checked.ok) {
    const imageError = checked.error.includes("完稿") || checked.error.includes("副檔名");
    return { ok: false, status: 400, error: imageError ? "付款截圖只接受 PNG 或 JPG。" : checked.error };
  }
  if (!looksLikeImage(file.bytes, checked.contentType)) {
    return { ok: false, status: 400, error: "付款截圖只接受 PNG 或 JPG。" };
  }
  const ownerId = order.userId ?? artworkOwnerId(order);
  if (!ownerId) return { ok: false, status: 400, error: "這張訂單沒有可存放截圖的會員。" };
  const objectKey = paymentProofObjectKey(ownerId, order.id, checked.safeFileName);
  const store = deps?.store ?? storePaymentProofFile;
  const stored = await store({
    objectKey,
    userId: ownerId,
    contentType: checked.contentType,
    bytes: file.bytes,
  });
  if (!stored.ok) return { ok: false, status: 503, error: stored.error };
  const updated = await repo.update(order.id, {
    paymentStatus: "awaiting_payme",
    paymentProofObjectKey: objectKey,
    paymentProofFileName: checked.safeFileName,
  }, {
    paymentStatus: order.paymentStatus,
    paymentProofObjectKey: order.paymentProofObjectKey ?? null,
  });
  if (!updated) return { ok: false, status: 409, error: "訂單狀態已更改，請重新整理後查看。" };
  return { ok: true, order: updated };
}

export async function readPaymentProof(
  actor: Actor | null,
  orderId: string,
  guestToken?: string | null,
  deps?: {
    repo?: OrderRepository;
    read?: (objectKey: string) => Promise<{ bytes: Uint8Array; contentType: string } | null>;
  },
): Promise<{ ok: true; bytes: Uint8Array; contentType: string; fileName: string } | PaymentProofFailure> {
  const repo = deps?.repo ?? getOrderRepository();
  const order = await repo.get(orderId);
  if (!order || !(await hasOrderAccess(actor, order, guestToken))) {
    return { ok: false, status: 404, error: "找不到這張訂單。" };
  }
  const objectKey = order.paymentProofObjectKey;
  const fileName = order.paymentProofFileName;
  if (!objectKey || !fileName) {
    return { ok: false, status: 404, error: "這張訂單還沒有付款截圖。" };
  }
  const read = deps?.read ?? readPaymentProofFile;
  const stored = await read(objectKey);
  if (!stored) return { ok: false, status: 404, error: "找不到這張付款截圖。" };
  return { ok: true, bytes: stored.bytes, contentType: stored.contentType, fileName };
}

async function storePaymentProofFile(input: {
  objectKey: string;
  userId: string;
  contentType: string;
  bytes: Uint8Array;
}): Promise<StoredFile> {
  if (integrationStatus().r2 || isDocumentsBucketBound()) {
    return putObject(input);
  }
  const saved = await saveDemoUpload(input);
  if (!saved.ok) return saved;
  return { ok: true };
}

async function readPaymentProofFile(objectKey: string): Promise<{ bytes: Uint8Array; contentType: string } | null> {
  if (integrationStatus().r2 || isDocumentsBucketBound()) {
    const stored = await getObject(objectKey);
    return stored.ok ? { bytes: stored.bytes, contentType: stored.contentType } : null;
  }
  return readDemoUpload(objectKey);
}

function looksLikeImage(bytes: Uint8Array, contentType: string): boolean {
  if (bytes.byteLength < 8) return false;
  if (contentType === "image/png") {
    return PNG.every((byte, index) => bytes[index] === byte);
  }
  if (contentType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  return false;
}
