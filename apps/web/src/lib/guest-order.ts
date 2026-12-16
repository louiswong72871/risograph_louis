import type { Order } from "@/lib/types";

const GUEST_OWNER_PREFIX = "guest-";
export const GUEST_ORDER_COOKIE = "rs_guest_order";
export const GUEST_ORDER_HEADER = "x-guest-order-token";
export const GUEST_TOKEN_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type GuestContact = {
  name: string;
  email: string;
  phone: string;
};

export type GuestContactInput = {
  name: unknown;
  email: unknown;
  phone: unknown;
};

export function isGuestOwnerId(ownerId: string): boolean {
  return ownerId.startsWith(GUEST_OWNER_PREFIX) && ownerId.length > GUEST_OWNER_PREFIX.length;
}

export function newGuestOwnerId(): string {
  return `${GUEST_OWNER_PREFIX}${crypto.randomUUID()}`;
}

export function ownerIdFromObjectKey(objectKey: string): string | null {
  const match = /^orders\/([A-Za-z0-9-]+)\//.exec(objectKey);
  return match?.[1] ?? null;
}

export function isGuestObjectKey(objectKey: string): boolean {
  const ownerId = ownerIdFromObjectKey(objectKey);
  return ownerId != null && isGuestOwnerId(ownerId);
}

export function parseGuestContact(input: GuestContactInput): { ok: true; value: GuestContact } | { ok: false; error: string } {
  const name = trimField(input.name);
  if (!name) return { ok: false, error: "請填寫稱呼。" };
  if (name.length > 80) return { ok: false, error: "稱呼太長。" };

  const email = trimField(input.email)?.toLowerCase() ?? "";
  if (!email) return { ok: false, error: "請填寫電郵。" };
  if (email.length > 200 || !EMAIL_PATTERN.test(email)) return { ok: false, error: "請填寫有效的電郵。" };

  const phone = trimField(input.phone);
  if (!phone) return { ok: false, error: "請填寫電話。" };
  if (phone.length > 40 || !/^[\d+\-\s()]{8,40}$/.test(phone) || !/\d{8,}/.test(phone.replace(/\D/g, ""))) {
    return { ok: false, error: "請填寫有效的電話。" };
  }

  return { ok: true, value: { name, email, phone } };
}

export function newGuestAccessToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

export async function hashGuestAccessToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return toHex(new Uint8Array(digest));
}

export function tokensMatch(left: string, right: string): boolean {
  if (left.length !== right.length || left.length === 0) return false;
  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
}

export async function guestTokenMatchesHash(token: string | null | undefined, hash: string | null | undefined): Promise<boolean> {
  if (!token || !hash) return false;
  const digest = await hashGuestAccessToken(token);
  return tokensMatch(digest, hash);
}

export function encodeGuestOrderCookie(orderId: string, token: string): string {
  return `${orderId}.${token}`;
}

export function decodeGuestOrderCookie(value: string | null | undefined, orderId?: string): string | null {
  if (!value) return null;
  const separator = value.indexOf(".");
  if (separator <= 0 || separator === value.length - 1) return null;
  const cookieOrderId = value.slice(0, separator);
  const token = value.slice(separator + 1);
  if (!token) return null;
  if (orderId && cookieOrderId !== orderId) return null;
  return token;
}

export function guestOrderCookie(orderId: string, token: string, requestUrl?: string): string {
  const secure = requestUrl ? urlIsHttps(requestUrl) : true;
  const parts = [
    `${GUEST_ORDER_COOKIE}=${encodeURIComponent(encodeGuestOrderCookie(orderId, token))}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${GUEST_TOKEN_MAX_AGE_SECONDS}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

function urlIsHttps(url: string): boolean {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

function trimField(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function toClientOrder(order: Order): Order {
  const { guestAccessTokenHash: _hash, ...rest } = order;
  return rest;
}

export function toCustomerOrder(order: Order) {
  const customerOrder: Omit<Order, "inkCostCents" | "paperCostCents" | "otherCostCents"> &
    Partial<Pick<Order, "inkCostCents" | "paperCostCents" | "otherCostCents">> = toClientOrder(order);
  delete customerOrder.inkCostCents;
  delete customerOrder.paperCostCents;
  delete customerOrder.otherCostCents;
  delete customerOrder.inkCostSource;
  delete customerOrder.paperCostSource;
  return customerOrder;
}

export function readGuestOrderToken(input: {
  header?: string | null;
  cookie?: string | null;
  query?: string | null;
  orderId?: string;
}): string | null {
  const header = input.header?.trim();
  if (header) return header;
  const query = input.query?.trim();
  if (query) return query;
  return decodeGuestOrderCookie(input.cookie, input.orderId);
}

export function isGuestOrder(order: Pick<Order, "userId">): boolean {
  return order.userId == null;
}

export function canAccessOrder(
  order: Pick<Order, "userId">,
  input: { actorRole?: string | null; actorId?: string | null; guestOk: boolean },
): boolean {
  if (input.actorRole === "admin") return true;
  if (input.actorId && order.userId && input.actorId === order.userId) return true;
  if (isGuestOrder(order) && input.guestOk) return true;
  return false;
}

export function artworkOwnerId(order: Pick<Order, "userId" | "r2ObjectKey">): string | null {
  if (order.userId) return order.userId;
  if (order.r2ObjectKey && isGuestObjectKey(order.r2ObjectKey)) {
    return ownerIdFromObjectKey(order.r2ObjectKey);
  }
  return null;
}
