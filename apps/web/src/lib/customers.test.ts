import { describe, expect, it } from "vitest";

import { customerRecord, getCustomer, listCustomers, setCustomerRole } from "@/lib/orders-service";
import type { OrderRepository } from "@/lib/orders-repo";
import type { Order, Profile, Role } from "@/lib/types";

const customerId = "11111111-1111-4111-8111-111111111111";
const otherId = "33333333-3333-4333-8333-333333333333";

function order(patch: Partial<Order> & Pick<Order, "id" | "paymentStatus" | "revenueCents">): Order {
  return {
    orderYear: 2026,
    orderSeq: 1,
    userId: customerId,
    customerEmail: "a@example.com",
    customerName: "A",
    paperSize: "A4",
    widthMm: null,
    heightMm: null,
    inkColorCount: 1,
    inkColorIds: ["black"],
    copyQuantity: 20,
    r2ObjectKey: null,
    fileName: "file.pdf",
    status: "pending",
    stripeSessionId: null,
    inkCostCents: 0,
    paperCostCents: 0,
    otherCostCents: 0,
    createdAt: "2026-11-27T00:00:00.000Z",
    updatedAt: "2026-11-27T00:00:00.000Z",
    ...patch,
  };
}

function profiles(role: Role = "customer"): Profile[] {
  return [{ id: customerId, email: "a@example.com", displayName: "A", role }];
}

function repo(foundProfiles: Profile[], foundOrders: Order[]): OrderRepository {
  return {
    async listForUser() {
      return [];
    },
    async listAll() {
      return foundOrders;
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
    async markCancelledIfUnpaid() {
      return null;
    },
    async cancelExpiredUnpaid() {
      return 0;
    },
    async listProfiles() {
      return foundProfiles.map((profile) => ({ ...profile }));
    },
    async getProfile(id) {
      return foundProfiles.find((item) => item.id === id) ?? null;
    },
    async updateProfile(id, patch) {
      const profile = foundProfiles.find((item) => item.id === id);
      if (!profile) return null;
      if (patch.displayName !== undefined) profile.displayName = patch.displayName;
      if (patch.phone !== undefined) profile.phone = patch.phone;
      if (patch.address !== undefined) profile.address = patch.address;
      return { ...profile };
    },
    async updateRole(id, role) {
      const profile = foundProfiles.find((item) => item.id === id);
      if (!profile) return null;
      profile.role = role;
      return { ...profile };
    },
  };
}

const orders = [
  order({ id: "paid", paymentStatus: "paid", revenueCents: 10_000, createdAt: "2026-11-27T00:00:00.000Z" }),
  order({ id: "demo", paymentStatus: "demo", revenueCents: 5_000, createdAt: "2026-11-28T00:00:00.000Z" }),
  order({ id: "unpaid", paymentStatus: "unpaid", revenueCents: 99_900, createdAt: "2026-11-26T00:00:00.000Z" }),
  order({
    id: "other",
    userId: otherId,
    paymentStatus: "paid",
    revenueCents: 7_000,
    createdAt: "2026-11-29T00:00:00.000Z",
  }),
];

describe("customer detail", () => {
  it("counts every order and sums only paid and demo revenue", () => {
    const record = customerRecord(profiles()[0], orders);
    expect(record.orderCount).toBe(3);
    expect(record.realizedRevenueCents).toBe(15_000);
  });

  it("returns the same realized revenue on the list and the detail", async () => {
    const store = repo(profiles(), orders);
    const listed = await listCustomers(store);
    const detail = await getCustomer(customerId, store);
    expect(detail?.customer.realizedRevenueCents).toBe(listed[0]?.realizedRevenueCents);
    expect(detail?.customer.orderCount).toBe(listed[0]?.orderCount);
    expect(detail?.orders.map((item) => item.id)).toEqual(["demo", "paid", "unpaid"]);
  });

  it("returns null when the profile is missing", async () => {
    const detail = await getCustomer("missing", repo([], orders));
    expect(detail).toBeNull();
  });
});

describe("customer role change", () => {
  it("refuses to turn the last admin into a customer", async () => {
    const store = repo(profiles("admin"), []);
    const result = await setCustomerRole(customerId, "customer", store);
    expect(result).toMatchObject({ ok: false, status: 409 });
    const [stored] = await store.listProfiles();
    expect(stored?.role).toBe("admin");
  });

  it("demotes an admin when another admin remains", async () => {
    const store = repo(
      [...profiles("admin"), { id: otherId, email: "b@example.com", displayName: "B", role: "admin" }],
      [],
    );
    const result = await setCustomerRole(customerId, "customer", store);
    expect(result).toMatchObject({ ok: true, data: { profile: { id: customerId, role: "customer" } } });
    const stored = (await store.listProfiles()).find((profile) => profile.id === customerId);
    expect(stored?.role).toBe("customer");
  });

  it("rejects a role other than customer or admin", async () => {
    const store = repo(profiles(), []);
    for (const role of ["owner", "ADMIN", "", null, undefined, 1]) {
      expect(await setCustomerRole(customerId, role, store)).toMatchObject({ ok: false, status: 400 });
    }
    const [stored] = await store.listProfiles();
    expect(stored?.role).toBe("customer");
  });

  it("returns the current profile when the role is unchanged", async () => {
    const lastAdmin = await setCustomerRole(customerId, "admin", repo(profiles("admin"), []));
    expect(lastAdmin).toMatchObject({ ok: true, data: { profile: { id: customerId, role: "admin" } } });
    const customer = await setCustomerRole(customerId, "customer", repo(profiles("customer"), []));
    expect(customer).toMatchObject({ ok: true, data: { profile: { id: customerId, role: "customer" } } });
  });

  it("returns 404 for a missing profile", async () => {
    expect(await setCustomerRole("missing", "admin", repo(profiles(), []))).toMatchObject({ ok: false, status: 404 });
  });
});
