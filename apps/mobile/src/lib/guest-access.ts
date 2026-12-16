const tokens = new Map<string, string>();

export function rememberGuestOrderToken(orderId: string, token: string) {
  tokens.set(orderId, token);
}

export function guestOrderToken(orderId: string): string | null {
  return tokens.get(orderId) ?? null;
}
