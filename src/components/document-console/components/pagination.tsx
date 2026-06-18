import { ChevronLeft, ChevronRight } from "lucide-react";

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  disabled?: boolean;
};

const BUTTON_CLASS =
  "inline-flex h-8 items-center gap-1 border border-[#b8b2a0] px-3 text-xs font-semibold text-[#25251f] transition hover:bg-[#efede4] disabled:cursor-not-allowed disabled:opacity-50";

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  disabled = false,
}: PaginationProps) {
  if (total <= pageSize) {
    return null;
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="flex items-center justify-between gap-3 border-t border-[#ece8dc] px-5 py-3 text-xs text-[#677064]">
      <span>
        {start}–{end} of {total}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={BUTTON_CLASS}
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Prev
        </button>
        <span className="font-medium text-[#1d2721]">
          Page {page} / {totalPages}
        </span>
        <button
          type="button"
          className={BUTTON_CLASS}
          disabled={disabled || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
