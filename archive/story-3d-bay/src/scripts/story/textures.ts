// Procedural, tileable textures drawn on canvas: no image downloads, nothing to license.
import * as THREE from 'three';

/* ---------- tileable value noise ---------- */
function hash(x: number, y: number, s: number) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x: number, y: number, period: number, seed: number) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const p = (n: number) => ((n % period) + period) % period;
  const a = hash(p(xi), p(yi), seed), b = hash(p(xi + 1), p(yi), seed);
  const c = hash(p(xi), p(yi + 1), seed), d = hash(p(xi + 1), p(yi + 1), seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** fractal noise, tileable over [0,1) */
export function fbm(x: number, y: number, base: number, oct: number, seed = 1) {
  let sum = 0, amp = 0.5, freq = base, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += vnoise(x * freq, y * freq, freq, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function canvas(size: number) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  return { c, ctx, img: ctx.createImageData(size, size) };
}

function tex(c: HTMLCanvasElement, srgb: boolean, aniso: number, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** height field -> tangent-space normal map */
function normalFromHeight(h: Float32Array, size: number, strength: number) {
  const { c, ctx, img } = canvas(size);
  const at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Grime atlas used by every facade (tiles every 24 m):
 * R = large-scale weathering, G = rain streaks (vertical), B = fine speckle.
 */
export function grimeTexture(aniso: number, size = 512) {
  const { c, ctx, img } = canvas(size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const big = fbm(u, v, 3, 5, 3);
      // streaks: noise stretched vertically, modulated per column
      const col = fbm(u, 0.5, 48, 2, 9);
      const streak = Math.pow(col, 1.6) * (0.35 + 0.65 * fbm(u, v, 4, 3, 7)) * 1.6;
      const fine = fbm(u, v, 64, 3, 11);
      const i = (y * size + x) * 4;
      img.data[i] = big * 255;
      img.data[i + 1] = Math.min(1, streak) * 255;
      img.data[i + 2] = fine * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return tex(c, false, aniso);
}

/** Exposed concrete / plaster with pores: albedo (sRGB) + normal. */
export function concreteTextures(aniso: number, size = 512) {
  const { c, ctx, img } = canvas(size);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n = fbm(u, v, 4, 6, 21);
      const pores = fbm(u, v, 96, 2, 33);
      const pit = pores > 0.78 ? -0.6 : 0;
      h[y * size + x] = n * 0.6 + pores * 0.25 + pit;
      const g = 0.62 + (n - 0.5) * 0.22 + (pores - 0.5) * 0.08 + pit * 0.12;
      const i = (y * size + x) * 4;
      img.data[i] = g * 255;
      img.data[i + 1] = g * 0.985 * 255;
      img.data[i + 2] = g * 0.955 * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return { map: tex(c, true, aniso), normal: tex(normalFromHeight(h, size, 2.2), false, aniso) };
}

/** Honed travertine cladding with veins and stone joints (1 tile = 4 m x 4 m). */
export function stoneTextures(aniso: number, size = 512) {
  const { c, ctx, img } = canvas(size);
  const h = new Float32Array(size * size);
  const slabsX = 4, slabsY = 6; // 1.0 m x 0.66 m panels
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const vein = Math.abs(Math.sin((v * 14 + fbm(u, v, 4, 4, 41) * 3.2) * Math.PI));
      const veinMask = Math.pow(1 - vein, 18);
      const tone = fbm(u, v, 5, 5, 44);
      const fx = (u * slabsX) % 1, fy = (v * slabsY) % 1;
      const joint = fx < 0.006 || fy < 0.009 ? 1 : 0;
      const i = (y * size + x) * 4;
      const base = 0.83 + (tone - 0.5) * 0.12 - veinMask * 0.18 - joint * 0.45;
      img.data[i] = base * 255;
      img.data[i + 1] = base * 0.93 * 255;
      img.data[i + 2] = base * 0.82 * 255;
      img.data[i + 3] = 255;
      h[y * size + x] = -joint * 1.2 - veinMask * 0.15 + tone * 0.1;
    }
  ctx.putImageData(img, 0, 0);
  return { map: tex(c, true, aniso), normal: tex(normalFromHeight(h, size, 1.6), false, aniso) };
}

/** Asphalt (sRGB) with aggregate + matching normal. */
export function asphaltTextures(aniso: number, size = 512) {
  const { c, ctx, img } = canvas(size);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const agg = fbm(u, v, 128, 2, 51);
      const patch = fbm(u, v, 3, 4, 57);
      const g = 0.16 + (agg - 0.5) * 0.09 + (patch - 0.5) * 0.06;
      const i = (y * size + x) * 4;
      img.data[i] = g * 255;
      img.data[i + 1] = g * 255;
      img.data[i + 2] = g * 1.04 * 255;
      img.data[i + 3] = 255;
      h[y * size + x] = agg;
    }
  ctx.putImageData(img, 0, 0);
  return { map: tex(c, true, aniso), normal: tex(normalFromHeight(h, size, 3), false, aniso) };
}

/** Road surface strip: dashed centre line + edge lines, mapped along the road (u across, v along). */
export function roadMarkings(aniso: number) {
  const W = 256, H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff';
  ctx.fillRect(10, 0, 5, H);
  ctx.fillRect(W - 15, 0, 5, H);
  for (let y = 0; y < H; y += 128) ctx.fillRect(W / 2 - 3, y, 6, 64);
  const t = tex(c, false, aniso);
  return t;
}

/** Tileable ripple normals for the sea. */
export function waterNormals(aniso: number, size = 256) {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      h[y * size + x] = fbm(u, v, 6, 5, 61) * 0.7 + fbm(u, v, 24, 3, 67) * 0.3;
    }
  return tex(normalFromHeight(h, size, 9), false, aniso);
}

/** Crane lattice (alpha mask): repeating X-braced panel. */
export function latticeTexture(aniso: number) {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 10;
  ctx.strokeRect(0, 0, s, s);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(s, s);
  ctx.moveTo(s, 0);
  ctx.lineTo(0, s);
  ctx.stroke();
  return tex(c, false, aniso);
}

/** Soft round sprite for lamp glows, stars and car lights. */
export function glowSprite() {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Tree canopy leaf mask texture (alpha + tint variation) for billboard-free icosphere canopies. */
export function foliageTextures(aniso: number, size = 256) {
  const { c, ctx, img } = canvas(size);
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n = fbm(u, v, 16, 4, 71);
      const i = (y * size + x) * 4;
      const g = 0.55 + (n - 0.5) * 0.9;
      img.data[i] = g * 255;
      img.data[i + 1] = g * 255;
      img.data[i + 2] = g * 255;
      img.data[i + 3] = 255;
      h[y * size + x] = n;
    }
  ctx.putImageData(img, 0, 0);
  return { map: tex(c, false, aniso), normal: tex(normalFromHeight(h, size, 6), false, aniso) };
}
