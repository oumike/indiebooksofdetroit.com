import { decodeEntities } from './text.ts';

export function tagSlug(name: string): string {
  return decodeEntities(name)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * WordPress tag merges, keyed by tagSlug() of the old tag name. The value is
 * the canonical display name, or null to drop the tag entirely.
 */
export const TAG_MERGES: Record<string, string | null> = {
  books: 'bookstores',
  bookstore: 'bookstores',
  bookstores: 'bookstores',
  'books-and-mortar': 'Books & Mortar',
  booksandmortar: 'Books & Mortar',
  bettiespages: 'Bettie’s Pages',
};

export function normalizeTag(raw: string): string | null {
  const name = decodeEntities(raw).trim();
  const key = tagSlug(name);
  return key in TAG_MERGES ? TAG_MERGES[key] : name;
}
