import { deliverMail, type MailDelivery } from "@/lib/gmail-mail";
import { inkColorById } from "@/lib/ink-colors";
import { fulfillmentMethodLabel } from "@/lib/fulfill-choice";
import { integrationStatus } from "@/lib/env";
import { paperSizeLabel, paymentStatusLabel } from "@/lib/labels";
import { formatHkd } from "@/lib/money";
import { orderDisplayRef } from "@/lib/order-ref";
import type { Order } from "@/lib/types";

export function orderReceivedNotice(order: Order, appUrl: string): { subject: string; text: string } {
  const colors = order.inkColorIds.map((id) => inkColorById(id).name);
  const colorText = colors.length > 0 ? colors.join("、") : `${order.inkColorCount} 色`;
  const size = paperSizeLabel(order.paperSize, { widthMm: order.widthMm, heightMm: order.heightMm });
  const ref = orderDisplayRef(order);
  const lines = [
    "孔版印務社已收到你的訂單。",
    "",
    `訂單編號：${ref}`,
    `規格：${size} · ${colorText} · ${order.copyQuantity} 張`,
  ];
  if (order.fulfillmentMethod) {
    lines.push(`交收：${fulfillmentMethodLabel(order.fulfillmentMethod)}`);
  }
  lines.push(
    `應付金額：${formatHkd(order.revenueCents)}`,
    `付款狀態：${paymentStatusLabel(order.paymentStatus)}`,
    `查看訂單：${orderPageUrl(appUrl, order.id)}`,
    "",
    "請在訂單明細選擇付款方式。如以 PayMe 付款，可上傳付款截圖供店務核對。",
    "如需補稿或更正訂單聯絡電郵，請直接回覆本信並附上訂單編號。",
  );
  return { subject: `已收到訂單 ${ref}`, text: lines.join("\n") };
}

export function paymentFinishedNotice(order: Order, appUrl: string): { subject: string; text: string } {
  const colors = order.inkColorIds.map((id) => inkColorById(id).name);
  const colorText = colors.length > 0 ? colors.join("、") : `${order.inkColorCount} 色`;
  const size = paperSizeLabel(order.paperSize, { widthMm: order.widthMm, heightMm: order.heightMm });
  const ref = orderDisplayRef(order);
  const lines = [
    "孔版印務社已確認這張訂單的付款。",
    "",
    `訂單編號：${ref}`,
    `規格：${size} · ${colorText} · ${order.copyQuantity} 張`,
  ];
  if (order.fulfillmentMethod) {
    lines.push(`交收：${fulfillmentMethodLabel(order.fulfillmentMethod)}`);
  }
  lines.push(
    `已付金額：${formatHkd(order.revenueCents)}`,
    `付款狀態：${paymentStatusLabel("paid")}`,
    `查看訂單：${orderPageUrl(appUrl, order.id)}`,
    "",
    "如需補稿或更正訂單聯絡電郵，請直接回覆本信並附上訂單編號。",
  );
  return { subject: `付款已確認 ${ref}`, text: lines.join("\n") };
}

export function registrationNotice(appUrl: string): { subject: string; text: string } {
  const loginUrl = new URL("/login", appUrl).toString();
  return {
    subject: "孔版印務社會員已建立",
    text: [
      "孔版印務社已建立你的會員帳戶。",
      "",
      "你可以用這個電郵和剛才設定的密碼登入，然後上傳稿件或查看訂單。",
      "",
      `登入：${loginUrl}`,
    ].join("\n"),
  };
}

export async function sendOrderReceivedNotice(order: Order): Promise<MailDelivery> {
  const appUrl = integrationStatus().appUrl;
  const notice = orderReceivedNotice(order, appUrl);
  const result = await deliverMail({
    to: order.contactEmail ?? order.customerEmail,
    subject: notice.subject,
    text: notice.text,
    idempotencyKey: `order-received/${order.id}`,
  });
  if (!result.ok && result.skipped === null) {
    console.error("order notice failed", { orderId: order.id, attempts: result.attempts });
  }
  return result;
}

export async function sendRegistrationNotice(input: { email: string; userId: string }): Promise<MailDelivery> {
  const appUrl = integrationStatus().appUrl;
  const notice = registrationNotice(appUrl);
  const result = await deliverMail({
    to: input.email,
    subject: notice.subject,
    text: notice.text,
    idempotencyKey: `register/${input.userId}`,
  });
  if (!result.ok && result.skipped === null) {
    console.error("registration notice failed", { attempts: result.attempts });
  }
  return result;
}

export async function sendPaymentFinishedNotice(order: Order): Promise<MailDelivery> {
  const appUrl = integrationStatus().appUrl;
  const notice = paymentFinishedNotice(order, appUrl);
  const result = await deliverMail({
    to: order.contactEmail ?? order.customerEmail,
    subject: notice.subject,
    text: notice.text,
    idempotencyKey: `payment-finished/${order.id}`,
  });
  if (!result.ok && result.skipped === null) {
    console.error("payment notice failed", { orderId: order.id, attempts: result.attempts });
  }
  return result;
}

function orderPageUrl(appUrl: string, orderId: string): string {
  return new URL(`/orders/${orderId}`, appUrl).toString();
}
