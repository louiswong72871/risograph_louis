import fs from "node:fs";
import path from "node:path";

import { exampleInkUnitPriceCents, examplePaperUnitPriceCents } from "@/lib/example-unit-prices";
import { INK_COLOR_IDS, readInkColorIds, type InkColorId } from "@/lib/ink-colors";
import { normalizeInkPlates } from "@/lib/order-plates";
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
import {
  demoSeedPaperStock,
  paperStockLabel,
  printSheetsForOrder,
  totalSheetsForJob,
  type PaperDeductionRecord,
  type PaperDeductionResult,
  type PaperMovement,
  type PaperOrderLink,
  type PaperStockRecord,
} from "@/lib/paper-inventory";
import type { PaperSize } from "@/lib/types";
import { hongKongOrderYear } from "@/lib/order-ref";
import { unpaidCancelCutoffIso } from "@/lib/payment-expiry";
import { canMarkPaidFrom } from "@/lib/profit";
import { DEMO_USERS, type Order, type OrderPatch, type OrderUpdateCondition, type Profile, type Role } from "@/lib/types";

type DemoDatabase = {
  orders: Order[];
  stripeEventIds: string[];
  roles: Record<string, Role>;
  contacts: Record<string, { phone: string | null; address: string | null; displayName?: string }>;
  inkStock: Record<InkColorId, InkStockRecord>;
  inkDeductions: Record<string, InkDeductionRecord>;
  inkMovements: InkMovement[];
  paperStock: PaperStockRecord[];
  paperDeductions: Record<string, PaperDeductionRecord>;
  paperMovements: PaperMovement[];
  paperLinks: Record<string, PaperOrderLink>;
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
      const existing = this.db.orders.find((item) => item.id === order.id);
      if (existing) {
        if (existing.userId !== order.userId || existing.r2ObjectKey !== order.r2ObjectKey) throw new Error("訂單識別碼已被使用。");
        return existing;
      }
      const year = hongKongOrderYear(order.createdAt);
      const maxSeq = this.db.orders
        .filter((item) => item.orderYear === year)
        .reduce((max, item) => Math.max(max, item.orderSeq), 0);
      const stored = normalizeOrder({
        ...order,
        orderYear: year,
        orderSeq: maxSeq + 1,
      });
      this.db.orders.push(stored);
      this.persist();
      return stored;
    });
  }

  update(id: string, patch: OrderPatch, condition?: OrderUpdateCondition): Promise<Order | null> {
    return this.run(() => {
      const order = this.db.orders.find((item) => item.id === id);
      if (!order) return null;
      if (condition?.paymentStatus !== undefined && order.paymentStatus !== condition.paymentStatus) return null;
      if (condition?.status !== undefined && order.status !== condition.status) return null;
      if (condition?.paymentProofObjectKey !== undefined && (order.paymentProofObjectKey ?? null) !== condition.paymentProofObjectKey) return null;
      if (patch.paymentProofObjectKey && order.paymentStatus !== "unpaid" && order.paymentStatus !== "awaiting_payme") return null;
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
      if (!order || !canMarkPaidFrom(order.paymentStatus)) return null;
      order.paymentStatus = "paid";
      order.stripeSessionId = sessionId;
      order.updatedAt = new Date().toISOString();
      this.persist();
      return { ...order };
    });
  }

  markCancelledIfUnpaid(id: string): Promise<Order | null> {
    return this.run(() => {
      const order = this.db.orders.find((item) => item.id === id);
      if (!order || order.paymentStatus !== "unpaid" || order.status !== "pending") return null;
      order.paymentStatus = "cancelled";
      order.updatedAt = new Date().toISOString();
      this.persist();
      return { ...order };
    });
  }

  cancelExpiredUnpaid(now: Date = new Date()): Promise<number> {
    return this.run(() => {
      const cutoff = unpaidCancelCutoffIso(now);
      let count = 0;
      for (const order of this.db.orders) {
        if (order.paymentStatus !== "unpaid" || order.status !== "pending") continue;
        if (order.createdAt > cutoff) continue;
        order.paymentStatus = "cancelled";
        order.updatedAt = now.toISOString();
        count += 1;
      }
      if (count > 0) this.persist();
      return count;
    });
  }

  listProfiles(): Promise<Profile[]> {
    return this.run(() => this.profiles());
  }

  getProfile(id: string): Promise<Profile | null> {
    return this.run(() => this.profiles().find((item) => item.id === id) ?? null);
  }

  updateProfile(
    id: string,
    patch: { displayName?: string; phone?: string | null; address?: string | null },
  ): Promise<Profile | null> {
    return this.run(() => {
      const profile = this.profiles().find((item) => item.id === id);
      if (!profile) return null;
      const current = this.db.contacts[id] ?? { phone: null, address: null };
      this.db.contacts[id] = {
        phone: patch.phone !== undefined ? patch.phone : current.phone,
        address: patch.address !== undefined ? patch.address : current.address,
        displayName: patch.displayName !== undefined ? patch.displayName : current.displayName,
      };
      this.persist();
      return {
        ...profile,
        displayName: patch.displayName ?? profile.displayName,
        phone: this.db.contacts[id].phone,
        address: this.db.contacts[id].address,
      };
    });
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
    unitPriceCents?: number | null;
    note?: string | null;
    createdBy: string | null;
  }): Promise<InkStockRecord> {
    return this.run(() => {
      const now = new Date().toISOString();
      const stock = this.db.inkStock[input.colorId];
      stock.remainingMl += input.quantityMl;
      if (input.hasDrum !== undefined) stock.hasDrum = input.hasDrum;
      if (input.unitPriceCents !== undefined) stock.unitPriceCents = input.unitPriceCents;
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
    unitPriceCents?: number | null;
  }): Promise<InkStockRecord> {
    return this.run(() => {
      const stock = this.db.inkStock[input.colorId];
      if (input.hasDrum !== undefined) stock.hasDrum = input.hasDrum;
      if (input.lowStockThresholdMl !== undefined) stock.lowStockThresholdMl = input.lowStockThresholdMl;
      if (input.unitPriceCents !== undefined) stock.unitPriceCents = input.unitPriceCents;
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

  listPaperStock(): Promise<PaperStockRecord[]> {
    return this.run(() => this.db.paperStock.map((item) => ({ ...item })));
  }

  createPaperStock(input: {
    size: PaperSize;
    gsm: number;
    colorType: string;
    remainingSheets: number;
    lowStockThresholdSheets: number;
    unitPriceCents?: number | null;
    createdBy: string | null;
    note?: string | null;
  }): Promise<PaperStockRecord> {
    return this.run(() => {
      const now = new Date().toISOString();
      const stock: PaperStockRecord = {
        id: crypto.randomUUID(),
        size: input.size,
        gsm: input.gsm,
        colorType: input.colorType,
        remainingSheets: input.remainingSheets,
        lowStockThresholdSheets: input.lowStockThresholdSheets,
        active: true,
        unitPriceCents: input.unitPriceCents !== undefined
          ? input.unitPriceCents
          : examplePaperUnitPriceCents({ size: input.size, gsm: input.gsm, colorType: input.colorType }),
        createdAt: now,
        updatedAt: now,
      };
      this.db.paperStock.push(stock);
      if (input.remainingSheets > 0) {
        this.db.paperMovements.push({
          id: crypto.randomUUID(),
          paperStockId: stock.id,
          kind: "in",
          quantitySheets: input.remainingSheets,
          orderId: null,
          note: input.note ?? null,
          createdAt: now,
          createdBy: input.createdBy,
        });
      }
      this.persist();
      return { ...stock };
    });
  }

  receivePaperInbound(input: {
    paperStockId: string;
    quantitySheets: number;
    unitPriceCents?: number | null;
    note?: string | null;
    createdBy: string | null;
  }): Promise<PaperStockRecord> {
    return this.run(() => {
      const stock = this.db.paperStock.find((item) => item.id === input.paperStockId);
      if (!stock) throw new Error("stock_missing");
      const now = new Date().toISOString();
      stock.remainingSheets += input.quantitySheets;
      if (input.unitPriceCents !== undefined) stock.unitPriceCents = input.unitPriceCents;
      stock.updatedAt = now;
      this.db.paperMovements.push({
        id: crypto.randomUUID(),
        paperStockId: stock.id,
        kind: "in",
        quantitySheets: input.quantitySheets,
        orderId: null,
        note: input.note ?? null,
        createdAt: now,
        createdBy: input.createdBy,
      });
      this.persist();
      return { ...stock };
    });
  }

  updatePaperSettings(input: {
    paperStockId: string;
    lowStockThresholdSheets?: number;
    active?: boolean;
    unitPriceCents?: number | null;
  }): Promise<PaperStockRecord> {
    return this.run(() => {
      const stock = this.db.paperStock.find((item) => item.id === input.paperStockId);
      if (!stock) throw new Error("stock_missing");
      if (input.lowStockThresholdSheets !== undefined) {
        stock.lowStockThresholdSheets = input.lowStockThresholdSheets;
      }
      if (input.active !== undefined) stock.active = input.active;
      if (input.unitPriceCents !== undefined) stock.unitPriceCents = input.unitPriceCents;
      stock.updatedAt = new Date().toISOString();
      this.persist();
      return { ...stock };
    });
  }

  listPaperLinks(): Promise<PaperOrderLink[]> {
    return this.run(() => Object.values(this.db.paperLinks).map((item) => ({ ...item })));
  }

  listPaperDeductions(): Promise<PaperDeductionRecord[]> {
    return this.run(() => Object.values(this.db.paperDeductions).map((item) => ({ ...item })));
  }

  assignPaperToOrder(input: PaperOrderLink): Promise<PaperOrderLink> {
    return this.run(() => {
      this.db.paperLinks[input.orderId] = { ...input };
      this.persist();
      return { ...input };
    });
  }

  deductPaperForOrder(order: Order): Promise<PaperDeductionResult> {
    return this.run(() => {
      if (this.db.paperDeductions[order.id]) {
        return { deducted: false, reason: "already_deducted" };
      }
      if (!shouldStockOut(order.status, false)) {
        return { deducted: false, reason: "status_not_stocked_out" };
      }
      const link = this.db.paperLinks[order.id];
      if (!link) return { deducted: false, reason: "no_paper_assigned" };
      const stock = this.db.paperStock.find((item) => item.id === link.paperStockId);
      if (!stock) return { deducted: false, reason: "stock_missing" };
      const now = new Date().toISOString();
      const printSheets = printSheetsForOrder(order.copyQuantity);
      const totalSheets = totalSheetsForJob(printSheets, link.wasteSheets);
      stock.remainingSheets -= totalSheets;
      stock.updatedAt = now;
      this.db.paperMovements.push({
        id: crypto.randomUUID(),
        paperStockId: stock.id,
        kind: "out",
        quantitySheets: totalSheets,
        orderId: order.id,
        note: link.sourceNote,
        createdAt: now,
        createdBy: null,
      });
      this.db.paperDeductions[order.id] = {
        orderId: order.id,
        paperStockId: stock.id,
        deductedAt: now,
        printSheets,
        wasteSheets: link.wasteSheets,
        totalSheets,
        statusAtDeduction: order.status === "completed" ? "completed" : "printing",
        sourceNote: link.sourceNote,
      };
      this.persist();
      return {
        deducted: true,
        paperStockId: stock.id,
        label: paperStockLabel(stock),
        printSheets,
        wasteSheets: link.wasteSheets,
        totalSheets,
        remainingSheets: stock.remainingSheets,
        sourceNote: link.sourceNote,
      };
    });
  }

  private profiles(): Profile[] {
    const known = new Map<string, Profile>([
      [DEMO_USERS.customer.id, { ...DEMO_USERS.customer, phone: null, address: null }],
      [DEMO_USERS.admin.id, { ...DEMO_USERS.admin, phone: null, address: null }],
    ]);
    for (const order of this.db.orders) {
      if (!order.userId) continue;
      if (!known.has(order.userId)) {
        known.set(order.userId, {
          id: order.userId,
          email: order.customerEmail,
          displayName: order.customerName,
          role: "customer",
          phone: order.customerPhone ?? null,
          address: null,
        });
      }
    }
    return [...known.values()].map((profile) => {
      const contact = this.db.contacts[profile.id];
      return {
        ...profile,
        role: this.db.roles[profile.id] ?? profile.role,
        displayName: contact?.displayName ?? profile.displayName,
        phone: contact?.phone ?? profile.phone ?? null,
        address: contact?.address ?? profile.address ?? null,
      };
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
  const now = new Date().toISOString();
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (!parsed || typeof parsed !== "object") return emptyDatabase(now, true);
    const record = parsed as Partial<DemoDatabase> & { inkStock?: unknown; paperStock?: unknown };
    const hasStock = record.inkStock !== undefined;
    const hasPaper = record.paperStock !== undefined;
    return {
      orders: Array.isArray(record.orders) ? assignMissingOrderRefs(record.orders.map(normalizeOrder)) : [],
      stripeEventIds: Array.isArray(record.stripeEventIds) ? record.stripeEventIds : [],
      roles: readRoles(record.roles),
      contacts: readContacts(record.contacts),
      inkStock: hasStock ? readInkStock(record.inkStock, now) : demoSeedInkStock(now),
      inkDeductions: readDeductions(record.inkDeductions),
      inkMovements: readMovements(record.inkMovements),
      paperStock: hasPaper ? readPaperStock(record.paperStock, now) : demoSeedPaperStock(now),
      paperDeductions: readPaperDeductions(record.paperDeductions),
      paperMovements: readPaperMovements(record.paperMovements),
      paperLinks: readPaperLinks(record.paperLinks),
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
      unitPriceCents: readStoredUnitPrice(item.unitPriceCents, exampleInkUnitPriceCents(colorId)),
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

function readContacts(
  value: unknown,
): Record<string, { phone: string | null; address: string | null; displayName?: string }> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const contacts: Record<string, { phone: string | null; address: string | null; displayName?: string }> = {};
  for (const [id, raw] of Object.entries(value)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as { phone?: unknown; address?: unknown; displayName?: unknown };
    contacts[id] = {
      phone: typeof item.phone === "string" ? item.phone : null,
      address: typeof item.address === "string" ? item.address : null,
      displayName: typeof item.displayName === "string" ? item.displayName : undefined,
    };
  }
  return contacts;
}

function normalizeOrder(value: Order): Order {
  const createdAt = typeof value.createdAt === "string" ? value.createdAt : new Date(0).toISOString();
  const orderYear =
    typeof value.orderYear === "number" && Number.isInteger(value.orderYear) && value.orderYear >= 1970
      ? value.orderYear
      : hongKongOrderYear(createdAt);
  const orderSeq =
    typeof value.orderSeq === "number" && Number.isInteger(value.orderSeq) && value.orderSeq >= 1 ? value.orderSeq : 0;
  const inkColorIds = readInkColorIds(value.inkColorIds);
  return {
    ...value,
    createdAt,
    orderYear,
    orderSeq,
    inkColorIds,
    inkPlates: normalizeInkPlates(value.inkPlates, inkColorIds).map((plate, index) => {
      if (index === 0 && !plate.r2ObjectKey && value.r2ObjectKey) {
        return {
          ...plate,
          r2ObjectKey: value.r2ObjectKey,
          fileName: plate.fileName ?? value.fileName,
        };
      }
      return plate;
    }),
    customerPhone: value.customerPhone ?? null,
    guestAccessTokenHash: value.guestAccessTokenHash ?? null,
    fulfillmentMethod: value.fulfillmentMethod === "meetup" || value.fulfillmentMethod === "pickup" || value.fulfillmentMethod === "mail" ? value.fulfillmentMethod : null,
    fulfillAddress: value.fulfillAddress ?? null,
    fulfillAt: typeof value.fulfillAt === "string" && value.fulfillAt ? value.fulfillAt : null,
    inkCostSource: readCostSource(value.inkCostSource),
    paperCostSource: readCostSource(value.paperCostSource),
  };
}

/** Fill missing demo order_seq values per Hong Kong year (stable for already-numbered rows). */
function assignMissingOrderRefs(orders: Order[]): Order[] {
  const maxByYear = new Map<number, number>();
  for (const order of orders) {
    if (order.orderSeq >= 1) {
      maxByYear.set(order.orderYear, Math.max(maxByYear.get(order.orderYear) ?? 0, order.orderSeq));
    }
  }
  return orders.map((order) => {
    if (order.orderSeq >= 1) return order;
    const next = (maxByYear.get(order.orderYear) ?? 0) + 1;
    maxByYear.set(order.orderYear, next);
    return { ...order, orderSeq: next };
  });
}

function readCostSource(value: unknown): "pending" | "usage" | "manual" {
  return value === "usage" || value === "manual" ? value : "pending";
}

function readStoredUnitPrice(value: unknown, fallback: number | null): number | null {
  if (value === undefined) return fallback;
  if (value === null) return null;
  if (typeof value === "number" && Number.isInteger(value) && value >= 0) return value;
  return fallback;
}

function emptyDatabase(now: string, seedDemoStock: boolean): DemoDatabase {
  return {
    orders: [],
    stripeEventIds: [],
    roles: {},
    contacts: {},
    inkStock: seedDemoStock ? demoSeedInkStock(now) : emptyInkStock(now),
    inkDeductions: {},
    inkMovements: [],
    paperStock: seedDemoStock ? demoSeedPaperStock(now) : [],
    paperDeductions: {},
    paperMovements: [],
    paperLinks: {},
  };
}

function readPaperStock(value: unknown, now: string): PaperStockRecord[] {
  if (!Array.isArray(value)) return [];
  const stocks: PaperStockRecord[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<PaperStockRecord>;
    const size = item.size;
    if (size !== "A3" && size !== "A4" && size !== "A5" && size !== "A6" && size !== "B4" && size !== "B5" && size !== "custom") {
      continue;
    }
    if (typeof item.gsm !== "number" || !Number.isInteger(item.gsm) || item.gsm <= 0) continue;
    if (typeof item.colorType !== "string" || item.colorType.trim().length === 0) continue;
    const id = typeof item.id === "string" && item.id.length > 0 ? item.id : crypto.randomUUID();
    if (seen.has(id)) continue;
    seen.add(id);
    stocks.push({
      id,
      size,
      gsm: item.gsm,
      colorType: item.colorType.trim(),
      remainingSheets: Number.isInteger(item.remainingSheets) ? (item.remainingSheets as number) : 0,
      lowStockThresholdSheets:
        typeof item.lowStockThresholdSheets === "number" &&
        Number.isInteger(item.lowStockThresholdSheets) &&
        item.lowStockThresholdSheets >= 0
          ? item.lowStockThresholdSheets
          : 50,
      active: item.active !== false,
      unitPriceCents: readStoredUnitPrice(
        item.unitPriceCents,
        examplePaperUnitPriceCents({ size, gsm: item.gsm, colorType: item.colorType.trim() }),
      ),
      createdAt: typeof item.createdAt === "string" ? item.createdAt : now,
      updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : now,
    });
  }
  return stocks;
}

function readPaperDeductions(value: unknown): Record<string, PaperDeductionRecord> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const deductions: Record<string, PaperDeductionRecord> = {};
  for (const [orderId, raw] of Object.entries(value)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<PaperDeductionRecord>;
    const status =
      item.statusAtDeduction === "completed" ? "completed" : item.statusAtDeduction === "printing" ? "printing" : null;
    if (
      !status ||
      typeof item.paperStockId !== "string" ||
      typeof item.printSheets !== "number" ||
      !Number.isInteger(item.printSheets) ||
      item.printSheets <= 0 ||
      typeof item.wasteSheets !== "number" ||
      !Number.isInteger(item.wasteSheets) ||
      item.wasteSheets < 0 ||
      typeof item.totalSheets !== "number" ||
      !Number.isInteger(item.totalSheets) ||
      item.totalSheets <= 0
    ) {
      continue;
    }
    deductions[orderId] = {
      orderId,
      paperStockId: item.paperStockId,
      deductedAt: typeof item.deductedAt === "string" ? item.deductedAt : new Date(0).toISOString(),
      printSheets: item.printSheets,
      wasteSheets: item.wasteSheets,
      totalSheets: item.totalSheets,
      statusAtDeduction: status,
      sourceNote: typeof item.sourceNote === "string" ? item.sourceNote : null,
    };
  }
  return deductions;
}

function readPaperMovements(value: unknown): PaperMovement[] {
  if (!Array.isArray(value)) return [];
  const movements: PaperMovement[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<PaperMovement>;
    if (item.kind !== "in" && item.kind !== "out") continue;
    if (typeof item.paperStockId !== "string" || item.paperStockId.length === 0) continue;
    if (typeof item.quantitySheets !== "number" || !Number.isInteger(item.quantitySheets) || item.quantitySheets <= 0) {
      continue;
    }
    movements.push({
      id: typeof item.id === "string" ? item.id : crypto.randomUUID(),
      paperStockId: item.paperStockId,
      kind: item.kind,
      quantitySheets: item.quantitySheets,
      orderId: typeof item.orderId === "string" ? item.orderId : null,
      note: typeof item.note === "string" ? item.note : null,
      createdAt: typeof item.createdAt === "string" ? item.createdAt : new Date(0).toISOString(),
      createdBy: typeof item.createdBy === "string" ? item.createdBy : null,
    });
  }
  return movements;
}

function readPaperLinks(value: unknown): Record<string, PaperOrderLink> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const links: Record<string, PaperOrderLink> = {};
  for (const [orderId, raw] of Object.entries(value)) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Partial<PaperOrderLink>;
    if (typeof item.paperStockId !== "string" || item.paperStockId.length === 0) continue;
    if (typeof item.wasteSheets !== "number" || !Number.isInteger(item.wasteSheets) || item.wasteSheets < 0) continue;
    links[orderId] = {
      orderId,
      paperStockId: item.paperStockId,
      wasteSheets: item.wasteSheets,
      sourceNote: typeof item.sourceNote === "string" ? item.sourceNote : null,
      chosenAt: typeof item.chosenAt === "string" ? item.chosenAt : new Date(0).toISOString(),
    };
  }
  return links;
}

function byNewest(a: Order, b: Order): number {
  return b.createdAt.localeCompare(a.createdAt);
}
