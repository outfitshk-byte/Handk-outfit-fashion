"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/provider";

export function Pagination({ page, pageCount, onPage }) {
  const { t } = useI18n();
  return (
    <div className="mt-4 flex items-center justify-end gap-2">
      <span className="text-xs text-secondary">
        {t("common.page")} {page} {t("common.of")} {pageCount}
      </span>
      <Button
        variant="outline"
        size="icon"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        aria-label="Previous page"
      >
        <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
      </Button>
      <Button
        variant="outline"
        size="icon"
        disabled={page >= pageCount}
        onClick={() => onPage(page + 1)}
        aria-label="Next page"
      >
        <ChevronRight className="h-4 w-4 rtl:rotate-180" />
      </Button>
    </div>
  );
}

export function paginate(items, page, perPage = 10) {
  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * perPage;
  return {
    rows: items.slice(start, start + perPage),
    page: safePage,
    pageCount,
    total: items.length,
  };
}
