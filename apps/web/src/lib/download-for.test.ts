import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { hasDemoUpload, readDemoUpload, saveDemoUpload } from "@/lib/demo-uploads";
import {
  DEMO_NO_ARTWORK_BYTES_MESSAGE,
  STORED_DEMO_ARTWORK_MESSAGE,
  downloadFor,
  fileContentFor,
} from "@/lib/orders-service";
import type { OrderRepository } from "@/lib/orders-repo";
import type { Actor, Order } from "@/lib/types";

const owner: Actor = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "a@example.com",
  displayName: "A",
  role: "customer",
  source: "supabase",
};

const stranger: Actor = {
  id: "99999999-9999-4999-8999-999999999999",
  email: "b@example.com",
  displayName: "B",
  role: "customer",
  source: "supabase",
};

const admin: Actor = {
  id: "88888888-8888-4888-8888-888888888888",
  email: "admin@example.com",
  displayName: "Admin",
  role: "admin",
  source: "supabase",
};

const orderId = "22222222-2222-4222-8222-222222222222";

function orderFixture(overrides: Partial<Order> = {}): Order {
  return {
    id: orderId,
    orderYear: 2026,
    orderSeq: 1,
    userId: owner.id,
    customerEmail: owner.email,
    customerName: owner.displayName,
    paperSize: "A4",
    widthMm: null,
    heightMm: null,
    inkColorCount: 1,
    inkColorIds: ["black"],
    copyQuantity: 20,
    r2ObjectKey: `orders/${owner.id}/abc-file.pdf`,
    fileName: "file.pdf",
    status: "pending",
    paymentStatus: "unpaid",
    stripeSessionId: null,
    revenueCents: 29_000,
    inkCostCents: 2_800,
    paperCostCents: 4_500,
    otherCostCents: 0,
    createdAt: "2026-11-27T00:00:00.000Z",
    updatedAt: "2026-11-27T00:00:00.000Z",
    ...overrides,
  };
}

