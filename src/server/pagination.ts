export const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

export type Pagination = {
  page: number;
  pageSize: number;
  limit: number;
  offset: number;
};

export type PageResult<T> = {
  items: T[];
  total: number;
};

export type PaginatedResponse<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export function parsePagination(searchParams: URLSearchParams): Pagination {
  const page = clampInt(searchParams.get("page"), 1, Number.MAX_SAFE_INTEGER, 1);
  const pageSize = clampInt(
    searchParams.get("pageSize"),
    1,
    MAX_PAGE_SIZE,
    DEFAULT_PAGE_SIZE,
  );

  return {
    page,
    pageSize,
    limit: pageSize,
    offset: (page - 1) * pageSize,
  };
}

export function buildPaginatedResponse<T>(
  result: PageResult<T>,
  pagination: Pagination,
): PaginatedResponse<T> {
  return {
    items: result.items,
    total: result.total,
    page: pagination.page,
    pageSize: pagination.pageSize,
  };
}

function clampInt(
  raw: string | null,
  min: number,
  max: number,
  fallback: number,
): number {
  if (raw === null) {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(Math.max(parsed, min), max);
}
