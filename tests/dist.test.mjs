import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { postUrl } from '../src/lib/urls.ts';

const DIST = new URL('../dist/', import.meta.url).pathname;
const POSTS = new URL('../src/content/posts/', import.meta.url).pathname;

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const read = (path) => readFileSync(join(DIST, path), 'utf8');
const pageOf = (url) => `${url.replace(/^\//, '')}index.html`;

const posts = readdirSync(POSTS)
  .map((dir) => {
    const md = readFileSync(join(POSTS, dir, 'index.md'), 'utf8');
    const field = (name) => md.match(new RegExp(`^${name}: (.*)$`, 'm'))?.[1];
    const title = JSON.parse(field('title'));
    const date = new Date(field('date'));
    const body = md.split(/^---$/m).slice(2).join('---');
    return { title, date, url: postUrl(date, JSON.parse(field('slug'))), hasImages: body.includes('![') };
  })
  .sort((a, b) => b.date - a.date);

/** The inner HTML of the first element whose opening tag matches `open`, up to its closing `</tag>`. */
function section(html, open, tag) {
  const start = html.search(open);
  if (start < 0) return '';
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g');
  re.lastIndex = start;
  let depth = 0;
  for (let m; (m = re.exec(html)); ) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index);
  }
  return html.slice(start);
}

describe('built site', () => {
  test('there are 23 posts to check', () => {
    expect(posts).toHaveLength(23);
  });

  test('every page footer carries the all-rights-reserved notice', () => {
    for (const page of ['index.html', '2025/04/30/vons-book-shop/index.html', '404.html']) {
      const footer = section(read(page), /<footer id="colophon"/, 'footer');
      expect(footer).toMatch(/&copy; 2017–\d{4} Michael A\. Cojocari\. All rights reserved\./);
      expect(footer).toContain('may not be copied or reused without permission');
    }
  });

  test.each(posts.map((p) => [p.url, p]))('%s exists with its decoded title', (_url, post) => {
    const html = read(pageOf(post.url));
    expect(html).toContain(`<h1 class="entry-title">${escapeHtml(post.title)}</h1>`);
  });

  test('entity titles are escaped exactly once in <title> and og:title', () => {
    const html = read('2022/05/15/books-mortar/index.html');
    expect(html).toMatch(/<title>Books &amp; Mortar[^<]*<\/title>/);
    expect(html).not.toContain('&amp;#038;');
    expect(html).not.toContain('&amp;amp;');
    expect(html).toMatch(/<meta property="og:title" content="Books &amp; Mortar"/);
  });

  test('a post without a cover has no header image and uses its first photo for og:image', () => {
    const html = read('2025/04/30/vons-book-shop/index.html');
    expect(html).not.toContain('single-featured-image-header');
    expect(html).toMatch(/<meta property="og:image" content="https:\/\/indiebooksofdetroit\.com\/_astro\/[^"]+"/);
  });

  test('home lists the 10 newest posts and links to page 2', () => {
    const html = read('index.html');
    const cards = [...html.matchAll(/<article class="post[^"]*">[\s\S]*?<h2 class="entry-title"><a href="([^"]+)"/g)].map((m) => m[1]);
    expect(cards).toEqual(posts.slice(0, 10).map((p) => p.url));
    expect(html).toContain('href="/page/2/"');
  });

  test('23 posts at 10 per page make three pages', () => {
    expect(existsSync(join(DIST, 'page/3/index.html'))).toBe(true);
    expect(existsSync(join(DIST, 'page/4/index.html'))).toBe(false);
  });

  test('tag pages use merged names only', () => {
    expect(existsSync(join(DIST, 'tag/bookstores/index.html'))).toBe(true);
    expect(existsSync(join(DIST, 'tag/books/index.html'))).toBe(false);
  });

  test('a 404 page exists', () => {
    expect(existsSync(join(DIST, '404.html'))).toBe(true);
  });

  test.each(posts.map((p) => [p.url, p]))('%s has no WordPress markup left', (_url, post) => {
    expect(read(pageOf(post.url))).not.toMatch(/wp-content|wp-block/);
  });

  test.each(posts.filter((p) => p.hasImages).map((p) => [p.url, p]))('%s has responsive photos in its content', (_url, post) => {
    const content = section(read(pageOf(post.url)), /<div class="entry-content"/, 'div');
    expect(content).toMatch(/<img [^>]*srcset="/);
  });
  test('the RSS feed has every post, newest first', () => {
    const rss = read('rss.xml');
    expect(rss.match(/<item>/g)).toHaveLength(23);
    const first = rss.slice(rss.indexOf('<item>')).match(/<link>([^<]+)<\/link>/)[1];
    expect(first).toBe('https://indiebooksofdetroit.com/2025/04/30/vons-book-shop/');
  });

  test('a sitemap index exists', () => {
    expect(existsSync(join(DIST, 'sitemap-index.xml'))).toBe(true);
  });

  test('the nginx redirect map sends /feed/ to /rss.xml', () => {
    const map = readFileSync(new URL('../build/redirects.map', import.meta.url), 'utf8');
    expect(map).toContain('/feed/ /rss.xml;');
  });
});
