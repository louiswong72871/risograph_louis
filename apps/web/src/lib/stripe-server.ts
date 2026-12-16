import Stripe from "stripe";

let stripe: Stripe | null = null;

/** Instance client. The SDK pins API version `2026-11-18.endive`. */
export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error("Stripe secret key is not configured.");
  }
  stripe ??= new Stripe(key);
  return stripe;
}

export function integrationIdentifier(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  let suffix = "";
  for (const byte of bytes) {
    suffix += alphabet[byte % alphabet.length];
  }
  return `risograph_checkout_${suffix}`;
}
