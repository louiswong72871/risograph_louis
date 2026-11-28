import { Button } from "@/components/ui/button";

export function Pagination({
  page,
  pageCount,
  onPageChange,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}) {
  const count = Math.max(1, pageCount);
  const current = Math.min(Math.max(1, page), count);
  return (
    <nav aria-label="分頁" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm font-bold">
        第 {current} 頁，共 {count} 頁
      </p>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" disabled={current <= 1} onClick={() => onPageChange(current - 1)}>
          上一頁
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={current >= count} onClick={() => onPageChange(current + 1)}>
          下一頁
        </Button>
      </div>
    </nav>
  );
}
