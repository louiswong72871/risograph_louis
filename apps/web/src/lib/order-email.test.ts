import { describe, expect, it, vi } from "vitest";

import { PICKUP_EXAMPLE_ADDRESS } from "@/lib/fulfill-choice";
import {
  buildOrderEmail,
  notifyCustomerOrderEmail,
  postResendEmail,
  resolveOrderEmailRecipient,
  shouldSendPaymentRecordedEmail,
  type OrderEmailKind,
} from "@/lib/order-email";
import type { OrderRepository } from "@/lib/orders-repo";
import { DEMO_USERS, type Order } from "@/lib/types";

const orderId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function baseOrder(patch: Partial<Order> = {}): Order {
  return {
    id: orderId,
    orderYear: 2026,
    orderSeq: 7,
    userId: DEMO_USERS.customer.id,
    customerEmail: "customer.demo@risograph.local",
    customerName: "示範顧客",
    paperSize: "A4",
    widthMm: null,
    heightMm: null,
    inkColorCount: 1,
    inkColorIds: ["black"],
    copyQuantity: 20,
    r2ObjectKey: null,
    fileName: "poster.pdf",
    status: "pending",
    paymentStatus: "paid",
    stripeSessionId: "cs_test",
    revenueCents: 4870,
    inkCostCents: 200,
    paperCostCents: 300,
    otherCostCents: 0,
    fulfillmentMethod: "pickup",
    fulfillAddress: null,
    fulfillAt: "2026-12-10T07:30:00.000Z",
    createdAt: "2026-11-28T00:00:00.000Z",
    updatedAt: "2026-11-28T00:00:00.000Z",
    ...patch,
  };
}

function memoryRepo(options?: {
  claim?: (orderId: string, kind: OrderEmailKind) => Promise<boolean>;
}): OrderRepository {
  const claimed = new Set<string>();
  return {
    async listForUser() {
      return [];
    },
    async listAll() {
      return [];
    },
    async get() {
      return null;
    },
    async insert(next) {
      return next;
    },
    async update() {
      return null;
    },
    async hasStripeEvent() {
      return false;
    },
    async recordStripeEvent() {},
    async markPaidIfUnpaid() {
      return null;
    },
    async claimOrderEmailEvent(id, kind) {
      if (options?.claim) return options.claim(id, kind);
      const key = `${id}:${kind}`;
      if (claimed.has(key)) return false;
      claimed.add(key);
      return true;
    },
    async listProfiles() {
      return [];
    },
    async getProfile() {
      return null;
    },
    async updateProfile() {
      return null;
    },
    async updateRole() {
      return null;
    },
  };
}

describe("order email recipient and paid gate", () => {
  it("uses the order email and skips blank or invalid values", () => {
    expect(resolveOrderEmailRecipient(baseOrder())).toBe("customer.demo@risograph.local");
    expect(resolveOrderEmailRecipient(baseOrder({ customerEmail: "  " }))).toBeNull();
    expect(resolveOrderEmailRecipient(baseOrder({ customerEmail: "not-an-email" }))).toBeNull();
  });

  it("sends payment_recorded only for paid, not demo/unpaid/awaiting_payme", () => {
    expect(shouldSendPaymentRecordedEmail("paid")).toBe(true);
    expect(shouldSendPaymentRecordedEmail("demo")).toBe(false);
    expect(shouldSendPaymentRecordedEmail("unpaid")).toBe(false);
    expect(shouldSendPaymentRecordedEmail("awaiting_payme")).toBe(false);
    expect(shouldSendPaymentRecordedEmail("cancelled")).toBe(false);
  });
});

describe("order email wording", () => {
  const appUrl = "https://risograph-studio.louis72871.workers.dev";

  it("builds a short Traditional Chinese payment email with Or-ref and order link", () => {
    const message = buildOrderEmail("payment_recorded", baseOrder(), appUrl);
    expect(message.subject).toBe("訂單 Or-007 已確認付款");
    expect(message.text).toContain("已確認訂單 Or-007 的付款");
    expect(message.text).toContain("交收方式：到店自取");
    expect(message.text).toContain("交收時間：2026年12月10日 15:30");
    expect(message.text).toContain(`訂單頁：${appUrl}/orders/${orderId}`);
    expect(message.text).toContain("孔版印務社");
    expect(message.text).not.toMatch(/INK\s*&\s*DRUM/i);
  });

  it("wording branches for pickup, meetup, and mail on 完成", () => {
    const pickup = buildOrderEmail("ready_for_handover", baseOrder({ fulfillmentMethod: "pickup" }), appUrl);
    expect(pickup.subject).toBe("訂單 Or-007 可以取件");
    expect(pickup.text).toContain("印件已可到店取件");
    expect(pickup.text).toContain(PICKUP_EXAMPLE_ADDRESS);
    expect(pickup.text).not.toContain("面交");

    const meetup = buildOrderEmail(
      "ready_for_handover",
      baseOrder({ fulfillmentMethod: "meetup", fulfillAddress: "旺角某處" }),
      appUrl,
    );
    expect(meetup.subject).toBe("訂單 Or-007 可安排面交");
    expect(meetup.text).toContain("可安排面交");
    expect(meetup.text).toContain("面交地址：旺角某處");
    expect(meetup.text).not.toMatch(/取件/);

    const mail = buildOrderEmail(
      "ready_for_handover",
      baseOrder({ fulfillmentMethod: "mail", fulfillAddress: "九龍某廈" }),
      appUrl,
    );
    expect(mail.subject).toBe("訂單 Or-007 準備寄出");
    expect(mail.text).toContain("寄出至訂單登記的地址：九龍某廈");
    expect(mail.text).not.toMatch(/速遞|追蹤|運費|courier|tracking/i);
    expect(mail.text).not.toMatch(/取件/);
  });
});

