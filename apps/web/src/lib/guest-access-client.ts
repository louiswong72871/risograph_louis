const STORAGE_PREFIX = "rs_guest_order_token:";

export function rememberGuestOrderToken(orderId: string, token: string) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(`${STORAGE_PREFIX}${orderId}`, token);
}

export function readRememberedGuestOrderToken(orderId: string): string | null {
  if (typeof window === "undefined") return null;
  return sessionStorage.getItem(`${STORAGE_PREFIX}${orderId}`);
}

export function guestOrderHeaders(orderId: string, accessQuery?: string | null): Record<string, string> {
  const token = accessQuery?.trim() || readRememberedGuestOrderToken(orderId);
  return token ? { "x-guest-order-token": token } : {};
}
