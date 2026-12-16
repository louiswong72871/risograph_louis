export type ProfileContact = {
  displayName: string;
  phone: string;
  address: string;
};

export function parseProfileContact(input: {
  displayName?: unknown;
  phone?: unknown;
  address?: unknown;
}): { ok: true; value: ProfileContact } | { ok: false; error: string } {
  const displayName = trimField(input.displayName);
  if (!displayName) return { ok: false, error: "請填寫稱呼。" };
  if (displayName.length > 80) return { ok: false, error: "稱呼太長。" };

  const phone = trimField(input.phone);
  if (!phone) return { ok: false, error: "請填寫電話。" };
  if (phone.length > 40 || !/^[\d+\-\s()]{8,40}$/.test(phone) || phone.replace(/\D/g, "").length < 8) {
    return { ok: false, error: "請填寫有效的電話。" };
  }

  const address = trimField(input.address);
  if (!address) return { ok: false, error: "請填寫地址。" };
  if (address.length > 300) return { ok: false, error: "地址太長。" };

  return { ok: true, value: { displayName, phone, address } };
}

function trimField(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}
