const SHOP_TIME_ZONE = "Asia/Hong_Kong";

const shopYearFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: SHOP_TIME_ZONE,
  year: "numeric",
});

/** Hong Kong calendar year of an order's created_at (or now). */
export function hongKongOrderYear(isoOrDate: string | Date = new Date()): number {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const yearText = shopYearFormat.formatToParts(date).find((part) => part.type === "year")?.value;
  const year = yearText ? Number(yearText) : NaN;
  if (!Number.isInteger(year) || year < 1970) {
    throw new Error("無法推算香港日曆年份。");
  }
  return year;
}

/** Display reference: Or-001 … Or-999, then Or-1000 (no wrap). Year is not shown. */
export function formatOrderRef(seq: number): string {
  if (!Number.isInteger(seq) || seq < 1) {
    throw new Error("訂單序號必須是正整數。");
  }
  return `Or-${String(seq).padStart(3, "0")}`;
}

export function orderDisplayRef(order: { orderSeq: number }): string {
  return formatOrderRef(order.orderSeq);
}
