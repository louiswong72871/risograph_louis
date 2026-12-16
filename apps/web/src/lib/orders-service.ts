import { createHash } from "node:crypto";
import { ALL_TIME, countByPrintStatus, selectSummaryOrders, type SummaryFilter } from "@/lib/admin-summary";
import { decideCheckoutReuse } from "@/lib/checkout-reuse";
import { nextOrderProgress } from "@/lib/order-progress";
import { parseInkColorIds } from "@/lib/ink-colors";
import { contentPathForPlate, inkPlatesFromColors, parseOrderArtwork, plateForColor } from "@/lib/order-plates";
import { deductInkForOrder, listInkInventory, type InkDeductionResult } from "@/lib/ink-inventory-store";
import {
  deductPaperForOrder,
  getPaperAllocation,
  listPaperInventory,
  resolveAndAssignPaper,
  type PaperDeductionResult,
} from "@/lib/paper-inventory-store";
import type { PaperAllocationView, PaperStockView } from "@/lib/paper-inventory";
import { integrationStatus } from "@/lib/env";
import { getOrderRepository, type OrderRepository } from "@/lib/orders-repo";
import { notifyOrderEvent, type OrderEventPayload } from "@/lib/n8n";
import { sendOrderReceivedNotice, sendPaymentFinishedNotice } from "@/lib/shop-notices";
import { parsePaymeReviewStatus, parsePrintStatus, parseRole } from "@/lib/labels";
import { customerOpenableCheckoutUrl, paymeCheckoutPath, planPaymeCheckout, readPaymePaymentUrl, type CheckoutMethod } from "@/lib/payme";
import { canStartPayment } from "@/lib/payment-expiry";
import { parseCostCents, isRealizedPayment, summarizeOrders } from "@/lib/profit";
import { parseFulfillmentChoice, parseFulfillmentMethod, type FulfillmentMethod } from "@/lib/fulfill-choice";
import { defaultFulfillAtOneWeek, parseFulfillAt } from "@/lib/fulfill-time";
import { customerEditBlockedReason, resolveFulfillmentEdit } from "@/lib/unpaid-order-edit";
import { parseProfileContact } from "@/lib/profile-contact";
import { quoteOrder, validateQuoteInput } from "@/lib/pricing";
import { hasDemoUpload, readDemoUpload, saveDemoUpload } from "@/lib/demo-uploads";
import { assertUploadedObject, getObject, putObject } from "@/lib/r2";
import { getStripe, integrationIdentifier } from "@/lib/stripe-server";
import {
  artworkOwnerId,
  canAccessOrder,
  guestTokenMatchesHash,
  isGuestObjectKey,
  isGuestOwnerId,
  ownerIdFromObjectKey,
  toClientOrder,
} from "@/lib/guest-order";
import { hongKongOrderYear } from "@/lib/order-ref";
import type { Actor, CustomerRecord, Order, OrderFileAccess, OrderPatch, PrintStatus, Profile } from "@/lib/types";
import { inkUsageCost, paperUsageCost } from "@/lib/usage-cost";

import { createUploadGrant, uploadGrantMatches } from "@/lib/upload-grant";
import { buildObjectKey, contentTypeFromFileName, encodeObjectKeyHeader, isUploadKind, objectKeyBelongsToUser, storedUploadContentType, uploadUrlFor, validateUploadRequest } from "@/lib/upload-validation";


type ServiceError = {
  ok: false;
  status: number;
  error: string;
  code?: "paper_choice_required" | "artwork_reupload_required";
  colorId?: string;
  paperCandidates?: PaperStockView[];
};
type ServiceOk<T> = { ok: true; data: T };

function fail(
  status: number,
  error: string,
  extra?: Pick<ServiceError, "code" | "colorId" | "paperCandidates">,
): ServiceError {
  return { ok: false, status, error, ...extra };
}

export async function createPresign(actor: Actor | null, body: unknown): Promise<
  ServiceOk<{
    demo: boolean;
    objectKey: string;
    uploadUrl: string | null;
    headers: Record<string, string>;
    expiresIn: number;
    safeFileName: string;
  }> | ServiceError
> {
  const record = asRecord(body);
  const kind = isUploadKind(record?.kind) ? record.kind : "artwork";
  const upload = validateUploadRequest(
    {
      fileName: record?.fileName,
      contentType: record?.contentType,
      sizeBytes: record?.sizeBytes,
    },
    kind,
  );
  if (!upload.ok) return fail(400, upload.error);
  if (kind === "artwork" && !actor) return fail(401, "請先登入或註冊，才能上傳稿件。");

  const requestedOwner = typeof record?.guestOwnerId === "string" ? record.guestOwnerId : "";
  const ownerId = actor
    ? actor.id
    : isGuestOwnerId(requestedOwner) && /^guest-[a-zA-Z0-9-]+$/.test(requestedOwner)
      ? requestedOwner
      : null;
  if (!ownerId) return fail(400, "無法準備上傳。");
  const objectKey = buildObjectKey(ownerId, upload.safeFileName, crypto.randomUUID());
  const uploadGrant = await createUploadGrant(objectKey, process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "");
  const status = integrationStatus();
  if (status.demoMode) {
    return {
      ok: true,
      data: {
        demo: true,
        objectKey,
        uploadUrl: uploadUrlFor("/api/uploads/demo", objectKey),
        headers: {
          "content-type": upload.contentType,
          "x-object-key": encodeObjectKeyHeader(objectKey),
          "x-upload-grant": uploadGrant,
        },
        expiresIn: 0,
        safeFileName: upload.safeFileName,
      },
    };
  }
  if (!status.r2) {
    return fail(503, "Cloudflare R2 尚未設定。示範模式只在 Supabase 也未設定時啟用，目前不會假裝檔案已上傳。");
  }
  return {
    ok: true,
    data: {
      demo: false,
      objectKey,
      uploadUrl: uploadUrlFor("/api/uploads", objectKey),
      headers: {
        "content-type": upload.contentType,
        "x-object-key": encodeObjectKeyHeader(objectKey),
        "x-upload-grant": uploadGrant,
      },
      expiresIn: 0,
      safeFileName: upload.safeFileName,
    },
  };
}

