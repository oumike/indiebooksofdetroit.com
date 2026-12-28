import type { ImageMetadata } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import { postDescription } from './text.ts';
import { postUrl } from './urls.ts';

export type Post = CollectionEntry<'posts'>;

/** Published posts, newest first. Drafts show only in `astro dev`. */
export async function getPosts(): Promise<Post[]> {
  const posts = await getCollection('posts', ({ data }) => import.meta.env.DEV || !data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export const urlOf = (post: Post): string => postUrl(post.data.date, post.data.slug);

export const descriptionOf = (post: Post): string => postDescription(post.data.description, post.body);

/** Every tag with its post count, most used first. */
export function tagCounts(posts: Post[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of posts) for (const t of p.data.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

const photos = import.meta.glob<{ default: ImageMetadata }>('/src/content/posts/*/*.{jpg,jpeg,png,gif}', { eager: true });

/** The image to share a post with: its cover, else its first photo. */
export function shareImage(post: Post): ImageMetadata | undefined {
  if (post.data.cover) return post.data.cover;
  const first = post.body?.match(/!\[[^\]]*\]\(\.\/([^)\s]+)\)/)?.[1];
  if (!first || !post.filePath) return undefined;
  return photos[`/${post.filePath.replace(/[^/]+$/, '')}${first}`]?.default;
}

export const displayDate = (date: Date): string =>
  date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
