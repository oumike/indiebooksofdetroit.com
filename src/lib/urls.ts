import { tagSlug } from './tags.ts';

const pad = (n: number) => String(n).padStart(2, '0');

/** WordPress-compatible permalink. UTC, so the build machine's timezone can't move a post's day. */
export function postUrl(date: Date, slug: string): string {
  return `/${date.getUTCFullYear()}/${pad(date.getUTCMonth() + 1)}/${pad(date.getUTCDate())}/${slug}/`;
}

export function tagUrl(name: string): string {
  return `/tag/${tagSlug(name)}/`;
}