export async function createOrder(
  actor: Actor | null,
  body: unknown,
): Promise<ServiceOk<{ order: Order; guestAccessToken?: string }> | ServiceError> {
  if (!actor) return fail(401, "請先登入或註冊，才能建立訂單。");
  const record = asRecord(body);
  const quoteInput = validateQuoteInput({
    paperSize: record?.paperSize,
    inkColorCount: record?.inkColorCount,
    copyQuantity: record?.copyQuantity,
    widthMm: record?.widthMm,
    heightMm: record?.heightMm,
  });
  if (!quoteInput.ok) return fail(400, quoteInput.error);
  const inkColors = parseInkColorIds(record?.inkColorIds, quoteInput.value.inkColorCount);
  if (!inkColors.ok) return fail(400, inkColors.error);

  const artwork = parseOrderArtwork({
    inkColorIds: inkColors.value,
    plates: record?.plates,
    fileName: record?.fileName,
    contentType: record?.contentType,
    sizeBytes: record?.sizeBytes,
    objectKey: record?.objectKey,
  });
  if (!artwork.ok) return fail(400, artwork.error);

  let objectOwner: string | null = null;
  for (const plate of artwork.value.plates) {
    const owner = ownerIdFromObjectKey(plate.objectKey);
    if (!owner || !objectKeyBelongsToUser(plate.objectKey, owner)) {
      return fail(400, "檔案路徑不屬於這位使用者。");
    }
    if (objectOwner && objectOwner !== owner) {
      return fail(400, "檔案路徑不屬於這位使用者。");
    }
    objectOwner = owner;
    if (owner !== actor.id || isGuestOwnerId(owner)) {
      return fail(400, "檔案路徑不屬於這位使用者。");
    }
  }
  if (!objectOwner) return fail(400, "檔案路徑不屬於這位使用者。");

  const repo = getOrderRepository();
  const retryable = record?.retryableSubmission === true && artwork.value.mode === "plates";
  // The first uploaded object is unique to a submission and already issued by the server.
  const orderId = retryable
    ? createHash("sha256").update(JSON.stringify([actor.id, artwork.value.primary.objectKey]))
      .digest("hex").slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")
    : crypto.randomUUID();
  const existing = retryable ? await repo.get(orderId) : null;
  const inkPlates = inkPlatesFromColors(inkColors.value, artwork.value);
  if (existing) {
    if (existing.userId !== actor.id || existing.r2ObjectKey !== artwork.value.primary.objectKey) {
      return fail(409, "未能確認原有訂單。");
    }
    if (existing.inkPlates?.length) {
      return { ok: true, data: { order: toClientOrder(existing) } };
    }
  }

  const status = integrationStatus();
  if (!status.demoMode) {
    if (!status.r2) return fail(503, "Cloudflare R2 尚未設定，無法建立需要檔案的訂單。");
    for (const plate of artwork.value.plates) {
      const stored = await assertUploadedObject({
        objectKey: plate.objectKey,
        contentType: plate.contentType,
        sizeBytes: plate.sizeBytes,
      });
      if (!stored.ok) {
        if (stored.unavailable) return fail(503, stored.error);
        return fail(400, stored.error, { code: "artwork_reupload_required", colorId: plate.colorId });
      }
    }
  }

  const requestedMethod = parseFulfillmentMethod(record?.fulfillmentMethod);
  let fulfillmentMethod: FulfillmentMethod | null = null;
  let fulfillAddress: string | null = null;
  let fulfillAtIso: string | null = null;
  if (requestedMethod) {
    const fulfillment = parseFulfillmentChoice({
      method: requestedMethod,
      address: record?.fulfillAddress,
    });
    if (!fulfillment.ok) return fail(400, fulfillment.error);
    const orderNow = existing ? new Date(existing.createdAt) : new Date();
    fulfillmentMethod = fulfillment.method;
    fulfillAddress = fulfillment.address;
    if (fulfillment.method === "mail") {
      fulfillAtIso = defaultFulfillAtOneWeek(orderNow).toISOString();
    } else {
      const fulfillAt = parseFulfillAt(record?.fulfillAt, { now: orderNow });
      if (!fulfillAt.ok) return fail(400, fulfillAt.error);
      fulfillAtIso = fulfillAt.iso;
    }
  }

  const quote = quoteOrder(quoteInput.value);
  const now = new Date().toISOString();
  const draft: Order = {
    id: orderId,
    orderYear: hongKongOrderYear(now),
    orderSeq: 1,
    userId: actor.id,
    customerEmail: actor.email,
    customerName: actor.displayName,
    customerPhone: actor.phone ?? null,
    guestAccessTokenHash: null,
    fulfillmentMethod,
    fulfillAddress,
    fulfillAt: fulfillAtIso,
    paperSize: quoteInput.value.paperSize,
    widthMm: quoteInput.value.widthMm,
    heightMm: quoteInput.value.heightMm,
    inkColorCount: quoteInput.value.inkColorCount,
    inkColorIds: inkColors.value,
    inkPlates,
    copyQuantity: quoteInput.value.copyQuantity,
    r2ObjectKey: artwork.value.primary.objectKey,
    fileName: artwork.value.primary.safeFileName,
    status: "pending",
    paymentStatus: "unpaid",
    stripeSessionId: null,
    revenueCents: quote.revenueCents,
    inkCostCents: 0,
    paperCostCents: 0,
    otherCostCents: 0,
    inkCostSource: "pending",
    paperCostSource: "pending",
    createdAt: now,
    updatedAt: now,
  };
  const inserted = await repo.insert(draft);
  // rs_enforce_order_insert may still write legacy 45%/40% placeholders.
  // Do not keep those as recorded costs; overwrite as 未按用量計算 until deduction.
  const order = needsPendingCostReset(inserted)
    ? ((await repo.update(inserted.id, {
        inkCostCents: 0,
        paperCostCents: 0,
        otherCostCents: 0,
        inkCostSource: "pending",
        paperCostSource: "pending",
      })) ?? { ...inserted, inkCostCents: 0, paperCostCents: 0, otherCostCents: 0, inkCostSource: "pending", paperCostSource: "pending" })
    : inserted;
  await sendOrderReceivedNotice(order);
  return {
    ok: true,
    data: {
      order: toClientOrder(order),
    },
  };
}

