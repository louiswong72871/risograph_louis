import Stripe from "stripe";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { POST as checkout } from "@/app/api/checkout/route";
import { GET as readOrder } from "@/app/api/orders/[id]/route";
import { GET as listOrders, POST as createOrder } from "@/app/api/orders/route";
import { POST as receiveWebhook } from "@/app/api/webhooks/stripe/route";
import { DemoOrderRepository } from "@/lib/demo-store";
import { factsFromStripeEvent } from "@/lib/fulfillment";
import { setDocumentsBucketForTests } from "@/lib/r2";
import { DEMO_USERS, type Order } from "@/lib/types";
import { mkdtemp, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const secret = "whsec_test_placeholder";
const site = "https://preview.example.invalid";
const checkoutUrl = "https://checkout.stripe.com/c/pay/cs_test_acceptance";
const stubs = vi.hoisted(() => ({
  getRepository: vi.fn(),
  createSession: vi.fn(),
  retrieveSession: vi.fn(),
  notifyPaid: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  getActor: async () => ({ ...DEMO_USERS.customer, source: "supabase" }),
  requireActor: async () => ({ actor: { ...DEMO_USERS.customer, source: "supabase" } }),
  guestTokenFromRequest: () => null,
  requireAdmin: async () => ({ response: new Response(null, { status: 403 }) }),
}));
vi.mock("@/lib/orders-repo", () => ({ getOrderRepository: stubs.getRepository }));
vi.mock("@/lib/shop-notices", () => ({
  sendOrderReceivedNotice: vi.fn(),
  sendPaymentFinishedNotice: stubs.notifyPaid,
}));
vi.mock("@/lib/n8n", () => ({ notifyOrderEvent: vi.fn() }));
vi.mock("@/lib/stripe-server", () => ({
  getStripe: () => ({
    checkout: { sessions: { create: stubs.createSession, retrieve: stubs.retrieveSession } },
    webhooks: new Stripe("sk_test_placeholder").webhooks,
  }),
  integrationIdentifier: () => "risograph_checkout_acceptance",
}));

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  setDocumentsBucketForTests(undefined);
});

describe("Stripe webhook signatures", () => {
  it("accepts a signed raw body and rejects a tampered signature", () => {
    const stripe = new Stripe("sk_test_placeholder");
    const payload = JSON.stringify({
      id: "evt_test_1",
      object: "event",
      type: "checkout.session.async_payment_succeeded",
      data: {
        object: {
          id: "cs_test_1",
          object: "checkout.session",
          payment_status: "paid",
          amount_total: 29_000,
          metadata: { order_id: "order_1" },
        },
      },
    });
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    const event = stripe.webhooks.constructEvent(payload, header, secret);
    const facts = factsFromStripeEvent(event);
    expect(facts.ok).toBe(true);
    if (!facts.ok) return;
    expect(facts.facts).toMatchObject({
      eventId: "evt_test_1",
      eventType: "checkout.session.async_payment_succeeded",
      sessionId: "cs_test_1",
      orderId: "order_1",
      paymentStatus: "paid",
      amountTotal: 29_000,
    });
    expect(() => stripe.webhooks.constructEvent(payload, "t=1,v1=deadbeef", secret)).toThrow();
  });
});

it("resumes the same order and confirms it once through the signed webhook route", async () => {
  const folder = await mkdtemp(path.join(tmpdir(), "risograph-stripe-acceptance-"));
  try {
    const repo = new DemoOrderRepository(path.join(folder, "orders.json"));
    stubs.getRepository.mockReturnValue(repo);
    vi.stubEnv("NEXT_PUBLIC_APP_URL", site);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://supabase.example.invalid");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anonymous-test-placeholder");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-test-placeholder");
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_placeholder");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret);
    setDocumentsBucketForTests({
      put: async () => undefined,
      get: async () => null,
      head: async () => ({ size: 12, httpMetadata: { contentType: "application/pdf" } }),
    });
    stubs.createSession.mockResolvedValue({ id: "cs_test_acceptance", url: checkoutUrl });
    stubs.retrieveSession.mockResolvedValue({ status: "open", url: checkoutUrl });

    const created = await createOrder(post("/api/orders", {
      paperSize: "A4",
      inkColorCount: 1,
      inkColorIds: ["black"],
      copyQuantity: 10,
      fulfillmentMethod: "mail",
      fulfillAddress: "Test address",
      plates: [{
        colorId: "black", fileName: "plate.pdf", contentType: "application/pdf", sizeBytes: 12,
        objectKey: `orders/${DEMO_USERS.customer.id}/acceptance-plate.pdf`,
      }],
      retryableSubmission: true,
    }));
    expect(created.status).toBe(201);
    const { order } = await created.json() as { order: Order };
    expect(order.paymentStatus).toBe("unpaid");

    const firstCheckout = await checkout(post("/api/checkout", { orderId: order.id, method: "stripe" }));
    expect(firstCheckout.status).toBe(200);
    expect(await firstCheckout.json()).toMatchObject({ url: checkoutUrl });

    const listed = await listOrders(new NextRequest(site + "/api/orders"));
    expect(await listed.json()).toMatchObject({ orders: [{ id: order.id, paymentStatus: "unpaid" }] });
    const resumed = await checkout(post("/api/checkout", { orderId: order.id, method: "stripe" }));
    expect(resumed.status).toBe(200);
    expect(await resumed.json()).toMatchObject({ url: checkoutUrl });
    expect(stubs.createSession).toHaveBeenCalledTimes(1);
    expect(stubs.retrieveSession).toHaveBeenCalledWith("cs_test_acceptance");

    stubs.retrieveSession.mockResolvedValue({ status: "complete", url: null });
    const confirming = await checkout(post("/api/checkout", { orderId: order.id, method: "stripe" }));
    expect(confirming.status).toBe(200);
    expect(await confirming.json()).toMatchObject({
      url: null,
      paymentPending: true,
      order: { paymentStatus: "unpaid" },
    });
    expect(stubs.createSession).toHaveBeenCalledTimes(1);

    const payload = {
      id: "evt_test_acceptance", type: "checkout.session.completed",
      data: { object: {
        id: "cs_test_acceptance", payment_status: "paid", amount_total: order.revenueCents,
        metadata: { order_id: order.id },
      } },
    };
    const signature = new Stripe("sk_test_placeholder").webhooks.generateTestHeaderString({
      payload: JSON.stringify(payload), secret,
    });
    const send = () => receiveWebhook(post("/api/webhooks/stripe", payload, { "stripe-signature": signature }));
    expect(await (await send()).json()).toMatchObject({ fulfilled: true });
    expect(await (await send()).json()).toMatchObject({ ignored: "already_processed" });
    expect(stubs.notifyPaid).toHaveBeenCalledTimes(1);

    const detail = await readOrder(new NextRequest(site + `/api/orders/${order.id}`), { params: Promise.resolve({ id: order.id }) });
    expect(detail.status).toBe(200);
    const detailPayload = await detail.json();
    expect(detailPayload).toMatchObject({ order: { id: order.id, paymentStatus: "paid" } });
    expect(detailPayload).not.toHaveProperty("grossProfitCents");
    expect(detailPayload.order).not.toHaveProperty("inkCostCents");
    expect(detailPayload.order).not.toHaveProperty("paperCostCents");
    expect(detailPayload.order).not.toHaveProperty("otherCostCents");
  } finally {
    await rm(path.join(folder, "orders.json"), { force: true });
    await rmdir(folder);
  }
});

function post(route: string, body: object, headers?: Record<string, string>) {
  return new NextRequest(site + route, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}
