"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

const PAGE_SIZE = 10;

export { PAGE_SIZE };

export function PhotoPager({
  page,
  pageSize = PAGE_SIZE,
  total,
  onChange,
  disabled,
}: {
  page: number;
  pageSize?: number;
  total: number;
  onChange: (page: number) => void;
  disabled?: boolean;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) {
    return total > 0 ? (
      <p className="pt-3 text-center text-xs text-muted-foreground">
        {total.toLocaleString("vi-VN")} ảnh
      </p>
    ) : null;
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
      <p className="text-xs font-medium text-muted-foreground tabular-nums">
        Trang {page}/{totalPages} · {total.toLocaleString("vi-VN")} ảnh
      </p>
      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || page <= 1}
          onClick={() => onChange(page - 1)}
          className="min-h-9"
        >
          <ChevronLeft className="size-3.5" />
          Trước
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="min-h-9"
        >
          Sau
          <ChevronRight className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
