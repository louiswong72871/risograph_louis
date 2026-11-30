import { ALL_TIME, countByPrintStatus, selectSummaryOrders, type SummaryFilter } from "@/lib/admin-summary";
import { decideCheckoutReuse } from "@/lib/checkout-reuse";
import { parseInkColorIds } from "@/lib/ink-colors";
import { deductInkForOrder, type InkDeductionResult } from "@/lib/ink-inventory-store";
import {
  deductPaperForOrder,
  getPaperAllocation,
  resolveAndAssignPaper,
  type PaperDeductionResult,
} from "@/lib/paper-inventory-store";
import type { PaperAllocationView, PaperStockView } from "@/lib/paper-inventory";
import { integrationStatus } from "@/lib/env";
import { getOrderRepository, type OrderRepository } from "@/lib/orders-repo";
import { notifyOrderEvent, type OrderEventPayload } from "@/lib/n8n";
import { parsePaymeReviewStatus, parsePrintStatus, parseRole } from "@/lib/labels";
import { customerOpenableCheckoutUrl, paymeCheckoutPath, planPaymeCheckout, readPaymePaymentUrl, type CheckoutMethod } from "@/lib/payme";
import { parseCostCents, isRealizedPayment, summarizeOrders } from "@/lib/profit";
import { quoteOrder, validateQuoteInput } from "@/lib/pricing";
import { assertUploadedObject, presignDownload, presignUpload } from "@/lib/r2";
import { getStripe, integrationIdentifier } from "@/lib/stripe-server";
import type { Actor, CustomerRecord, Order, PrintStatus, Profile } from "@/lib/types";
import { buildObjectKey, objectKeyBelongsToUser, validateUploadRequest } from "@/lib/upload-validation";

type ServiceError = {
  ok: false;
  status: number;
  error: string;
  code?: "paper_choice_required";
  paperCandidates?: PaperStockView[];
};
type ServiceOk<T> = { ok: true; data: T };

function fail(
  status: number,
  error: string,
  extra?: { code?: "paper_choice_required"; paperCandidates?: PaperStockView[] },
): ServiceError {
  return { ok: false, status, error, ...extra };
}

export async function createPresign(actor: Actor, body: unknown): Promise<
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
  const upload = validateUploadRequest({
    fileName: record?.fileName,
    contentType: record?.contentType,
    sizeBytes: record?.sizeBytes,
  });
  if (!upload.ok) return fail(400, upload.error);

  const objectKey = buildObjectKey(actor.id, upload.safeFileName, crypto.randomUUID());
  const status = integrationStatus();
  if (status.demoMode) {
    return {
      ok: true,
      data: {
        demo: true,
        objectKey,
        uploadUrl: null,
        headers: {},
        expiresIn: 0,
        safeFileName: upload.safeFileName,
      },
    };
  }
  if (!status.r2) {
    return fail(503, "Cloudflare R2 尚未設定。示範模式只在 Supabase 也未設定時啟用，目前不會假裝檔案已上傳。");
  }
  const signed = await presignUpload({ objectKey, contentType: upload.contentType });
  return {
    ok: true,
    data: {
      demo: false,
      objectKey,
      uploadUrl: signed.uploadUrl,
      headers: { "content-type": upload.contentType },
      expiresIn: signed.expiresIn,
      safeFileName: upload.safeFileName,
    },
  };
}

export async function createOrder(actor: Actor, body: unknown): Promise<ServiceOk<{ order: Order }> | ServiceError> {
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

  const upload = validateUploadRequest({
    fileName: record?.fileName,
    contentType: record?.contentType,
    sizeBytes: record?.sizeBytes,
  });
  if (!upload.ok) return fail(400, upload.error);
  if (typeof record?.objectKey !== "string" || !objectKeyBelongsToUser(record.objectKey, actor.id)) {
    return fail(400, "檔案路徑不屬於這位使用者。");
  }
  if (!record.objectKey.endsWith(upload.safeFileName)) {
    return fail(400, "檔案路徑與檔名不符。");
  }

  const status = integrationStatus();
  if (!status.demoMode) {
    if (!status.r2) return fail(503, "Cloudflare R2 尚未設定，無法建立需要檔案的訂單。");
    const stored = await assertUploadedObject({
      objectKey: record.objectKey,
      contentType: upload.contentType,
      sizeBytes: Number(record.sizeBytes),
    });
    if (!stored.ok) return fail(400, stored.error);
  }

  const quote = quoteOrder(quoteInput.value);
  const now = new Date().toISOString();
  const draft: Order = {
    id: crypto.randomUUID(),
    userId: actor.id,
    customerEmail: actor.email,
    customerName: actor.displayName,
    paperSize: quoteInput.value.paperSize,
    widthMm: quoteInput.value.widthMm,
    heightMm: quoteInput.value.heightMm,
    inkColorCount: quoteInput.value.inkColorCount,
    inkColorIds: inkColors.value,
    copyQuantity: quoteInput.value.copyQuantity,
    r2ObjectKey: record.objectKey,
    fileName: upload.safeFileName,
    status: "pending",
    paymentStatus: "unpaid",
    stripeSessionId: null,
    revenueCents: quote.revenueCents,
    inkCostCents: quote.suggestedInkCostCents,
    paperCostCents: quote.suggestedPaperCostCents,
    otherCostCents: quote.suggestedOtherCostCents,
    createdAt: now,
    updatedAt: now,
  };
  const order = await getOrderRepository().insert(draft);
  return { ok: true, data: { order } };
}

