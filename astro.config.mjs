import { existsSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import vercel from '@astrojs/vercel';
import node from '@astrojs/node';
import { ventures } from './src/data/ventures.ts';

// the backend reads process.env; locally those values live in .env
if (existsSync('.env')) process.loadEnvFile('.env');
const site = 'https://gaiwalgroup.com';

export default defineConfig({
  site,
  trailingSlash: 'ignore',
  // pages are rendered on request so that edits in /admin show without a rebuild; the host keeps a copy at the edge
  output: 'server',
  adapter: process.env.VERCEL ? vercel({ maxDuration: 60 }) : node({ mode: 'standalone' }),
  // our own check (sameOrigin in src/server/request.ts) covers every write, JSON included, and reads the real host behind a proxy
  security: { checkOrigin: false },
  integrations: [sitemap({ filter: (p) => !p.includes('/admin'), customPages: ventures.map((v) => `${site}/ventures/${v.slug}/`) })],
  compressHTML: true, // Astro 7's new default drops spaces between inline elements
  // inline all CSS: removes the render-blocking stylesheet requests
  build: { inlineStylesheets: 'always' },
  // dev only: prepare these up front. Found late, they are re-bundled mid-visit and the running page's
  // copies answer 504, which leaves the 3D sections blank until the server is restarted.
  vite: { optimizeDeps: { include: ['gsap', 'gsap/ScrollTrigger', 'lenis', 'three', 'three/examples/jsm/objects/Sky.js', 'three/examples/jsm/objects/Water.js', 'three/examples/jsm/postprocessing/EffectComposer.js', 'three/examples/jsm/postprocessing/FXAAPass.js', 'three/examples/jsm/postprocessing/GTAOPass.js', 'three/examples/jsm/postprocessing/OutputPass.js', 'three/examples/jsm/postprocessing/RenderPass.js', 'three/examples/jsm/postprocessing/SMAAPass.js', 'three/examples/jsm/postprocessing/ShaderPass.js', 'three/examples/jsm/postprocessing/UnrealBloomPass.js', 'three/examples/jsm/utils/BufferGeometryUtils.js'] } },
});
