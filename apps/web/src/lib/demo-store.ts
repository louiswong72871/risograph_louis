import fs from "node:fs";
import path from "node:path";

import { INK_COLOR_IDS, readInkColorIds, type InkColorId } from "@/lib/ink-colors";
import {
  demoSeedInkStock,
  emptyInkStock,
  shouldStockOut,
  usageMlPerColor,
  type InkDeductionRecord,
  type InkDeductionResult,
  type InkMovement,
  type InkStockRecord,
} from "@/lib/ink-inventory";
import { isUnsettledPayment } from "@/lib/profit";
import { DEMO_USERS, type Order, type OrderPatch, type Profile, type Role } from "@/lib/types";

type DemoDatabase = {
  orders: Order[];
  stripeEventIds: string[];
  roles: Record<string, Role>;
  inkStock: Record<InkColorId, InkStockRecord>;
  inkDeductions: Record<string, InkDeductionRecord>;
  inkMovements: InkMovement[];
};

export class DemoOrderRepository {
  private queue: Promise<void> = Promise.resolve();
  private db: DemoDatabase;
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
      const stored = normalizeOrder(order);
      this.db.orders.push(stored);
      this.persist();
      return stored;
    });
  }

  update(id: string, patch: OrderPatch): Promise<Order | null> {
    return this.run(() => {
      const order = this.db.orders.find((item) => item.id === id);
      if (!order) return null;
      Object.assign(order, patch, { updatedAt: new Date().toISOString() });
      this.persist();
      return { ...order };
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
      return { ...order };
    });
  }

  listProfiles(): Promise<Profile[]> {
    return this.run(() => this.profiles());
  }

  updateRole(id: string, role: Role): Promise<Profile | null> {
    return this.run(() => {
      const profile = this.profiles().find((item) => item.id === id);
      if (!profile) return null;
      this.db.roles[id] = role;
      this.persist();
      return { ...profile, role };
    });
  }

  listInkStock(): Promise<InkStockRecord[]> {
    return this.run(() => INK_COLOR_IDS.map((colorId) => ({ ...this.db.inkStock[colorId] })));
  }

  receiveInkInbound(input: {
    colorId: InkColorId;
    quantityMl: number;
    hasDrum?: boolean;
    note?: string | null;
    createdBy: string | null;
  }): Promise<InkStockRecord> {
    return this.run(() => {
      const now = new Date().toISOString();
      const stock = this.db.inkStock[input.colorId];
      stock.remainingMl += input.quantityMl;
      if (input.hasDrum !== undefined) stock.hasDrum = input.hasDrum;
      stock.updatedAt = now;
      this.db.inkMovements.push({
        id: crypto.randomUUID(),
        colorId: input.colorId,
        kind: "in",
        quantityMl: input.quantityMl,
        orderId: null,
        note: input.note ?? null,
        createdAt: now,
        createdBy: input.createdBy,
      });
      this.persist();
      return { ...stock };
    });
  }

  updateInkSettings(input: {
    colorId: InkColorId;
    hasDrum?: boolean;
    lowStockThresholdMl?: number;
  }): Promise<InkStockRecord> {
    return this.run(() => {
      const stock = this.db.inkStock[input.colorId];
      if (input.hasDrum !== undefined) stock.hasDrum = input.hasDrum;
      if (input.lowStockThresholdMl !== undefined) stock.lowStockThresholdMl = input.lowStockThresholdMl;
      stock.updatedAt = new Date().toISOString();
      this.persist();
      return { ...stock };
    });
  }

  deductInkForOrder(order: Order): Promise<InkDeductionResult> {
    return this.run(() => {
      if (this.db.inkDeductions[order.id]) {
        return { deducted: false, reason: "already_deducted" };
      }
      if (!shouldStockOut(order.status, false)) {
        return { deducted: false, reason: "status_not_stocked_out" };
      }
      const colorIds = readInkColorIds(order.inkColorIds);
      if (colorIds.length === 0) {
        return { deducted: false, reason: "no_colors" };
      }
      const now = new Date().toISOString();
      const usage = usageMlPerColor(order.copyQuantity);
      const remainingMl: Partial<Record<InkColorId, number>> = {};
      for (const colorId of colorIds) {
        const stock = this.db.inkStock[colorId];
        stock.remainingMl -= usage;
        stock.updatedAt = now;
        remainingMl[colorId] = stock.remainingMl;
        this.db.inkMovements.push({
          id: crypto.randomUUID(),
          colorId,
          kind: "out",
          quantityMl: usage,
          orderId: order.id,
          note: null,
          createdAt: now,
          createdBy: null,
        });
      }
      this.db.inkDeductions[order.id] = {
        orderId: order.id,
        deductedAt: now,
        usageMlPerColor: usage,
        statusAtDeduction: order.status === "completed" ? "completed" : "printing",
        colorIds,
      };
      this.persist();
      return { deducted: true, usageMlPerColor: usage, colorIds, remainingMl };
    });
  }

  private profiles(): Profile[] {
    const known = new Map<string, Profile>([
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
    return [...known.values()].map((profile) => ({ ...profile, role: this.db.roles[profile.id] ?? profile.role }));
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
  const now = new Date().toISOString();
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (!parsed || typeof parsed !== "object") return emptyDatabase(now, true);
    const record = parsed as Partial<DemoDatabase> & { inkStock?: unknown };
    const hasStock = record.inkStock !== undefined;
    return {
      orders: Array.isArray(record.orders) ? record.orders.map(normalizeOrder) : [],
      stripeEventIds: Array.isArray(record.stripeEventIds) ? record.stripeEventIds : [],
      roles: readRoles(record.roles),
      inkStock: hasStock ? readInkStock(record.inkStock, now) : demoSeedInkStock(now),
      inkDeductions: readDeductions(record.inkDeductions),
      inkMovements: readMovements(record.inkMovements),
    };
  } catch {
    return emptyDatabase(now, true);
  }
}

function readRoles(value: unknown): Record<string, Role> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const roles: Record<string, Role> = {};
  for (const [id, role] of Object.entries(value)) {
    if (role === "customer" || role === "admin") roles[id] = role;
  }
  return roles;
}

