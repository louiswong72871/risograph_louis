import { isRealizedPayment } from "@/lib/profit";
import type { Order, PrintStatus } from "@/lib/types";

export type SummaryFilter = {
  from: string | null;
  to: string | null;
  excludeDemo: boolean;
};

export type PrintStatusCounts = Record<PrintStatus, number>;

export const ALL_TIME: SummaryFilter = { from: null, to: null, excludeDemo: false };

const SHOP_TIME_ZONE = "Asia/Hong_Kong";
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const shopDayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: SHOP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function shopDay(iso: string): string {
  const parts = shopDayFormat.formatToParts(new Date(iso));
  const part = (type: "year" | "month" | "day") => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function selectSummaryOrders(
  orders: Order[],
  filter: SummaryFilter,
): { inWindow: Order[]; realized: Order[] } {
  const inWindow = orders.filter((order) => {
    const day = shopDay(order.createdAt);
    return (filter.from === null || day >= filter.from) && (filter.to === null || day <= filter.to);
  });
  const realized = inWindow.filter(
    (order) => isRealizedPayment(order.paymentStatus) && !(filter.excludeDemo && order.paymentStatus === "demo"),
  );
  return { inWindow, realized };
}

export function countByPrintStatus(orders: Order[]): PrintStatusCounts {
  const counts: PrintStatusCounts = { pending: 0, printing: 0, completed: 0 };
  for (const order of orders) counts[order.status] += 1;
  return counts;
}

export function parseSummaryFilter(
  params: URLSearchParams,
): { ok: true; value: SummaryFilter } | { ok: false; error: string } {
  const from = parseDay(params.get("from"));
  const to = parseDay(params.get("to"));
  if (from === undefined || to === undefined) {
    return { ok: false, error: "日期必須是 YYYY-MM-DD。" };
  }
  if (from !== null && to !== null && from > to) {
    return { ok: false, error: "起日不能晚於迄日。" };
  }
  const excludeDemo = params.get("excludeDemo");
  if (excludeDemo !== null && excludeDemo !== "true" && excludeDemo !== "false") {
    return { ok: false, error: "excludeDemo 必須是 true 或 false。" };
  }
  return { ok: true, value: { from, to, excludeDemo: excludeDemo === "true" } };
}

function parseDay(value: string | null): string | null | undefined {
  if (value === null || value === "") return null;
  if (!DAY_PATTERN.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return undefined;
  return value;
}
