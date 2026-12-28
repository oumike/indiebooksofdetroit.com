// @ts-check
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://indiebooksofdetroit.com',
  trailingSlash: 'always',
  build: { format: 'directory' },
  // Gives Markdown images a srcset; the lightbox opens the largest candidate.
  image: { layout: 'constrained' },
  integrations: [sitemap()],
});
