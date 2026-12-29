process.env.TZ = 'America/Detroit';
import { pageNumbers, pageSlice } from '../src/lib/paginate.ts';

import { describe, expect, test } from 'vitest';
import { postUrl, tagUrl } from '../src/lib/urls.ts';
import { normalizeTag, tagSlug } from '../src/lib/tags.ts';
import { decodeEntities, excerpt, postDescription } from '../src/lib/text.ts';

describe('postUrl', () => {
  test('uses the UTC day even when local time is the previous day', () => {
    // 23:30 UTC is 19:30 in Detroit; 03:30 UTC on the 20th is still the 19th in Detroit.
    expect(postUrl(new Date('2017-08-19T23:30:00Z'), 'pages-bookshop')).toBe('/2017/08/19/pages-bookshop/');
    expect(postUrl(new Date('2017-08-20T03:30:00Z'), 'pages-bookshop')).toBe('/2017/08/20/pages-bookshop/');
  });
});

describe('tags', () => {
  test('tagSlug turns & into "and" and punctuation into dashes', () => {
    expect(tagSlug('Books & Mortar')).toBe('books-and-mortar');
    expect(tagSlug('Bettie’s Pages')).toBe('betties-pages');
  });

  test('books, bookstore and bookstores merge to one tag', () => {
    expect(normalizeTag('books')).toBe('bookstores');
    expect(normalizeTag('bookstore')).toBe('bookstores');
    expect(normalizeTag('bookstores')).toBe('bookstores');
  });

  test('entity-encoded and squashed Books & Mortar variants merge', () => {
    expect(normalizeTag('books&amp;mortar')).toBe('Books & Mortar');
    expect(normalizeTag('booksandmortar')).toBe('Books & Mortar');
  });

  test('near-duplicate store, place and event tags merge', () => {
    const pairs = [
      ['gothamnight', 'gothamnightcomics'],
      ['john king', 'john king books'],
      ['paper trail', 'paper trail books'],
      ['paperback', 'paperbackoutlet'],
      ['read it again books', 'readitagainbooks'],
      ['redford', 'redford michigan'],
      ['farmington', 'farmingtonmichigan'],
      ['Philadelphia', 'Philly'],
      ['booksconnection', 'thebooksconnection'],
      ['bookfest', 'detroit bookfest'],
    ];
    for (const [a, b] of pairs) expect(normalizeTag(a)).toBe(normalizeTag(b));
  });

  test('unknown tags pass through decoded', () => {
    expect(normalizeTag('armada')).toBe('armada');
  });

  test('tagUrl uses the slug of the canonical name', () => {
    expect(tagUrl('Books & Mortar')).toBe('/tag/books-and-mortar/');
  });
});

describe('text', () => {
  test('decodeEntities handles numeric and named entities', () => {
    expect(decodeEntities('Bettie&#8217;s Pages')).toBe('Bettie’s Pages');
    expect(decodeEntities('Books &#038; Mortar')).toBe('Books & Mortar');
    expect(decodeEntities('A &amp; B &hellip;')).toBe('A & B …');
  });

  test('excerpt takes the first paragraph without markdown', () => {
    expect(excerpt('Hello **world**.\n\nSecond.')).toBe('Hello world.');
  });

  test('excerpt skips leading image and gallery lines', () => {
    expect(excerpt('![x](./a.jpg)\n\n<div class="gallery">\n\nText [link](https://x.com) here.')).toBe('Text link here.');
  });

  test('excerpt cuts long text at a word boundary with an ellipsis', () => {
    const out = excerpt('word '.repeat(200));
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(161);
    expect(out).not.toMatch(/wor…$/);
  });
});

describe('pageSlice', () => {
  const items = Array.from({ length: 23 }, (_, i) => i);

  test('page 1 lives at the base and links to /page/2/', () => {
    const p = pageSlice(items, 1, '/', 10);
    expect(p.data).toEqual(items.slice(0, 10));
    expect(p).toMatchObject({ currentPage: 1, lastPage: 3, prev: undefined, next: '/page/2/' });
  });

  test('page 2 links back to the base, not /page/1/', () => {
    expect(pageSlice(items, 2, '/tag/x/', 10)).toMatchObject({ prev: '/tag/x/', next: '/tag/x/page/3/' });
  });

  test('the last page has no next link', () => {
    const p = pageSlice(items, 3, '/', 10);
    expect(p.data).toEqual([20, 21, 22]);
    expect(p).toMatchObject({ prev: '/page/2/', next: undefined });
  });

  test('pageNumbers lists the pages after the first', () => {
    expect(pageNumbers(23, 10)).toEqual([2, 3]);
    expect(pageNumbers(10, 10)).toEqual([]);
  });
});

describe('postDescription', () => {
  test('uses the frontmatter description when there is one', () => {
    expect(postDescription('Set by hand.', 'First paragraph.')).toBe('Set by hand.');
  });

  test('falls back to the first paragraph of the body', () => {
    expect(postDescription(undefined, '![](./a.jpg)\n\nA new **store** opened.\n\nMore.')).toBe('A new store opened.');
  });
});