type CheckoutStartData = {
  demo: boolean;
  url: string | null;
  openUrl: string | null;
  paymentPending?: boolean;
  order: Order;
};

function checkoutStartData(
  order: Order,
  fields: { demo: boolean; url: string | null; openUrl?: string | null; paymentPending?: boolean },
): ServiceOk<CheckoutStartData> {
  return {
    ok: true,
    data: {
      demo: fields.demo,
      url: fields.url,
      openUrl: fields.openUrl ?? customerOpenableCheckoutUrl(fields.url),
      ...(fields.paymentPending ? { paymentPending: true } : {}),
      order,
    },
  };
}

export async function startCheckout(
  actor: Actor | null,
  orderId: string,
  method: CheckoutMethod = "stripe",
  guestToken?: string | null,
): Promise<ServiceOk<CheckoutStartData> | ServiceError> {
  const repo = getOrderRepository();
  const order = await repo.get(orderId);
  if (!order || !(await hasOrderAccess(actor, order, guestToken))) {
    return fail(404, "找不到這張訂單。");
  }
  if (order.paymentStatus === "cancelled") {
    return fail(400, "這張訂單已取消，不能再付款。");
  }
  if (order.paymentStatus === "paid" || order.paymentStatus === "demo") {
    return checkoutStartData(order, { demo: order.paymentStatus === "demo", url: null, openUrl: null });
  }
  if (order.paymentStatus === "awaiting_payme" && order.paymentProofFileName) {
    return fail(409, "付款截圖已送交核對，請勿重複付款。");
  }
  if (!canStartPayment(order.paymentStatus)) {
    return fail(409, "這張訂單已取消，不能再付款。");
  }

  switch (method) {
    case "payme":
      return startPaymeCheckout(repo, order);
    case "stripe":
      return startStripeCheckout(repo, order, guestToken);
    default: {
      const exhaustive: never = method;
      return exhaustive;
    }
  }
}

async function startPaymeCheckout(
  repo: OrderRepository,
  order: Order,
): Promise<ServiceOk<CheckoutStartData> | ServiceError> {
  const plan = planPaymeCheckout({
    configured: integrationStatus().payme,
    paymentStatus: order.paymentStatus,
  });
  switch (plan.action) {
    case "unavailable":
      return fail(503, "PayMe 尚未設定。不會把這張訂單標成已付款。");
    case "cancelled":
      return fail(409, "這張訂單已取消，不能再付款。");
    case "settled":
      return checkoutStartData(order, { demo: order.paymentStatus === "demo", url: null, openUrl: null });
    case "redirect": {
      const current = plan.markAwaiting
        ? await repo.update(order.id, { paymentStatus: "awaiting_payme" }, { paymentStatus: "unpaid" })
        : order;
      if (!current || current.paymentStatus !== "awaiting_payme" || current.paymentProofFileName) {
        return fail(409, "訂單付款資料已更新，請重新整理後再查看。");
      }
      return checkoutStartData(current, {
        demo: false,
        url: paymeCheckoutPath(current.id),
        openUrl: readPaymePaymentUrl(process.env.PAYME_PAYMENT_URL),
      });
    }
    default: {
      const exhaustive: never = plan;
      return exhaustive;
    }
  }
}

