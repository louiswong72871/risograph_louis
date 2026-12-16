import { type FulfillmentMethod } from "@/lib/types";

export type { FulfillmentMethod };

/** Studio pickup hint only. Do not invent phone, hours, or other contact. */
export const PICKUP_EXAMPLE_ADDRESS = "例子地址：Nathenroad 9";

export function fulfillmentMethodLabel(method: FulfillmentMethod): string {
  switch (method) {
    case "pickup":
      return "到店自取";
    case "meetup":
      return "面交";
    case "mail":
      return "郵寄到地址";
    default: {
      const exhaustive: never = method;
      return exhaustive;
    }
  }
}

export function fulfillmentNeedsAddress(method: FulfillmentMethod | null | undefined): boolean {
  return method === "meetup" || method === "mail";
}

export function fulfillmentNeedsCustomerTime(method: FulfillmentMethod | null | undefined): boolean {
  return method === "pickup" || method === "meetup";
}

export function parseFulfillmentMethod(value: unknown): FulfillmentMethod | null {
  switch (value) {
    case "pickup":
    case "meetup":
    case "mail":
      return value;
    default:
      return null;
  }
}

export function parseFulfillmentChoice(input: {
  method: unknown;
  address?: unknown;
}):
  | { ok: true; method: FulfillmentMethod; address: string | null }
  | { ok: false; error: string } {
  const method = parseFulfillmentMethod(input.method);
  if (!method) return { ok: false, error: "請選擇交收方式。" };
  if (method === "pickup") {
    return { ok: true, method, address: null };
  }
  const addressLabel = method === "mail" ? "郵寄地址" : "面交地址";
  if (typeof input.address !== "string" || input.address.trim() === "") {
    return { ok: false, error: `請填寫${addressLabel}。` };
  }
  const address = input.address.trim();
  if (address.length > 300) return { ok: false, error: "地址太長。" };
  return { ok: true, method, address };
}
