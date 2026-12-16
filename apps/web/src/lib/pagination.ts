export const DEFAULT_PAGE_SIZE = 10;

export type PageWindow<T> = {
  page: number;
  pageCount: number;
  rows: T[];
};

export function pageWindow<T>(items: readonly T[], page: number, pageSize: number): PageWindow<T> {
  const size = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : DEFAULT_PAGE_SIZE;
  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const requested = Number.isInteger(page) && page > 0 ? page : 1;
  const current = Math.min(requested, pageCount);
  const start = (current - 1) * size;
  return { page: current, pageCount, rows: items.slice(start, start + size) };
}