async function startStripeCheckout(
  repo: OrderRepository,
  order: Order,
  guestToken?: string | null,
): Promise<ServiceOk<CheckoutStartData> | ServiceError> {
  const status = integrationStatus();
  if (status.demoMode) {
    const updated = await repo.update(order.id, { paymentStatus: "demo" });
    if (!updated) return fail(500, "無法更新示範訂單。");
    await notifyPaid(updated);
    return checkoutStartData(updated, { demo: true, url: null, openUrl: null });
  }
  if (!status.stripe) {
    return fail(503, "Stripe 尚未設定。不會把這張訂單標成已付款。");
  }

  const stripe = getStripe();
  if (order.stripeSessionId) {
    const existing = await stripe.checkout.sessions.retrieve(order.stripeSessionId);
    const decision = decideCheckoutReuse({ status: existing.status, url: existing.url });
    switch (decision.action) {
      case "reuse":
        return checkoutStartData(order, { demo: false, url: decision.url });
      case "pending":
        return checkoutStartData(order, { demo: false, url: null, paymentPending: true });
      case "wait":
        return checkoutStartData(order, { demo: false, url: null, openUrl: null });
      case "create":
        break;
      default: {
        const exhaustive: never = decision;
        return exhaustive;
      }
    }
  }
  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: order.id,
    metadata: { order_id: order.id },
    ...(order.customerEmail ? { customer_email: order.customerEmail } : {}),
    success_url: orderReturnUrl(status.appUrl, order.id, "success", guestToken),
    cancel_url: orderReturnUrl(status.appUrl, order.id, "cancel", guestToken),
    integration_identifier: integrationIdentifier(),
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "hkd",
          unit_amount: order.revenueCents,
          product_data: {
            name: `孔版印刷 ${order.paperSize} · ${order.inkColorCount} 色 · ${order.copyQuantity} 張`,
          },
        },
      },
    ],
  });
  if (!session.url) return fail(502, "Stripe 沒有回傳結帳網址。");
  const patch =
    order.paymentStatus === "awaiting_payme"
      ? { stripeSessionId: session.id, paymentStatus: "unpaid" as const }
      : { stripeSessionId: session.id };
  await repo.update(order.id, patch);
  return checkoutStartData(order, { demo: false, url: session.url });
}

export async function updateOrder(
  orderId: string,
  body: unknown,
  repo: OrderRepository = getOrderRepository(),
): Promise<
  | ServiceOk<{
      order: Order;
      inkDeduction: InkDeductionResult | null;
      paperDeduction: PaperDeductionResult | null;
      paperAllocation: PaperAllocationView | null;
    }>
  | ServiceError
> {
  const record = asRecord(body);
  if (!record) return fail(400, "請提供要更新的欄位。");
  if ("paymentStatus" in record) {
    return fail(400, "不能從這個接口改付款狀態。");
  }
  if ("contactEmail" in record) {
    return fail(400, "訂單聯絡資料為唯讀。");
  }
  const current = await repo.get(orderId);
  if (!current) return fail(404, "找不到這張訂單。");

  const patch: OrderPatch = {};
  let inkManual = (current.inkCostSource ?? "pending") === "manual";
  let paperManual = (current.paperCostSource ?? "pending") === "manual";

  if ("status" in record) {
    const status = parsePrintStatus(record.status);
    if (!status) return fail(400, "印製狀態必須是 pending、printing 或 completed。");
    patch.status = status;
  }
  if ("revenueCents" in record) {
    const parsed = parseCostCents(record.revenueCents, "營收");
    if (!parsed.ok) return fail(400, parsed.error);
    patch.revenueCents = parsed.value;
  }
  if ("otherCostCents" in record) {
    const parsed = parseCostCents(record.otherCostCents, "其他成本");
    if (!parsed.ok) return fail(400, parsed.error);
    patch.otherCostCents = parsed.value;
  }
  if ("inkCostCents" in record) {
    const parsed = parseCostCents(record.inkCostCents, "墨水成本");
    if (!parsed.ok) return fail(400, parsed.error);
    patch.inkCostCents = parsed.value;
    if (parsed.value !== current.inkCostCents || inkManual) {
      patch.inkCostSource = "manual";
      inkManual = true;
    }
  }
  if ("paperCostCents" in record) {
    const parsed = parseCostCents(record.paperCostCents, "紙張成本");
    if (!parsed.ok) return fail(400, parsed.error);
    patch.paperCostCents = parsed.value;
    if (parsed.value !== current.paperCostCents || paperManual) {
      patch.paperCostSource = "manual";
      paperManual = true;
    }
  }
  const hasPaperInput = "paperStockId" in record || "wasteSheets" in record || "sourceNote" in record;
  if (Object.keys(patch).length === 0 && !hasPaperInput) return fail(400, "沒有可更新的欄位。");

  const nextStatus = patch.status ?? current.status;
  const needsPaperStockOut = nextStatus === "printing" || nextStatus === "completed";
  const assigned = await resolveAndAssignPaper(
    current,
    {
      paperStockId: typeof record.paperStockId === "string" ? record.paperStockId : undefined,
      wasteSheets: "wasteSheets" in record ? (record.wasteSheets as number) : undefined,
      sourceNote: "sourceNote" in record ? (record.sourceNote as string | null) : undefined,
    },
    { requireResolved: needsPaperStockOut },
  );
  if (!assigned.ok) {
    return fail(assigned.status, assigned.error, {
      code: assigned.code,
      paperCandidates: assigned.paperCandidates,
    });
  }

  const updated = Object.keys(patch).length > 0 ? await repo.update(orderId, patch) : current;
  if (!updated) return fail(404, "找不到這張訂單。");
  let inkDeduction: InkDeductionResult | null = null;
  let paperDeduction: PaperDeductionResult | null = null;
  if (updated.status === "printing" || updated.status === "completed") {
    inkDeduction = await deductInkForOrder(updated);
    paperDeduction = await deductPaperForOrder(updated);
  }
  const withCosts = await applyUsageCostsAfterDeduction(repo, updated, {
    inkDeduction,
    paperDeduction,
    inkManual,
    paperManual,
  });
  if (patch.status && patch.status !== current.status) {
    await notifyOrderEvent(eventPayload("order.status_changed", withCosts, `status:${withCosts.id}:${withCosts.status}:${withCosts.updatedAt}`));
  }
  const paperAllocation = assigned.data.allocation ?? (await getPaperAllocation(withCosts.id));
  return { ok: true, data: { order: withCosts, inkDeduction, paperDeduction, paperAllocation } };
}

