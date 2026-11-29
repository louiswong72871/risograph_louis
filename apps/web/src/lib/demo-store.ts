import { isUnsettledPayment } from "@/lib/profit";
import { DEMO_USERS, type Order, type OrderPatch, type Profile, type Role } from "@/lib/types";

type DemoDatabase = {
  orders: Order[];
  stripeEventIds: string[];
  roles: Record<string, Role>;
};

type DemoKv = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
};

type DemoPersist = {
  read(): Promise<DemoDatabase>;
  write(db: DemoDatabase): Promise<void>;
};

const DEMO_KV_KEY = "demo-db";

export class DemoOrderRepository {
  private queue: Promise<void> = Promise.resolve();
  private db: DemoDatabase | null = null;
  private readonly persist: DemoPersist;

  constructor(persist: DemoPersist = createDemoPersist()) {
    this.persist = persist;
  }

  listForUser(userId: string): Promise<Order[]> {
    return this.run((db) => db.orders.filter((order) => order.userId === userId).sort(byNewest));
  }

  listAll(): Promise<Order[]> {
    return this.run((db) => [...db.orders].sort(byNewest));
  }

  get(id: string): Promise<Order | null> {
    return this.run((db) => db.orders.find((order) => order.id === id) ?? null);
  }

  insert(order: Order): Promise<Order> {
    return this.run(async (db) => {
      db.orders.push(order);
      await this.persist.write(db);
      return order;
    });
  }

  update(id: string, patch: OrderPatch): Promise<Order | null> {
    return this.run(async (db) => {
      const order = db.orders.find((item) => item.id === id);
      if (!order) return null;
      Object.assign(order, patch, { updatedAt: new Date().toISOString() });
      await this.persist.write(db);
      return order;
    });
  }

  hasStripeEvent(eventId: string): Promise<boolean> {
    return this.run((db) => db.stripeEventIds.includes(eventId));
  }

  recordStripeEvent(eventId: string, orderId: string): Promise<void> {
    return this.run(async (db) => {
      if (!db.stripeEventIds.includes(eventId)) {
        db.stripeEventIds.push(eventId);
        await this.persist.write(db);
      }
      if (orderId.length === 0) return;
    });
  }

  markPaidIfUnpaid(id: string, sessionId: string): Promise<Order | null> {
    return this.run(async (db) => {
      const order = db.orders.find((item) => item.id === id);
      if (!order || !isUnsettledPayment(order.paymentStatus)) return null;
      order.paymentStatus = "paid";
      order.stripeSessionId = sessionId;
      order.updatedAt = new Date().toISOString();
      await this.persist.write(db);
      return order;
    });
  }

  listProfiles(): Promise<Profile[]> {
    return this.run((db) => this.profiles(db));
  }

  updateRole(id: string, role: Role): Promise<Profile | null> {
    return this.run(async (db) => {
      const profile = this.profiles(db).find((item) => item.id === id);
      if (!profile) return null;
      db.roles[id] = role;
      await this.persist.write(db);
      return { ...profile, role };
    });
  }

  private profiles(db: DemoDatabase): Profile[] {
    const known = new Map<string, Profile>([
      [DEMO_USERS.customer.id, DEMO_USERS.customer],
      [DEMO_USERS.admin.id, DEMO_USERS.admin],
    ]);
    for (const order of db.orders) {
      if (!known.has(order.userId)) {
        known.set(order.userId, {
          id: order.userId,
          email: order.customerEmail,
          displayName: order.customerName,
          role: "customer",
        });
      }
    }
    return [...known.values()].map((profile) => ({ ...profile, role: db.roles[profile.id] ?? profile.role }));
  }

  private async load(): Promise<DemoDatabase> {
    this.db ??= await this.persist.read();
    return this.db;
  }

  private run<T>(fn: (db: DemoDatabase) => T | Promise<T>): Promise<T> {
    const result = this.queue.then(async () => fn(await this.load()), async () => fn(await this.load()));
    this.queue = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }
}

export function parseDemoDatabase(value: unknown): DemoDatabase {
  if (!value || typeof value !== "object") return emptyDatabase();
  const record = value as Partial<DemoDatabase>;
  return {
    orders: Array.isArray(record.orders) ? record.orders : [],
    stripeEventIds: Array.isArray(record.stripeEventIds) ? record.stripeEventIds : [],
    roles: readRoles(record.roles),
  };
}

export function emptyDatabase(): DemoDatabase {
  return { orders: [], stripeEventIds: [], roles: {} };
}

function createDemoPersist(): DemoPersist {
  return new AutoDemoPersist();
}

class AutoDemoPersist implements DemoPersist {
  private inner: DemoPersist | null = null;

  private async backend(): Promise<DemoPersist> {
    if (this.inner) return this.inner;
    const kv = await tryGetDemoKv();
    if (kv) {
      this.inner = new KvDemoPersist(kv);
      return this.inner;
    }
    if (isCloudflareWorkers()) {
      this.inner = new MemoryDemoPersist();
      return this.inner;
    }
    this.inner = new FileDemoPersist();
    return this.inner;
  }

  async read(): Promise<DemoDatabase> {
    return (await this.backend()).read();
  }

  async write(db: DemoDatabase): Promise<void> {
    return (await this.backend()).write(db);
  }
}

class KvDemoPersist implements DemoPersist {
  constructor(private readonly kv: DemoKv) {}

  async read(): Promise<DemoDatabase> {
    try {
      const raw = await this.kv.get(DEMO_KV_KEY);
      if (!raw) return emptyDatabase();
      return parseDemoDatabase(JSON.parse(raw) as unknown);
    } catch {
      return emptyDatabase();
    }
  }

  async write(db: DemoDatabase): Promise<void> {
    await this.kv.put(DEMO_KV_KEY, JSON.stringify(db));
  }
}

class MemoryDemoPersist implements DemoPersist {
  private db: DemoDatabase = emptyDatabase();

  async read(): Promise<DemoDatabase> {
    return this.db;
  }

  async write(db: DemoDatabase): Promise<void> {
    this.db = db;
  }
}

class FileDemoPersist implements DemoPersist {
  constructor(private readonly filePath = defaultFilePath()) {}

  async read(): Promise<DemoDatabase> {
    try {
      const fs = await import("node:fs");
      return parseDemoDatabase(JSON.parse(fs.readFileSync(this.filePath, "utf8")) as unknown);
    } catch {
      return emptyDatabase();
    }
  }

  async write(db: DemoDatabase): Promise<void> {
    const fs = await import("node:fs");
    const path = await import("node:path");
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(db, null, 2));
  }
}

function defaultFilePath(): string {
  return `${process.cwd()}/.data/demo-db.json`;
}

function isCloudflareWorkers(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

async function tryGetDemoKv(): Promise<DemoKv | undefined> {
  try {
    const mod = await import("cloudflare:workers");
    const store = (mod as { env?: { DEMO_STORE?: DemoKv } }).env?.DEMO_STORE;
    if (store && typeof store.get === "function" && typeof store.put === "function") {
      return store;
    }
  } catch {
    // Next.js on Node has no cloudflare:workers module.
  }
  return undefined;
}

function readRoles(value: unknown): Record<string, Role> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const roles: Record<string, Role> = {};
  for (const [id, role] of Object.entries(value)) {
    if (role === "customer" || role === "admin") roles[id] = role;
  }
  return roles;
}

function byNewest(a: Order, b: Order): number {
  return b.createdAt.localeCompare(a.createdAt);
}
