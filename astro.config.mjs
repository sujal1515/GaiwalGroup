import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://gaiwalgroup.com',
  trailingSlash: 'ignore',
  integrations: [sitemap()],
  // inline all CSS: removes the render-blocking stylesheet requests
  build: { inlineStylesheets: 'always' },
  // dev only: prepare these up front. Found late, they are re-bundled mid-visit and the running page's
  // copies answer 504, which leaves the 3D sections blank until the server is restarted.
  vite: { optimizeDeps: { include: ['gsap', 'gsap/ScrollTrigger', 'lenis', 'three', 'three/examples/jsm/objects/Sky.js', 'three/examples/jsm/objects/Water.js', 'three/examples/jsm/postprocessing/EffectComposer.js', 'three/examples/jsm/postprocessing/FXAAPass.js', 'three/examples/jsm/postprocessing/GTAOPass.js', 'three/examples/jsm/postprocessing/OutputPass.js', 'three/examples/jsm/postprocessing/RenderPass.js', 'three/examples/jsm/postprocessing/SMAAPass.js', 'three/examples/jsm/postprocessing/ShaderPass.js', 'three/examples/jsm/postprocessing/UnrealBloomPass.js', 'three/examples/jsm/utils/BufferGeometryUtils.js'] } },
});