export async function advanceOrderProgress(
  orderId: string,
  body: unknown,
  repo: OrderRepository = getOrderRepository(),
): Promise<ServiceOk<{ order: Order }> | ServiceError> {
  const record = asRecord(body);
  const status = parsePrintStatus(record?.status);
  if (!record || Object.keys(record).length !== 1 || !status) {
    return fail(400, "只能提交下一個訂單進度。");
  }
  const current = await repo.get(orderId);
  if (!current) return fail(404, "找不到這張訂單。");
  if (nextOrderProgress(current) !== status) return fail(409, "請按順序更新訂單進度。");

  const order = await repo.update(orderId, { status }, {
    status: current.status,
    paymentStatus: current.paymentStatus,
  });
  if (!order) return fail(409, "訂單已更新，請重新整理後查看。");
  await notifyOrderEvent(eventPayload("order.status_changed", order, `status:${order.id}:${order.status}:${order.updatedAt}`));
  return { ok: true, data: { order } };
}

export async function reviewPaymePayment(
  orderId: string,
  body: unknown,
  repo: OrderRepository = getOrderRepository(),
): Promise<ServiceOk<{ order: Order }> | ServiceError> {
  const record = asRecord(body);
  if (!record) return fail(400, "請提供要更新的欄位。");
  const next = parsePaymeReviewStatus(record.paymentStatus);
  if (!next) return fail(400, "只能把 PayMe 待確認改成已付款或未付款。");

  const current = await repo.get(orderId);
  if (!current) return fail(404, "找不到這張訂單。");
  if (current.paymentStatus !== "awaiting_payme") {
    return fail(409, "只有 PayMe 待確認的訂單可以在這裡改付款狀態。");
  }

  const proofKey = current.paymentProofObjectKey ?? null;
  if ("paymentProofObjectKey" in record && record.paymentProofObjectKey !== proofKey) {
    return fail(409, "付款截圖已更新，請重新整理並核對最新截圖。");
  }
  const patch: OrderPatch = next === "unpaid"
    ? { paymentStatus: next, paymentProofObjectKey: null, paymentProofFileName: null }
    : { paymentStatus: next };
  const updated = await repo.update(orderId, patch, { paymentStatus: "awaiting_payme", paymentProofObjectKey: proofKey });
  if (!updated) return fail(409, "訂單付款資料已更新，請重新整理後再核對。");
  if (next === "paid") await notifyPaid(updated);
  return { ok: true, data: { order: updated } };
}

export const DEMO_NO_ARTWORK_BYTES_MESSAGE =
  "示範模式下沒有可開啟的檔案。這張訂單只留下檔名，沒有實際檔案內容。";
export const STORED_DEMO_ARTWORK_MESSAGE = "示範模式已把稿件存在這台電腦，沒有傳到雲端。";
export const MISSING_STORAGE_ARTWORK_MESSAGE = "尚未設定檔案儲存，沒有可開啟的檔案。";

export type { OrderFileAccess } from "@/lib/types";

export type OrderFileOptions = {
  demoMode?: boolean;
  r2?: boolean;
  hasDemoFile?: (objectKey: string) => Promise<boolean>;
  readDemoFile?: (objectKey: string) => Promise<{ bytes: Uint8Array; contentType: string } | null>;
  readStoredObject?: (
    objectKey: string,
  ) => Promise<{ ok: true; bytes: Uint8Array; contentType: string } | { ok: false }>;
};

function fileMode(options: OrderFileOptions): { demoMode: boolean; r2: boolean } {
  const status = integrationStatus();
  return {
    demoMode: options.demoMode ?? status.demoMode,
    r2: options.r2 ?? status.r2,
  };
}

async function hasOrderAccess(actor: Actor | null, order: Order, guestToken?: string | null): Promise<boolean> {
  const guestOk = await guestTokenMatchesHash(guestToken, order.guestAccessTokenHash ?? null);
  return canAccessOrder(order, {
    actorRole: actor?.role ?? null,
    actorId: actor?.id ?? null,
    guestOk,
  });
}

async function canAccessOrderFile(
  actor: Actor | null,
  order: Order | null,
  guestToken?: string | null,
): Promise<ServiceError | { order: Order }> {
  if (!order) return fail(404, "找不到這張訂單。");
  if (!(await hasOrderAccess(actor, order, guestToken))) return fail(403, "不能查看別人的稿件。");
  return { order };
}

