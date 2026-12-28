#!/usr/bin/env node
// One-time migration: WordPress REST API → src/content/posts/**, src/data/wp-redirects.json.
//
// Re-running wipes and rebuilds both. Downloads are cached in build/wp-cache/
// so a re-run (e.g. after editing TAG_MERGES) doesn't fetch 400 MB again.
//
//   node scripts/import-wp.mjs

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { htmlToMarkdown } from './wp/convert.mjs';
import { mediaSourceLookup, shrinkImage } from './wp/images.mjs';
import { buildTagRedirects, buildUploadRedirects } from './wp/redirects.mjs';
import { normalizeTag } from '../src/lib/tags.ts';
import { decodeEntities, excerpt } from '../src/lib/text.ts';
import { postUrl } from '../src/lib/urls.ts';

const API = 'https://indiebooksofdetroit.com/wp-json/wp/v2';
const ROOT = new URL('..', import.meta.url).pathname;
const POSTS_DIR = join(ROOT, 'src/content/posts');
const REDIRECTS_FILE = join(ROOT, 'src/data/wp-redirects.json');
const CACHE_DIR = join(ROOT, 'build/wp-cache');

const UPLOAD_URL = /https?:\/\/indiebooksofdetroit\.com\/wp-content\/uploads\/[^\s"'?)<>,]+/g;

// ---------------------------------------------------------------- fetching

async function fetchWithRetry(url, attempts = 4) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
      return res;
    } catch (err) {
      if (i >= attempts) throw err;
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

async function fetchAll(endpoint) {
  const items = [];
  for (let page = 1; ; page++) {
    const res = await fetchWithRetry(`${API}/${endpoint}${endpoint.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    items.push(...(await res.json()));
    if (page >= Number(res.headers.get('x-wp-totalpages') ?? 1)) return items;
  }
}

async function cachedDownload(url) {
  const file = join(CACHE_DIR, createHash('sha1').update(url).digest('hex') + extname(new URL(url).pathname));
  if (existsSync(file)) return readFile(file);
  const data = Buffer.from(await (await fetchWithRetry(url)).arrayBuffer());
  await writeFile(file, data);
  return data;
}

/** Run fn over items with at most `limit` in flight. */
async function pool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }));
  return results;
}

// ---------------------------------------------------------------- frontmatter

const yamlString = (s) => JSON.stringify(s);

function frontmatter({ title, date, slug, category, tags, cover, description }) {
  const lines = [
    '---',
    `title: ${yamlString(title)}`,
    `date: ${date.toISOString()}`,
    `slug: ${yamlString(slug)}`,
    `category: ${category}`,
    `tags: ${JSON.stringify(tags)}`,
  ];
  if (cover) lines.push(`cover: ${yamlString(cover)}`);
  if (description) lines.push(`description: ${yamlString(description)}`);
  lines.push('---', '');
  return lines.join('\n');
}

// ---------------------------------------------------------------- main

async function main() {
  await mkdir(CACHE_DIR, { recursive: true });

  console.log('Fetching posts, tags, categories, media…');
  const [posts, tags, categories, media] = await Promise.all([
    fetchAll('posts?status=publish'),
    fetchAll('tags'),
    fetchAll('categories'),
    fetchAll('media'),
  ]);
  console.log(`  ${posts.length} posts, ${tags.length} tags, ${categories.length} categories, ${media.length} media`);

  const tagName = new Map(tags.map((t) => [t.id, t.name]));
  const catSlug = new Map(categories.map((c) => [c.id, c.slug]));
  const mediaById = new Map(media.map((m) => [m.id, m]));

  const sourceFor = mediaSourceLookup(media);
  const mediaIdBySource = new Map(media.map((m) => [sourceFor(m.source_url), m.id]));
  const shownIn = new Map();

  await rm(POSTS_DIR, { recursive: true, force: true });
  await mkdir(POSTS_DIR, { recursive: true });

  const postUrlById = new Map();
  const tagCounts = new Map();
  let imageCount = 0;
  let imageBytes = 0;

  for (const p of posts) {
    const date = new Date(`${p.date_gmt}Z`);
    const slug = p.slug;
    const dir = join(POSTS_DIR, `${p.date_gmt.slice(0, 10)}-${slug}`);
    await mkdir(dir, { recursive: true });
    postUrlById.set(p.id, postUrl(date, slug));

    // Every upload URL the post references, plus the featured image.
    const html = p.content.rendered;
    const referenced = [...new Set([...html.matchAll(UPLOAD_URL)].map((m) => m[0]))];
    const featured = p.featured_media ? mediaById.get(p.featured_media) : undefined;
    if (featured) referenced.push(featured.source_url);

    // One local file per distinct source.
    const sources = [...new Set(referenced.map(sourceFor))];
    const usedNames = new Set();
    const localBySource = new Map();
    for (const src of sources) {
      let stem = basename(new URL(src).pathname).replace(/\.\w+$/, '').replace(/-scaled$/, '');
      let candidate = stem;
      for (let n = 2; usedNames.has(candidate); n++) candidate = `${stem}-${n}`;
      usedNames.add(candidate);
      localBySource.set(src, candidate);
    }
    const written = await pool(sources, 6, async (src) => {
      const { data, ext } = await shrinkImage(await cachedDownload(src));
      const file = `./${localBySource.get(src)}${ext}`;
      await writeFile(join(dir, file), data);
      return [src, file, data.length];
    });
    const fileBySource = new Map(written.map(([src, file]) => [src, file]));
    for (const src of sources) {
      const id = mediaIdBySource.get(src);
      if (id !== undefined) shownIn.set(id, [...(shownIn.get(id) ?? []), postUrl(date, slug)]);
    }
    imageCount += written.length;
    imageBytes += written.reduce((sum, [, , n]) => sum + n, 0);

    const imageMap = new Map(referenced.map((url) => [url, fileBySource.get(sourceFor(url))]));
    const body = htmlToMarkdown(html, imageMap);

    const postTags = [...new Set(p.tags.map((id) => normalizeTag(tagName.get(id) ?? '')).filter(Boolean))];
    for (const t of postTags) tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);

    const category = p.categories.map((id) => catSlug.get(id)).includes('bookfest') ? 'bookfest' : 'bookstores';

    await writeFile(join(dir, 'index.md'), frontmatter({
      title: decodeEntities(p.title.rendered),
      date,
      slug,
      category,
      tags: postTags,
      cover: featured ? fileBySource.get(sourceFor(featured.source_url)) : undefined,
      description: excerpt(body),
    }) + '\n' + body);

    console.log(`  ✓ ${postUrl(date, slug)} (${written.length} images)`);
  }

  const fixed = [
    { from: '/home/', to: '/' },
    { from: '/feed/', to: '/rss.xml' },
    ...[...postUrlById.values()].map((url) => ({ from: `${url}feed/`, to: url })),
  ];
  const all = [...buildUploadRedirects(media, postUrlById, shownIn), ...buildTagRedirects(tags), ...fixed];
  const byFrom = new Map();
  for (const r of all) if (!byFrom.has(r.from)) byFrom.set(r.from, r);
  const redirects = [...byFrom.values()].sort((a, b) => a.from.localeCompare(b.from));
  await mkdir(join(ROOT, 'src/data'), { recursive: true });
  await writeFile(REDIRECTS_FILE, JSON.stringify(redirects, null, 2) + '\n');

  console.log('');
  console.log(`${posts.length} posts`);
  console.log(`${imageCount} images, ${(imageBytes / 1e6).toFixed(1)} MB`);
  console.log(`${redirects.length} redirects`);
  console.log('');
  console.log('Tags after merging (posts):');
  for (const [t, n] of [...tagCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    console.log(`  ${String(n).padStart(3)}  ${t}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
