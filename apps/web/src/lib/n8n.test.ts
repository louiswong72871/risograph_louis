import { describe, expect, it } from "vitest";

import { postOrderEvent, type OrderEventPayload } from "@/lib/n8n";

const payload: OrderEventPayload = {
  eventId: "evt_demo_1",
  type: "order.paid",
  occurredAt: "2026-11-27T00:00:00.000Z",
  order: {
    id: "order_1",
    userId: "user_1",
    status: "pending",
    paymentStatus: "paid",
    revenueCents: 100,
    inkCostCents: 10,
    paperCostCents: 10,
    otherCostCents: 0,
  },
};

describe("n8n webhook delivery", () => {
  it("skips when the webhook is not configured", async () => {
    const result = await postOrderEvent({ url: undefined, secret: undefined, payload });
    expect(result).toMatchObject({ ok: false, skipped: true, attempts: 0 });
  });

  it("retries 500 and 429, and stops on a normal 4xx", async () => {
    const statuses = [500, 429, 200];
    const calls: string[] = [];
    const result = await postOrderEvent({
      url: "https://n8n.example.test/webhook/risograph",
      secret: "placeholder-secret",
      payload,
      sleep: async () => undefined,
      fetchImpl: async (_url, init) => {
        const headers = new Headers(init?.headers);
        calls.push(headers.get("x-event-id") ?? "");
        const status = statuses.shift() ?? 200;
        return new Response("{}", { status });
      },
    });
    expect(result).toMatchObject({ ok: true, attempts: 3 });
    expect(calls).toEqual(["evt_demo_1", "evt_demo_1", "evt_demo_1"]);

    const rejected = await postOrderEvent({
      url: "https://n8n.example.test/webhook/risograph",
      secret: "placeholder-secret",
      payload,
      sleep: async () => undefined,
      fetchImpl: async () => new Response("no", { status: 401 }),
    });
    expect(rejected).toMatchObject({ ok: false, attempts: 1, status: 401, skipped: false });
  });
});