function orderReturnUrl(appUrl: string, orderId: string, checkout: string, guestToken?: string | null): string {
  const url = new URL(`/orders/${orderId}`, appUrl.endsWith("/") ? appUrl : `${appUrl}/`);
  url.searchParams.set("checkout", checkout);
  if (guestToken) url.searchParams.set("access", guestToken);
  return url.toString();
}


export async function cancelUnpaidOrder(
  actor: Actor | null,
  orderId: string,
  guestToken?: string | null,
): Promise<ServiceOk<{ order: Order }> | ServiceError> {
  const repo = getOrderRepository();
  const order = await repo.get(orderId);
  if (!order || !(await hasOrderAccess(actor, order, guestToken))) {
    return fail(404, "找不到這張訂單。");
  }
  const blocked = customerEditBlockedReason(order);
  if (blocked) return fail(400, blocked);
  const updated = await repo.update(orderId, { paymentStatus: "cancelled" });
  if (!updated) return fail(500, "無法取消訂單。");
  return { ok: true, data: { order: updated } };
}

export async function updateUnpaidFulfillment(
  actor: Actor | null,
  orderId: string,
  body: unknown,
  guestToken?: string | null,
): Promise<ServiceOk<{ order: Order }> | ServiceError> {
  const record = asRecord(body);
  if (!record) return fail(400, "請提供交收資料。");
  const repo = getOrderRepository();
  const order = await repo.get(orderId);
  if (!order || !(await hasOrderAccess(actor, order, guestToken))) {
    return fail(404, "找不到這張訂單。");
  }
  const blocked = customerEditBlockedReason(order);
  if (blocked) return fail(400, blocked);
  const resolved = resolveFulfillmentEdit({
    order,
    method: record.fulfillmentMethod ?? record.method,
    address: record.fulfillAddress ?? record.address,
    fulfillAt: record.fulfillAt,
  });
  if (!resolved.ok) return fail(400, resolved.error);
  const updated = await repo.update(orderId, {
    fulfillmentMethod: resolved.method,
    fulfillAddress: resolved.address,
    fulfillAt: resolved.fulfillAt,
  });
  if (!updated) return fail(500, "無法更新交收資料。");
  return { ok: true, data: { order: updated } };
}

export { hasOrderAccess, toClientOrder };

function artworkName(order: Order, colorId?: string | null): string | null {
  const plate = plateForColor(order, colorId);
  const name = plate?.fileName?.trim() || (!colorId ? order.fileName?.trim() : null);
  return name ? name : null;
}

function usableObjectKey(order: Order, colorId?: string | null): string | null {
  const ownerId = artworkOwnerId(order);
  const plate = plateForColor(order, colorId);
  const objectKey = plate?.r2ObjectKey ?? (!colorId ? order.r2ObjectKey : null);
  if (!objectKey || !ownerId || !objectKeyBelongsToUser(objectKey, ownerId)) return null;
  return objectKey;
}

export async function storeR2UploadFor(
  actor: Actor | null,
  input: { objectKey: unknown; contentType: unknown; bytes: Uint8Array; uploadGrant?: unknown },
): Promise<ServiceOk<{ stored: true }> | ServiceError> {
  const status = integrationStatus();
  if (status.demoMode) return fail(403, "示範模式請走示範上傳路徑。");
  if (!status.r2) return fail(503, "Cloudflare R2 尚未設定，無法儲存稿件。");
  const grantOk = typeof input.objectKey === "string"
    && typeof input.uploadGrant === "string"
    && await uploadGrantMatches(input.objectKey, input.uploadGrant, process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "");
  if (typeof input.objectKey !== "string" || !uploadKeyAllowed(actor, input.objectKey, grantOk)) {
    return fail(400, "檔案路徑不屬於這位使用者。");
  }
  if (typeof input.contentType !== "string") return fail(400, "請提供檔案類型。");
  const type = storedUploadContentType(input.objectKey, input.contentType);
  if (!type) return fail(400, "只接受 PDF、PNG 或 JPG。");
  const saved = await putObject({
    objectKey: input.objectKey,
    contentType: type,
    bytes: input.bytes,
  });
  if (!saved.ok) return fail(400, saved.error);
  return { ok: true, data: { stored: true } };
}

function uploadKeyAllowed(actor: Actor | null, objectKey: string, grantOk = false): boolean {
  const ownerId = ownerIdFromObjectKey(objectKey);
  if (!ownerId || !objectKeyBelongsToUser(objectKey, ownerId)) return false;
  if (grantOk) return true;
  if (actor) return ownerId === actor.id && !isGuestOwnerId(ownerId);
  return isGuestObjectKey(objectKey);
}

export async function storeDemoUploadFor(
  actor: Actor | null,
  input: { objectKey: unknown; contentType: unknown; bytes: Uint8Array },
): Promise<ServiceOk<{ stored: true }> | ServiceError> {
  const status = integrationStatus();
  if (!status.demoMode) return fail(403, "示範上傳只在示範模式可用。");
  if (typeof input.objectKey !== "string" || !uploadKeyAllowed(actor, input.objectKey)) {
    return fail(400, "檔案路徑不屬於這位使用者。");
  }
  if (typeof input.contentType !== "string") return fail(400, "請提供檔案類型。");
  const ownerId = ownerIdFromObjectKey(input.objectKey);
  if (!ownerId) return fail(400, "檔案路徑不屬於這位使用者。");
  const saved = await saveDemoUpload({
    objectKey: input.objectKey,
    userId: ownerId,
    contentType: input.contentType,
    bytes: input.bytes,
  });
  if (!saved.ok) return fail(400, saved.error);
  return { ok: true, data: { stored: true } };
}

