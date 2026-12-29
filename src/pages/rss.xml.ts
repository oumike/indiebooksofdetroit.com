import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { descriptionOf, getPosts, urlOf } from '../lib/posts.ts';
import { SITE } from '../site.config.ts';

export async function GET(context: APIContext) {
  const posts = await getPosts();
  return rss({
    title: SITE.title,
    description: SITE.description,
    site: context.site!,
    trailingSlash: true,
    items: posts.map((post) => ({
      title: post.data.title,
      link: urlOf(post),
      pubDate: post.data.date,
      description: descriptionOf(post),
      categories: post.data.tags,
    })),
  });
}
