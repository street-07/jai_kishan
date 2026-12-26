import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const DEFAULT_PAGE_SIZE = 50;

export function usePagination(items = [], pageSize = DEFAULT_PAGE_SIZE) {
  const [page, setPage] = useState(1);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  useEffect(() => {
    if (page > totalPages) setPage(1);
  }, [page, totalPages]);

  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;

  const paginatedItems = useMemo(
    () => items.slice(startIndex, startIndex + pageSize),
    [items, startIndex, pageSize]
  );

  return {
    page: safePage,
    setPage,
    totalPages,
    totalItems,
    pageSize,
    startIndex,
    paginatedItems,
  };
}

export function PaginationBar({
  page,
  totalPages,
  totalItems,
  pageSize = DEFAULT_PAGE_SIZE,
  onPageChange,
  className = '',
}) {
  if (totalItems === 0) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div
      className={`flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3 border-t border-slate-200 bg-slate-50/70 px-3 py-2.5 sm:px-4 sm:py-3 text-xs dark:border-slate-700 dark:bg-slate-900/60 ${className}`}
    >
      <div className="text-slate-600 dark:text-slate-300 tabular-nums text-[11px] sm:text-xs">
        Showing <strong className="text-slate-900 dark:text-white">{start}</strong>–
        <strong className="text-slate-900 dark:text-white">{end}</strong> of{' '}
        <strong className="text-slate-900 dark:text-white">{totalItems}</strong> records (Page {page} of {totalPages})
      </div>
      <div className="flex items-center justify-between sm:justify-end gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 sm:px-2.5 sm:py-1.5 font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> Prev
        </button>
        <span className="rounded-lg bg-slate-900 px-3 py-2 sm:px-2.5 sm:py-1.5 font-bold text-white dark:bg-emerald-600 tabular-nums">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 sm:px-2.5 sm:py-1.5 font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Next <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
