import fs from "node:fs";
import path from "node:path";

import { isUnsettledPayment } from "@/lib/profit";
import { DEMO_USERS, type Order, type OrderPatch, type Role } from "@/lib/types";

type DemoProfile = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
};

type DemoDatabase = {
  orders: Order[];
  stripeEventIds: string[];
};

const EMPTY: DemoDatabase = { orders: [], stripeEventIds: [] };

export class DemoOrderRepository {
  private queue: Promise<void> = Promise.resolve();
  private db: DemoDatabase = EMPTY;
  private readonly filePath: string;

  constructor(filePath = path.join(process.cwd(), ".data", "demo-db.json")) {
    this.filePath = filePath;
    this.db = readDatabase(filePath);
  }

  listForUser(userId: string): Promise<Order[]> {
    return this.run(() => this.db.orders.filter((order) => order.userId === userId).sort(byNewest));
  }

  listAll(): Promise<Order[]> {
    return this.run(() => [...this.db.orders].sort(byNewest));
  }

  get(id: string): Promise<Order | null> {
    return this.run(() => this.db.orders.find((order) => order.id === id) ?? null);
  }

  insert(order: Order): Promise<Order> {
    return this.run(() => {
      this.db.orders.push(order);
      this.persist();
      return order;
    });
  }

  update(id: string, patch: OrderPatch): Promise<Order | null> {
    return this.run(() => {
      const order = this.db.orders.find((item) => item.id === id);
      if (!order) return null;
      Object.assign(order, patch, { updatedAt: new Date().toISOString() });
      this.persist();
      return order;
    });
  }

  hasStripeEvent(eventId: string): Promise<boolean> {
    return this.run(() => this.db.stripeEventIds.includes(eventId));
  }

  recordStripeEvent(eventId: string, orderId: string): Promise<void> {
    return this.run(() => {
      if (!this.db.stripeEventIds.includes(eventId)) {
        this.db.stripeEventIds.push(eventId);
        this.persist();
      }
      if (orderId.length === 0) return;
    });
  }

  markPaidIfUnpaid(id: string, sessionId: string): Promise<Order | null> {
    return this.run(() => {
      const order = this.db.orders.find((item) => item.id === id);
      if (!order || !isUnsettledPayment(order.paymentStatus)) return null;
      order.paymentStatus = "paid";
      order.stripeSessionId = sessionId;
      order.updatedAt = new Date().toISOString();
      this.persist();
      return order;
    });
  }

  listProfiles(): Promise<DemoProfile[]> {
    return this.run(() => {
      const known = new Map<string, DemoProfile>([
        [DEMO_USERS.customer.id, DEMO_USERS.customer],
        [DEMO_USERS.admin.id, DEMO_USERS.admin],
      ]);
      for (const order of this.db.orders) {
        if (!known.has(order.userId)) {
          known.set(order.userId, {
            id: order.userId,
            email: order.customerEmail,
            displayName: order.customerName,
            role: "customer",
          });
        }
      }
      return [...known.values()];
    });
  }

  private run<T>(fn: () => T): Promise<T> {
    const result = this.queue.then(fn, fn);
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  private persist() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.db, null, 2));
  }
}

function readDatabase(filePath: string): DemoDatabase {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (!parsed || typeof parsed !== "object") return { orders: [], stripeEventIds: [] };
    const record = parsed as Partial<DemoDatabase>;
    return {
      orders: Array.isArray(record.orders) ? record.orders : [],
      stripeEventIds: Array.isArray(record.stripeEventIds) ? record.stripeEventIds : [],
    };
  } catch {
    return { orders: [], stripeEventIds: [] };
  }
}

function byNewest(a: Order, b: Order): number {
  return b.createdAt.localeCompare(a.createdAt);
}