function repo(found: Order | null): OrderRepository {
  return {
    async listForUser() {
      return [];
    },
    async listAll() {
      return [];
    },
    async get() {
      return found;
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
    async markCancelledIfUnpaid() {
      return null;
    },
    async cancelExpiredUnpaid() {
      return 0;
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

const demo = { demoMode: true, r2: false } as const;

describe("order file download", () => {
  it("does not sign a key that belongs to another user", async () => {
    const order = orderFixture({
      r2ObjectKey: "orders/33333333-3333-4333-8333-333333333333/file.pdf",
    });
    const result = await downloadFor(owner, order.id, repo(order), demo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.hasStoredFile).toBe(false);
    expect(result.data.downloadUrl).toBeNull();
    expect(result.data.contentPath).toBeNull();
    expect(result.data.fileName).toBe("file.pdf");
    expect(result.data.message).toBe(DEMO_NO_ARTWORK_BYTES_MESSAGE);
  });

  it("lets the owning customer see a filename-only demo order without faking a file", async () => {
    const result = await downloadFor(owner, orderId, repo(orderFixture()), demo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.demo).toBe(true);
    expect(result.data.hasStoredFile).toBe(false);
    expect(result.data.downloadUrl).toBeNull();
    expect(result.data.contentPath).toBeNull();
    expect(result.data.fileName).toBe("file.pdf");
    expect(result.data.message).toBe(DEMO_NO_ARTWORK_BYTES_MESSAGE);
  });

  it("does not let another customer inspect or download the file", async () => {
    const found = orderFixture();
    const meta = await downloadFor(stranger, orderId, repo(found), demo);
    expect(meta.ok).toBe(false);
    if (meta.ok) return;
    expect(meta.status).toBe(403);
    expect(meta.error).toBe("不能查看別人的稿件。");

    const content = await fileContentFor(stranger, orderId, repo(found), demo);
    expect(content.ok).toBe(false);
    if (content.ok) return;
    expect(content.status).toBe(403);
  });

  it("lets a shop admin inspect a customer order file", async () => {
    const result = await downloadFor(admin, orderId, repo(orderFixture()), demo);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.fileName).toBe("file.pdf");
  });

  it("returns not found when the order has no artwork name or key", async () => {
    const result = await downloadFor(
      owner,
      orderId,
      repo(orderFixture({ fileName: null, r2ObjectKey: null })),
      demo,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.status).toBe(404);
    expect(result.error).toBe("這張訂單沒有稿件。");
  });

  it("lets the owner read a stored demo file and still blocks another customer", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "riso-demo-uploads-"));
    try {
      const found = orderFixture();
      const objectKey = found.r2ObjectKey as string;
      const saved = await saveDemoUpload({
        objectKey,
        userId: owner.id,
        contentType: "application/pdf",
        bytes: new Uint8Array(Buffer.from("%PDF-1.4 demo")),
        root,
      });
      expect(saved.ok).toBe(true);

      const hasFile = (key: string) => hasDemoUpload(key, root);
      const readFile = (key: string) => readDemoUpload(key, root);

      const meta = await downloadFor(owner, orderId, repo(found), { ...demo, hasDemoFile: hasFile });
      expect(meta.ok).toBe(true);
      if (!meta.ok) return;
      expect(meta.data.hasStoredFile).toBe(true);
      expect(meta.data.downloadUrl).toBeNull();
      expect(meta.data.contentPath).toBe(`/api/orders/${orderId}/file/content`);
      expect(meta.data.message).toBe(STORED_DEMO_ARTWORK_MESSAGE);

      const content = await fileContentFor(owner, orderId, repo(found), { ...demo, readDemoFile: readFile });
      expect(content.ok).toBe(true);
      if (!content.ok) return;
      expect(content.data.contentType).toBe("application/pdf");
      expect(content.data.fileName).toBe("file.pdf");
      expect(Buffer.from(content.data.bytes).toString()).toContain("%PDF-1.4");

      const denied = await fileContentFor(stranger, orderId, repo(found), { ...demo, readDemoFile: readFile });
      expect(denied.ok).toBe(false);
      if (denied.ok) return;
      expect(denied.status).toBe(403);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("does not invent file bytes when a demo order only has a name", async () => {
    const content = await fileContentFor(owner, orderId, repo(orderFixture()), {
      ...demo,
      readDemoFile: async () => null,
    });
    expect(content.ok).toBe(false);
    if (content.ok) return;
    expect(content.status).toBe(404);
    expect(content.error).toBe(DEMO_NO_ARTWORK_BYTES_MESSAGE);
  });

  it("returns an authenticated content path for the owner when R2 is configured, never a public URL, never for another customer", async () => {
    const found = orderFixture();
    const live = {
      demoMode: false,
      r2: true,
    };
    const meta = await downloadFor(owner, orderId, repo(found), live);
    expect(meta.ok).toBe(true);
    if (!meta.ok) return;
    expect(meta.data.hasStoredFile).toBe(true);
    expect(meta.data.downloadUrl).toBeNull();
    expect(meta.data.expiresIn).toBe(0);
    expect(meta.data.contentPath).toBe(`/api/orders/${orderId}/file/content`);
    expect(meta.data.demo).toBe(false);

    const denied = await downloadFor(stranger, orderId, repo(found), live);
    expect(denied.ok).toBe(false);
    if (denied.ok) return;
    expect(denied.status).toBe(403);
  });
  it("lets a guest with the token see their file and blocks another token", async () => {
    const guestKey = "orders/guest-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/abc-file.pdf";
    const { hashGuestAccessToken } = await import("@/lib/guest-order");
    const token = "guest-token-value-for-test-000000000000";
    const realHash = await hashGuestAccessToken(token);
    const guestOrder = orderFixture({
      userId: null,
      customerName: "訪客",
      customerEmail: "guest@example.com",
      customerPhone: "91234567",
      guestAccessTokenHash: realHash,
      r2ObjectKey: guestKey,
    });
    const ok = await downloadFor(null, orderId, repo(guestOrder), demo, token);
    expect(ok.ok).toBe(true);
    const denied = await downloadFor(null, orderId, repo(guestOrder), demo, "other-token-value-for-test-111111111");
    expect(denied.ok).toBe(false);
    const strangerDenied = await downloadFor(stranger, orderId, repo(guestOrder), demo, null);
    expect(strangerDenied.ok).toBe(false);
    const adminAllowed = await downloadFor(admin, orderId, repo(guestOrder), demo, null);
    expect(adminAllowed.ok).toBe(true);
  });
});
