export interface PageSlice<T> {
  data: T[];
  currentPage: number;
  lastPage: number;
  prev?: string;
  next?: string;
}

const pageHref = (base: string, n: number): string => (n === 1 ? base : `${base}page/${n}/`);

/** One page of `items` with WordPress-style links: page 1 at `base`, later pages at `base` + `page/N/`. */
export function pageSlice<T>(items: T[], currentPage: number, base: string, size: number): PageSlice<T> {
  const lastPage = Math.max(1, Math.ceil(items.length / size));
  return {
    data: items.slice((currentPage - 1) * size, currentPage * size),
    currentPage,
    lastPage,
    prev: currentPage > 1 ? pageHref(base, currentPage - 1) : undefined,
    next: currentPage < lastPage ? pageHref(base, currentPage + 1) : undefined,
  };
}

/** The page numbers that need a `page/N/` route (every page after the first). */
export const pageNumbers = (count: number, size: number): number[] =>
  Array.from({ length: Math.max(0, Math.ceil(count / size) - 1) }, (_, i) => i + 2);