type CheckoutStartData = {
  demo: boolean;
  url: string | null;
  openUrl: string | null;
  order: Order;
};

function checkoutStartData(
  order: Order,
  fields: { demo: boolean; url: string | null; openUrl?: string | null },
): ServiceOk<CheckoutStartData> {
  return {
    ok: true,
    data: {
      demo: fields.demo,
      url: fields.url,
      openUrl: fields.openUrl ?? customerOpenableCheckoutUrl(fields.url),
      order,
    },
  };
}

export async function startCheckout(
  actor: Actor,
  orderId: string,
  method: CheckoutMethod = "stripe",
): Promise<ServiceOk<CheckoutStartData> | ServiceError> {
  const repo = getOrderRepository();
  const order = await repo.get(orderId);
  if (!order || order.userId !== actor.id) return fail(404, "找不到這張訂單。");
  if (order.paymentStatus === "paid" || order.paymentStatus === "demo") {
    return checkoutStartData(order, { demo: order.paymentStatus === "demo", url: null, openUrl: null });
  }

  switch (method) {
    case "payme":
      return startPaymeCheckout(repo, order);
    case "stripe":
      return startStripeCheckout(repo, order);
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
    case "settled":
      return checkoutStartData(order, { demo: order.paymentStatus === "demo", url: null, openUrl: null });
    case "redirect": {
      const current = plan.markAwaiting
        ? await repo.update(order.id, { paymentStatus: "awaiting_payme" })
        : order;
      if (!current) return fail(500, "無法更新訂單。");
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
    success_url: `${status.appUrl}/orders/${order.id}?checkout=success`,
    cancel_url: `${status.appUrl}/orders/${order.id}?checkout=cancel`,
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
  const repo = getOrderRepository();
  const current = await repo.get(orderId);
  if (!current) return fail(404, "找不到這張訂單。");

  const patch: {
    status?: PrintStatus;
    revenueCents?: number;
    inkCostCents?: number;
    paperCostCents?: number;
    otherCostCents?: number;
  } = {};

  if ("status" in record) {
    const status = parsePrintStatus(record.status);
    if (!status) return fail(400, "印製狀態必須是 pending、printing 或 completed。");
    patch.status = status;
  }
  const costs = [
    ["revenueCents", "營收"],
    ["inkCostCents", "墨水成本"],
    ["paperCostCents", "紙張成本"],
    ["otherCostCents", "其他成本"],
  ] as const;
  for (const [key, label] of costs) {
    if (key in record) {
      const parsed = parseCostCents(record[key], label);
      if (!parsed.ok) return fail(400, parsed.error);
      patch[key] = parsed.value;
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
  if (patch.status && patch.status !== current.status) {
    await notifyOrderEvent(eventPayload("order.status_changed", updated, `status:${updated.id}:${updated.status}:${updated.updatedAt}`));
  }
  const paperAllocation = assigned.data.allocation ?? (await getPaperAllocation(updated.id));
  return { ok: true, data: { order: updated, inkDeduction, paperDeduction, paperAllocation } };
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

  const updated = await repo.update(orderId, { paymentStatus: next });
  if (!updated) return fail(404, "找不到這張訂單。");
  if (next === "paid") await notifyPaid(updated);
  return { ok: true, data: { order: updated } };
}

export async function downloadFor(
  actor: Actor,
  orderId: string,
  repo: OrderRepository = getOrderRepository(),
): Promise<ServiceOk<{ demo: boolean; downloadUrl: string | null; expiresIn: number; message?: string }> | ServiceError> {
  const order = await repo.get(orderId);
  if (!order) return fail(404, "找不到這張訂單。");
  if (actor.role !== "admin" && order.userId !== actor.id) return fail(403, "不能下載別人的檔案。");
  if (!order.r2ObjectKey || !objectKeyBelongsToUser(order.r2ObjectKey, order.userId)) {
    return fail(404, "這張訂單沒有檔案。");
  }
  const status = integrationStatus();
  if (status.demoMode || !status.r2) {
    return {
      ok: true,
      data: {
        demo: true,
        downloadUrl: null,
        expiresIn: 0,
        message: "示範／待設定模式沒有真實的 R2 檔案，只保留檔名與物件鍵。",
      },
    };
  }
  const signed = await presignDownload(order.r2ObjectKey);
  return { ok: true, data: { demo: false, downloadUrl: signed.downloadUrl, expiresIn: signed.expiresIn } };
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
    orderCount: own.length,
    realizedRevenueCents: summarizeOrders(realized).revenueCents,
  };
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

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export { notifyPaid };
