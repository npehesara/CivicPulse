export const DEFAULT_TERRITORY_PAGE_SIZE = 20;
export const TERRITORY_PAGE_SIZE_OPTIONS = [20, 50, 100] as const;

export interface PaginationResult<T> {
  items: T[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  startIndex: number;
  endIndex: number;
}

export function paginateItems<T>(
  allItems: T[],
  requestedPage: number,
  pageSize: number
): PaginationResult<T> {
  const safePageSize = pageSize > 0 ? pageSize : DEFAULT_TERRITORY_PAGE_SIZE;
  const totalItems = allItems.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const currentPage = Math.min(Math.max(1, requestedPage), totalPages);

  if (totalItems === 0) {
    return {
      items: [],
      totalItems: 0,
      totalPages: 1,
      currentPage: 1,
      startIndex: 0,
      endIndex: 0,
    };
  }

  const offset = (currentPage - 1) * safePageSize;
  const items = allItems.slice(offset, offset + safePageSize);
  return {
    items,
    totalItems,
    totalPages,
    currentPage,
    startIndex: offset + 1,
    endIndex: offset + items.length,
  };
}

export function getVisiblePageNumbers(
  currentPage: number,
  totalPages: number
): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];
  const windowStart = Math.max(2, currentPage - 1);
  const windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (windowStart > 2) {
    pages.push('ellipsis');
  }
  for (let p = windowStart; p <= windowEnd; p++) {
    pages.push(p);
  }
  if (windowEnd < totalPages - 1) {
    pages.push('ellipsis');
  }
  pages.push(totalPages);
  return pages;
}

export function findPageForItemIndex(index: number, pageSize: number): number {
  if (index < 0 || pageSize <= 0) {
    return 1;
  }
  return Math.floor(index / pageSize) + 1;
}
