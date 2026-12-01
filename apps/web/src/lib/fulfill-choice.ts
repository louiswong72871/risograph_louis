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
    default: {
      const exhaustive: never = method;
      return exhaustive;
    }
  }
}

export function parseFulfillmentMethod(value: unknown): FulfillmentMethod | null {
  switch (value) {
    case "pickup":
    case "meetup":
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
  if (typeof input.address !== "string" || input.address.trim() === "") {
    return { ok: false, error: "請填寫面交地址。" };
  }
  const address = input.address.trim();
  if (address.length > 300) return { ok: false, error: "地址太長。" };
  return { ok: true, method, address };
}
