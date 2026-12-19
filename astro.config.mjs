import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://gaiwalgroup.com',
  trailingSlash: 'ignore',
  integrations: [sitemap()],
  // inline all CSS: removes the render-blocking stylesheet requests
  build: { inlineStylesheets: 'always' },
});
