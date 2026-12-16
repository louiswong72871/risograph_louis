const encoder = new TextEncoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64UrlToBytes(value: string): Uint8Array | null {
  try {
    const padded = value.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (value.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

async function hmacKey(secret: string, usages: KeyUsage[]): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, usages);
}

export async function createUploadGrant(objectKey: string, secret: string): Promise<string> {
  const key = await hmacKey(secret, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(`upload:${objectKey}`)));
  return bytesToBase64Url(mac);
}

export async function uploadGrantMatches(objectKey: string, grant: string, secret: string): Promise<boolean> {
  if (!grant || !secret) return false;
  const bytes = base64UrlToBytes(grant);
  if (!bytes) return false;
  const key = await hmacKey(secret, ["verify"]);
  const signature = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  signature.set(bytes);
  return crypto.subtle.verify("HMAC", key, signature, encoder.encode(`upload:${objectKey}`));
}