export async function downloadFor(
  actor: Actor | null,
  orderId: string,
  repo: OrderRepository = getOrderRepository(),
  options: OrderFileOptions = {},
  guestToken?: string | null,
  colorId?: string | null,
): Promise<ServiceOk<OrderFileAccess> | ServiceError> {
  const access = await canAccessOrderFile(actor, await repo.get(orderId), guestToken);
  if ("error" in access) return access;
  const order = access.order;
  if (colorId && !plateForColor(order, colorId)) return fail(404, "這張訂單沒有這個專色的稿件。");
  const fileName = artworkName(order, colorId);
  const objectKey = usableObjectKey(order, colorId);
  if (!fileName && !objectKey) return fail(404, "這張訂單沒有稿件。");

  const contentType = contentTypeFromFileName(fileName ?? objectKey);
  // Per-color downloads pass colorId explicitly and get ?color= on the path.
  const contentPath = contentPathForPlate(order.id, colorId ? plateForColor(order, colorId)?.colorId ?? null : null);
  const status = fileMode(options);

  if (status.demoMode) {
    const stored = objectKey ? await (options.hasDemoFile ?? hasDemoUpload)(objectKey) : false;
    return {
      ok: true,
      data: {
        demo: true,
        fileName,
        hasStoredFile: stored,
        contentType: stored ? contentType : fileName ? contentType : null,
        downloadUrl: null,
        contentPath: stored ? contentPath : null,
        expiresIn: 0,
        message: stored ? STORED_DEMO_ARTWORK_MESSAGE : DEMO_NO_ARTWORK_BYTES_MESSAGE,
      },
    };
  }

  if (!status.r2 || !objectKey) {
    return {
      ok: true,
      data: {
        demo: false,
        fileName,
        hasStoredFile: false,
        contentType,
        downloadUrl: null,
        contentPath: null,
        expiresIn: 0,
        message: MISSING_STORAGE_ARTWORK_MESSAGE,
      },
    };
  }

  return {
    ok: true,
    data: {
      demo: false,
      fileName,
      hasStoredFile: true,
      contentType,
      downloadUrl: null,
      contentPath,
      expiresIn: 0,
    },
  };
}

export async function fileContentFor(
  actor: Actor | null,
  orderId: string,
  repo: OrderRepository = getOrderRepository(),
  options: OrderFileOptions = {},
  guestToken?: string | null,
  colorId?: string | null,
): Promise<ServiceOk<{ bytes: Uint8Array; contentType: string; fileName: string }> | ServiceError> {
  const access = await canAccessOrderFile(actor, await repo.get(orderId), guestToken);
  if ("error" in access) return access;
  const order = access.order;
  if (colorId && !plateForColor(order, colorId)) return fail(404, "這張訂單沒有這個專色的稿件。");
  const objectKey = usableObjectKey(order, colorId);
  const fileName = artworkName(order, colorId) ?? "artwork";
  const status = fileMode(options);

  if (status.demoMode) {
    if (!objectKey) return fail(404, DEMO_NO_ARTWORK_BYTES_MESSAGE);
    const stored = await (options.readDemoFile ?? readDemoUpload)(objectKey);
    if (!stored) return fail(404, DEMO_NO_ARTWORK_BYTES_MESSAGE);
    return { ok: true, data: { bytes: stored.bytes, contentType: stored.contentType, fileName } };
  }

  if (!status.r2 || !objectKey) return fail(404, MISSING_STORAGE_ARTWORK_MESSAGE);
  const stored = await (options.readStoredObject ?? getObject)(objectKey);
  if (!stored.ok) return fail(404, "找不到這份稿件。");
  return {
    ok: true,
    data: {
      bytes: stored.bytes,
      contentType: stored.contentType,
      fileName,
    },
  };
}

export async function adminSummary(repo: OrderRepository, filter: SummaryFilter = ALL_TIME) {
  const { inWindow, realized } = selectSummaryOrders(await repo.listAll(), filter);
  const totals = summarizeOrders(realized);
  let unpaidCount = 0;
  let awaitingPaymeCount = 0;
  for (const order of inWindow) {
    switch (order.paymentStatus) {
      case "unpaid":
        unpaidCount += 1;
        break;
      case "awaiting_payme":
        awaitingPaymeCount += 1;
        break;
      case "paid":
      case "demo":
      case "cancelled":
        break;
      default: {
        const exhaustive: never = order.paymentStatus;
        return exhaustive;
      }
    }
  }
  return {
    realized: totals,
    unpaidCount,
    awaitingPaymeCount,
    byStatus: countByPrintStatus(realized),
    allByStatus: countByPrintStatus(inWindow),
    grossProfitCents: totals.grossProfitCents,
  };
}