describe("Resend delivery", () => {
  it("skips when Resend env is missing", async () => {
    const result = await postResendEmail({
      apiKey: undefined,
      from: undefined,
      to: "a@example.com",
      subject: "x",
      text: "y",
    });
    expect(result).toEqual({ ok: false, skipped: true, reason: "resend_not_configured" });
  });

  it("posts to Resend and retries 500/429", async () => {
    const statuses = [500, 429, 200];
    const bodies: unknown[] = [];
    const result = await postResendEmail({
      apiKey: "re_test",
      from: "orders@example.test",
      to: "a@example.com",
      subject: "subj",
      text: "body",
      sleep: async () => undefined,
      fetchImpl: async (_url, init) => {
        bodies.push(JSON.parse(String(init?.body)));
        return new Response("{}", { status: statuses.shift() ?? 200 });
      },
    });
    expect(result).toEqual({ ok: true });
    expect(bodies).toHaveLength(3);
    expect(bodies[0]).toMatchObject({
      from: "orders@example.test",
      to: ["a@example.com"],
      subject: "subj",
      text: "body",
    });
  });
});

describe("notifyCustomerOrderEmail", () => {
  const env = {
    RESEND_API_KEY: "re_test",
    ORDER_EMAIL_FROM: "orders@example.test",
    NEXT_PUBLIC_APP_URL: "https://example.test",
  };

  it("sends payment_recorded when paid and configured", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const result = await notifyCustomerOrderEmail({
      kind: "payment_recorded",
      order: baseOrder({ paymentStatus: "paid" }),
      repo: memoryRepo(),
      env,
      fetchImpl,
      sleep: async () => undefined,
    });
    expect(result).toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("skips payment_recorded for demo / unpaid / awaiting_payme without calling Resend", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    for (const paymentStatus of ["demo", "unpaid", "awaiting_payme"] as const) {
      const result = await notifyCustomerOrderEmail({
        kind: "payment_recorded",
        order: baseOrder({ paymentStatus }),
        repo: memoryRepo(),
        env,
        fetchImpl,
      });
      expect(result).toMatchObject({ ok: false, skipped: true, reason: "not_paid_status" });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends ready_for_handover and does not resend on retry", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const repo = memoryRepo();
    const order = baseOrder({ status: "completed", fulfillmentMethod: "meetup", fulfillAddress: "尖沙咀" });
    const first = await notifyCustomerOrderEmail({
      kind: "ready_for_handover",
      order,
      repo,
      env,
      fetchImpl,
    });
    const second = await notifyCustomerOrderEmail({
      kind: "ready_for_handover",
      order,
      repo,
      env,
      fetchImpl,
    });
    expect(first).toEqual({ ok: true });
    expect(second).toMatchObject({ ok: false, skipped: true, reason: "already_sent" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("skips when Resend env is missing and when recipient is blank", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    const missingEnv = await notifyCustomerOrderEmail({
      kind: "payment_recorded",
      order: baseOrder(),
      repo: memoryRepo(),
      env: {},
      fetchImpl,
    });
    expect(missingEnv).toMatchObject({ ok: false, skipped: true, reason: "resend_not_configured" });

    const missingTo = await notifyCustomerOrderEmail({
      kind: "payment_recorded",
      order: baseOrder({ customerEmail: "" }),
      repo: memoryRepo(),
      env,
      fetchImpl,
    });
    expect(missingTo).toMatchObject({ ok: false, skipped: true, reason: "missing_recipient" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("does not throw when Resend fails after claim", async () => {
    const result = await notifyCustomerOrderEmail({
      kind: "payment_recorded",
      order: baseOrder(),
      repo: memoryRepo(),
      env,
      sleep: async () => undefined,
      fetchImpl: async () => new Response("no", { status: 401 }),
    });
    expect(result).toMatchObject({ ok: false, skipped: false, reason: "resend_rejected", status: 401 });
  });

  it("does not throw when claim itself throws", async () => {
    const result = await notifyCustomerOrderEmail({
      kind: "ready_for_handover",
      order: baseOrder({ status: "completed" }),
      repo: memoryRepo({
        claim: async () => {
          throw new Error("db down");
        },
      }),
      env,
      fetchImpl: async () => new Response("{}", { status: 200 }),
    });
    expect(result).toMatchObject({ ok: false, skipped: false, reason: "unexpected_error" });
  });
});

