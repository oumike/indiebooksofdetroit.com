import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const posts = defineCollection({
  loader: glob({ pattern: '*/index.md', base: './src/content/posts' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      date: z.coerce.date(),
      slug: z.string(),
      category: z.enum(['bookstores', 'bookfest']),
      tags: z.array(z.string()).default([]),
      cover: image().optional(),
      description: z.string().optional(),
      draft: z.boolean().default(false),
    }),
});

export const collections = { posts };
