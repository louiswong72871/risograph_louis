import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";

const [eventId, orderRef] = process.argv.slice(2);
const apiKey = process.env.STRIPE_SECRET_KEY?.trim();
const signingSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

async function replay() {
  if (!/^evt_[a-z0-9]+$/i.test(eventId ?? "") || !/^or-[0-9]+$/i.test(orderRef ?? "")) {
    throw new Error("請提供 Stripe 事件 ID 及訂單編號。");
  }
  if (!/^(?:sk|rk)_test_/.test(apiKey ?? "") || !signingSecret?.startsWith("whsec_")) {
    throw new Error("請確認 .env.local 已填入沙盒 API 金鑰和本機 webhook 密鑰。");
  }

  const stripe = new Stripe(apiKey, { timeout: 10_000, maxNetworkRetries: 0 });
  let event;
  try {
    event = await stripe.events.retrieve(eventId);
  } catch (error) {
    throw new Error(`無法從已設定的 Stripe 沙盒讀取事件（${error.code ?? error.type ?? "連線失敗"}）。`);
  }
  const session = event.data.object;
  const orderId = session.metadata?.order_id ?? session.client_reference_id;
  if (
    event.livemode !== false ||
    !["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type) ||
    session.object !== "checkout.session" ||
    session.payment_status !== "paid" ||
    session.currency !== "hkd" ||
    !session.id?.startsWith("cs_test_") ||
    !orderId
  ) {
    throw new Error("這個事件缺少已付款的港幣沙盒 Checkout 資料。");
  }

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  async function readOrder() {
    const { data, error } = await db.from("rs_orders")
      .select("order_seq,payment_status,stripe_session_id,revenue_cents")
      .eq("id", orderId)
      .single();
    if (error || !data) throw new Error("無法讀取事件關聯的訂單。");
    return data;
  }
  const order = await readOrder();
  if (
    order.order_seq !== Number(orderRef.slice(3)) ||
    order.stripe_session_id !== session.id ||
    order.revenue_cents !== session.amount_total
  ) {
    throw new Error("訂單編號、Stripe Session 或金額不符，已停止。");
  }
  if (order.payment_status === "paid") {
    console.log(`${orderRef} 已付款。`);
    return;
  }

  const payload = JSON.stringify(event);
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret: signingSecret });
  const response = await fetch("http://127.0.0.1:43123/api/webhooks/stripe", {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": signature },
    body: payload,
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  const result = await response.json().catch(() => null);
  const updated = await readOrder();
  if (!response.ok || updated.payment_status !== "paid") {
    throw new Error(`原事件未能完成入帳（HTTP ${response.status}，${result?.ignored ?? "請檢查本機 webhook"}）。`);
  }
  console.log(`${orderRef} 已確認入帳。請重新載入網站與 App 的訂單頁。`);
}

replay().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
