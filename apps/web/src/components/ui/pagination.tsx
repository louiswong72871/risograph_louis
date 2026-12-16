"use client";

import { useState } from "react";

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
  const [notice, setNotice] = useState<string | null>(null);

  function go(next: number) {
    if (next < 1) {
      setNotice("已經是第一頁。");
      return;
    }
    if (next > count) {
      setNotice("已經是最後一頁。");
      return;
    }
    setNotice(null);
    onPageChange(next);
  }

  return (
    <nav aria-label="分頁" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm font-bold">
        第 {current} 頁，共 {count} 頁
      </p>
      <div className="grid justify-items-end gap-2">
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => go(current - 1)}>
            上一頁
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => go(current + 1)}>
            下一頁
          </Button>
        </div>
        {notice ? <p role="status" className="text-sm font-bold">{notice}</p> : null}
      </div>
    </nav>
  );
}
