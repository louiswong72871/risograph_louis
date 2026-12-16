export function formatHkd(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  const dollars = Math.floor(absolute / 100);
  const fraction = (absolute % 100).toString().padStart(2, "0");
  return `${sign}HK$${dollars.toLocaleString("zh-Hant")}.${fraction}`;
}

export function centsToDollarInput(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(cents);
  const fraction = (absolute % 100).toString().padStart(2, "0");
  return `${sign}${Math.floor(absolute / 100)}.${fraction}`;
}

export function parseDollarInput(
  value: string,
): { ok: true; cents: number } | { ok: false; error: string } {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return { ok: false, error: "請輸入 0 以上的金額，最多兩位小數。" };
  }
  const [whole, fraction = ""] = trimmed.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents > 100_000_000) {
    return { ok: false, error: "金額太大。" };
  }
  return { ok: true, cents };
}