function readInkStock(value: unknown, now: string): Record<InkColorId, InkStockRecord> {
  const stock = emptyInkStock(now);
  if (!value || typeof value !== "object" || Array.isArray(value)) return stock;
  for (const colorId of INK_COLOR_IDS) {
    const raw = (value as Record<string, unknown>)[colorId];
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<InkStockRecord>;
    stock[colorId] = {
      colorId,
      hasDrum: item.hasDrum === true,
      remainingMl: Number.isInteger(item.remainingMl) ? (item.remainingMl as number) : 0,
      lowStockThresholdMl:
        typeof item.lowStockThresholdMl === "number" && Number.isInteger(item.lowStockThresholdMl) && item.lowStockThresholdMl >= 0
          ? item.lowStockThresholdMl
          : stock[colorId].lowStockThresholdMl,
      updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : now,
    };
  }
  return stock;
}

function readDeductions(value: unknown): Record<string, InkDeductionRecord> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const deductions: Record<string, InkDeductionRecord> = {};
  for (const [orderId, raw] of Object.entries(value)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<InkDeductionRecord>;
    const status = item.statusAtDeduction === "completed" ? "completed" : item.statusAtDeduction === "printing" ? "printing" : null;
    if (!status || typeof item.usageMlPerColor !== "number" || !Number.isInteger(item.usageMlPerColor) || item.usageMlPerColor <= 0) {
      continue;
    }
    deductions[orderId] = {
      orderId,
      deductedAt: typeof item.deductedAt === "string" ? item.deductedAt : new Date(0).toISOString(),
      usageMlPerColor: item.usageMlPerColor,
      statusAtDeduction: status,
      colorIds: readInkColorIds(item.colorIds),
    };
  }
  return deductions;
}

function readMovements(value: unknown): InkMovement[] {
  if (!Array.isArray(value)) return [];
  const movements: InkMovement[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<InkMovement>;
    if (item.kind !== "in" && item.kind !== "out") continue;
    if (!item.colorId || !INK_COLOR_IDS.includes(item.colorId)) continue;
    if (typeof item.quantityMl !== "number" || !Number.isInteger(item.quantityMl) || item.quantityMl <= 0) continue;
    movements.push({
      id: typeof item.id === "string" ? item.id : crypto.randomUUID(),
      colorId: item.colorId,
      kind: item.kind,
      quantityMl: item.quantityMl,
      orderId: typeof item.orderId === "string" ? item.orderId : null,
      note: typeof item.note === "string" ? item.note : null,
      createdAt: typeof item.createdAt === "string" ? item.createdAt : new Date(0).toISOString(),
      createdBy: typeof item.createdBy === "string" ? item.createdBy : null,
    });
  }
  return movements;
}

function normalizeOrder(value: Order): Order {
  return {
    ...value,
    inkColorIds: readInkColorIds(value.inkColorIds),
  };
}

function emptyDatabase(now: string, seedDemoStock: boolean): DemoDatabase {
  return {
    orders: [],
    stripeEventIds: [],
    roles: {},
    inkStock: seedDemoStock ? demoSeedInkStock(now) : emptyInkStock(now),
    inkDeductions: {},
    inkMovements: [],
  };
}

function byNewest(a: Order, b: Order): number {
  return b.createdAt.localeCompare(a.createdAt);
}
