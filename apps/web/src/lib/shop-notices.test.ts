import { afterEach, describe, expect, it, vi } from "vitest";

import * as mail from "@/lib/gmail-mail";
import { orderReceivedNotice, paymentFinishedNotice, registrationNotice, sendOrderReceivedNotice, sendPaymentFinishedNotice } from "@/lib/shop-notices";
import type { Order } from "@/lib/types";

const originalEnv = {
  user: process.env.GMAIL_SMTP_USER,
  pass: process.env.GMAIL_APP_PASSWORD,
  name: process.env.GMAIL_FROM_NAME,
};

function restoreEnv(name: "GMAIL_SMTP_USER" | "GMAIL_APP_PASSWORD" | "GMAIL_FROM_NAME", value: string | undefined) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

afterEach(() => {
  vi.restoreAllMocks();
  restoreEnv("GMAIL_SMTP_USER", originalEnv.user);
  restoreEnv("GMAIL_APP_PASSWORD", originalEnv.pass);
  restoreEnv("GMAIL_FROM_NAME", originalEnv.name);
});

function sampleOrder(): Order {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    orderYear: 2026,
    orderSeq: 7,
    userId: "22222222-2222-4222-8222-222222222222",
    customerEmail: "member@example.com",
    customerName: "林同學",
    paperSize: "A4",
    widthMm: null,
    heightMm: null,
    inkColorCount: 2,
    inkColorIds: ["black", "pink"],
    copyQuantity: 50,
    r2ObjectKey: null,
    fileName: null,
    status: "pending",
    paymentStatus: "unpaid",
    stripeSessionId: null,
    revenueCents: 12000,
    inkCostCents: 0,
    paperCostCents: 0,
    otherCostCents: 0,
    createdAt: "2026-12-13T00:00:00.000Z",
    updatedAt: "2026-12-13T00:00:00.000Z",
    fulfillmentMethod: "pickup",
  };
}

describe("shop notices", () => {
  it("writes the order number, summary, amount, and order link", () => {
    const notice = orderReceivedNotice(sampleOrder(), "http://127.0.0.1:43123");
    expect(notice.subject).toBe("已收到訂單 Or-007");
    expect(notice.text).toContain("訂單編號：Or-007");
    expect(notice.text).toContain("A4（210 × 297 mm） · 黑、螢光粉 · 50 張");
    expect(notice.text).toContain("交收：到店自取");
    expect(notice.text).toContain("應付金額：HK$120.00");
    expect(notice.text).toContain("付款狀態：未付款");
    expect(notice.text).toContain("請直接回覆本信並附上訂單編號");
    expect(notice.text).toContain("http://127.0.0.1:43123/orders/11111111-1111-4111-8111-111111111111");
  });

  it("writes the paid confirmation without asking the customer to open PayMe", () => {
    const notice = paymentFinishedNotice({ ...sampleOrder(), paymentStatus: "paid" }, "http://127.0.0.1:43123");
    expect(notice.subject).toBe("付款已確認 Or-007");
    expect(notice.text).toContain("已確認這張訂單的付款");
    expect(notice.text).toContain("訂單編號：Or-007");
    expect(notice.text).toContain("已付金額：HK$120.00");
    expect(notice.text).toContain("付款狀態：已付款");
    expect(notice.text).toContain("http://127.0.0.1:43123/orders/11111111-1111-4111-8111-111111111111");
    expect(notice.text).not.toContain("前往 PayMe");
  });

  it("writes the registration login link without a password", () => {
    const notice = registrationNotice("http://127.0.0.1:43123");
    expect(notice.subject).toBe("孔版印務社會員已建立");
    expect(notice.text).toContain("http://127.0.0.1:43123/login");
    expect(notice.text).not.toMatch(/密碼是|password/i);
  });

  it("uses the order contact for later notices and falls back to the original email", async () => {
    const send = vi.spyOn(mail, "deliverMail").mockResolvedValue({ ok: true, attempts: 1, skipped: null });
    await sendOrderReceivedNotice(sampleOrder());
    await sendPaymentFinishedNotice({ ...sampleOrder(), paymentStatus: "paid", contactEmail: "updated@example.com" });
    expect(send).toHaveBeenNthCalledWith(1, expect.objectContaining({ to: "member@example.com" }));
    expect(send).toHaveBeenNthCalledWith(2, expect.objectContaining({ to: "updated@example.com" }));
  });
});

describe("gmail delivery", () => {
  it("skips a second send with the same key", async () => {
    process.env.GMAIL_SMTP_USER = "louis72871@gmail.com";
    process.env.GMAIL_APP_PASSWORD = "abcdefghijklmnop";
    const sent = new Set<string>();
    const calls: string[] = [];
    const message = {
      to: "member@example.com",
      subject: "已收到訂單 Or-007",
      text: "訂單編號：Or-007",
      idempotencyKey: "order-received/11111111-1111-4111-8111-111111111111",
    };
    const send = async (payload: { to: string }) => {
      calls.push(payload.to);
    };
    const first = await mail.deliverMail(message, { send, sent });
    const second = await mail.deliverMail(message, { send, sent });
    expect(first).toEqual({ ok: true, attempts: 1, skipped: null });
    expect(second).toEqual({ ok: true, attempts: 0, skipped: "duplicate" });
    expect(calls).toEqual(["member@example.com"]);
  });

  it("retries a temporary failure and then sends once", async () => {
    process.env.GMAIL_SMTP_USER = "louis72871@gmail.com";
    process.env.GMAIL_APP_PASSWORD = "abcdefghijklmnop";
    let tries = 0;
    const result = await mail.deliverMail(
      {
        to: "member@example.com",
        subject: "已收到訂單 Or-007",
        text: "訂單編號：Or-007",
        idempotencyKey: "order-received/retry",
      },
      {
        sent: new Set<string>(),
        sleep: async () => undefined,
        send: async () => {
          tries += 1;
          if (tries < 2) throw new Error("temporary");
        },
      },
    );
    expect(result).toEqual({ ok: true, attempts: 2, skipped: null });
    expect(tries).toBe(2);
  });

  it("does not retry a rejected Gmail login", async () => {
    process.env.GMAIL_SMTP_USER = "louis72871@gmail.com";
    process.env.GMAIL_APP_PASSWORD = "abcdefghijklmnop";
    let tries = 0;
    const result = await mail.deliverMail(
      {
        to: "member@example.com",
        subject: "已收到訂單 Or-007",
        text: "訂單編號：Or-007",
        idempotencyKey: "order-received/auth",
      },
      {
        sent: new Set<string>(),
        sleep: async () => undefined,
        send: async () => {
          tries += 1;
          const error = new Error("Invalid login");
          Object.assign(error, { code: "EAUTH", responseCode: 535 });
          throw error;
        },
      },
    );
    expect(result.ok).toBe(false);
    expect(result.attempts).toBe(1);
    expect(tries).toBe(1);
  });

  it("does not send when Gmail is unset", async () => {
    delete process.env.GMAIL_SMTP_USER;
    delete process.env.GMAIL_APP_PASSWORD;
    let tries = 0;
    const result = await mail.deliverMail(
      {
        to: "member@example.com",
        subject: "已收到訂單 Or-007",
        text: "訂單編號：Or-007",
        idempotencyKey: "order-received/missing",
      },
      {
        sent: new Set<string>(),
        send: async () => {
          tries += 1;
        },
      },
    );
    expect(result).toEqual({ ok: false, attempts: 0, skipped: "unconfigured" });
    expect(tries).toBe(0);
  });
});