export async function setCustomerRole(
  id: string,
  role: unknown,
  repo: OrderRepository = getOrderRepository(),
): Promise<ServiceOk<{ profile: Profile }> | ServiceError> {
  const next = parseRole(role);
  if (!next) return fail(400, "角色必須是 customer 或 admin。");
  const profiles = await repo.listProfiles();
  const current = profiles.find((profile) => profile.id === id);
  if (!current) return fail(404, "找不到這位顧客。");
  if (current.role === next) return { ok: true, data: { profile: current } };
  const adminCount = profiles.filter((profile) => profile.role === "admin").length;
  if (current.role === "admin" && adminCount <= 1) {
    return fail(409, "這是最後一位店務，不能改成顧客。");
  }
  const updated = await repo.updateRole(id, next);
  if (!updated) return fail(404, "找不到這位顧客。");
  return { ok: true, data: { profile: updated } };
}

export function customerRecord(profile: Profile, orders: Order[]): CustomerRecord {
  const own = orders.filter((order) => order.userId === profile.id);
  const realized = own.filter((order) => isRealizedPayment(order.paymentStatus));
  return {
    id: profile.id,
    email: profile.email,
    displayName: profile.displayName,
    role: profile.role,
    phone: profile.phone ?? null,
    address: profile.address ?? null,
    orderCount: own.length,
    realizedRevenueCents: summarizeOrders(realized).revenueCents,
  };
}

export async function updateOwnProfile(
  actor: Actor,
  body: unknown,
): Promise<ServiceOk<{ profile: Profile }> | ServiceError> {
  const record = asRecord(body);
  if (!record) return fail(400, "請提供要更新的欄位。");
  if ("role" in record || "id" in record || "email" in record) {
    return fail(400, "不能從這裡改角色或帳號資料。");
  }
  const parsed = parseProfileContact({
    displayName: "displayName" in record ? record.displayName : actor.displayName,
    phone: "phone" in record ? record.phone : actor.phone,
    address: "address" in record ? record.address : actor.address,
  });
  if (!parsed.ok) return fail(400, parsed.error);
  const updated = await getOrderRepository().updateProfile(actor.id, parsed.value);
  if (!updated) return fail(404, "找不到這位會員。");
  return { ok: true, data: { profile: updated } };
}

export async function listCustomers(repo: OrderRepository = getOrderRepository()): Promise<CustomerRecord[]> {
  const [profiles, orders] = await Promise.all([repo.listProfiles(), repo.listAll()]);
  return profiles.map((profile) => customerRecord(profile, orders));
}

export async function getCustomer(
  id: string,
  repo: OrderRepository = getOrderRepository(),
): Promise<{ customer: CustomerRecord; orders: Order[] } | null> {
  const [profiles, orders] = await Promise.all([repo.listProfiles(), repo.listAll()]);
  const profile = profiles.find((item) => item.id === id);
  if (!profile) return null;
  const own = orders
    .filter((order) => order.userId === profile.id)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  return { customer: customerRecord(profile, own), orders: own };
}

async function notifyPaid(order: Order) {
  if (order.paymentStatus === "paid") {
    await sendPaymentFinishedNotice(order);
  }
  await notifyOrderEvent(eventPayload("order.paid", order, `paid:${order.id}:${order.paymentStatus}`));
}

function eventPayload(type: OrderEventPayload["type"], order: Order, eventId: string): OrderEventPayload {
  return {
    eventId,
    type,
    occurredAt: new Date().toISOString(),
    order: {
      id: order.id,
      userId: order.userId,
      status: order.status,
      paymentStatus: order.paymentStatus,
      revenueCents: order.revenueCents,
      inkCostCents: order.inkCostCents,
      paperCostCents: order.paperCostCents,
      otherCostCents: order.otherCostCents,
    },
  };
}


function needsPendingCostReset(order: Order): boolean {
  return (
    order.inkCostCents !== 0 ||
    order.paperCostCents !== 0 ||
    order.otherCostCents !== 0 ||
    (order.inkCostSource ?? "pending") !== "pending" ||
    (order.paperCostSource ?? "pending") !== "pending"
  );
}

async function applyUsageCostsAfterDeduction(
  repo: OrderRepository,
  order: Order,
  input: {
    inkDeduction: InkDeductionResult | null;
    paperDeduction: PaperDeductionResult | null;
    inkManual: boolean;
    paperManual: boolean;
  },
): Promise<Order> {
  const patch: OrderPatch = {};
  if (!input.inkManual && input.inkDeduction?.deducted) {
    const stock = await listInkInventory();
    const unitPriceCentsByColor = Object.fromEntries(stock.map((item) => [item.colorId, item.unitPriceCents]));
    const result = inkUsageCost({
      colorIds: order.inkColorIds,
      copyQuantity: order.copyQuantity,
      unitPriceCentsByColor,
    });
    if (result.ok) {
      patch.inkCostCents = result.totalCents;
      patch.inkCostSource = "usage";
    }
  }
  const paperDeduction = input.paperDeduction;
  if (!input.paperManual && paperDeduction?.deducted) {
    const stocks = await listPaperInventory();
    const stock = stocks.find((item) => item.id === paperDeduction.paperStockId);
    const result = paperUsageCost({
      copyQuantity: order.copyQuantity,
      wasteSheets: paperDeduction.wasteSheets,
      unitPriceCents: stock ? stock.unitPriceCents : undefined,
    });
    if (result.ok) {
      patch.paperCostCents = result.totalCents;
      patch.paperCostSource = "usage";
    }
  }
  if (Object.keys(patch).length === 0) return order;
  return (await repo.update(order.id, patch)) ?? { ...order, ...patch };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export { notifyPaid };
