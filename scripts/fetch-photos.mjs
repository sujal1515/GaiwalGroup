// Brings every demo photo the site uses into the project (public/img/p), so no page depends on an
// outside photo service. Run again after adding a key to src/data/images.ts or amenities.ts:
//   node --experimental-strip-types scripts/fetch-photos.mjs
// Also writes src/data/photos.json: the shape (height / width) and widths of every local picture.
import { mkdir, readdir, readFile, writeFile, stat } from 'node:fs/promises';
import sharp from 'sharp';
import { IMG } from '../src/data/images.ts';
import { amenities } from '../src/data/amenities.ts';

const out = new URL('../public/img/p/', import.meta.url);
const own = new URL('../public/img/', import.meta.url);
await mkdir(out, { recursive: true });

// only the photos some page really asks for
const files = [];
for (const d of ['pages', 'components', 'data']) {
  const base = new URL(`../src/${d}/`, import.meta.url);
  for (const f of await readdir(base, { recursive: true })) {
    if (/\.(astro|ts)$/.test(f) && !/^images\.ts$/.test(f)) files.push(await readFile(new URL(f.replaceAll('\\', '/'), base), 'utf8'));
  }
}
const all = files.join('\n');
const jobs = Object.entries(IMG).filter(([k]) => new RegExp(`['"]${k}['"]`).test(all)).map(([key, id]) => ({ key, id, widths: [480, 800, 1200, 1800] }));
for (const a of amenities) jobs.push({ key: a.img, id: a.id, widths: [600, 900, 1200], crop: 0.625 });

const exists = (u) => stat(u).then(() => true, () => false);
const photos = {};
const one = async ({ key, id, widths, crop }) => {
  const urls = widths.map((w) => new URL(`${key}-${w}.webp`, out));
  if (!(await Promise.all(urls.map(exists))).every(Boolean)) {
    const top = Math.max(...widths);
    const px = id.match(/^pexels:(\d+)$/)?.[1];
    const r = await fetch(px ? `https://images.pexels.com/photos/${px}/pexels-photo-${px}.jpeg?auto=compress&cs=tinysrgb&w=${top}` : `https://images.unsplash.com/photo-${id}?auto=format&fm=jpg&fit=crop&w=${top}${crop ? `&h=${top * crop}` : ''}&q=88`);
    if (!r.ok) throw new Error(`${key}: ${r.status}`);
    const src = Buffer.from(await r.arrayBuffer());
    await Promise.all(widths.map((w, i) => sharp(src).resize({ width: w }).webp({ quality: w > 1200 ? 66 : 72, effort: 5 }).toFile(urls[i].pathname.replace(/^\/([A-Z]:)/i, '$1').replaceAll('%20', ' '))));
  }
  const m = await sharp(await readFile(urls[0])).metadata();
  photos[key] = { r: +(m.height / m.width).toFixed(4), w: widths, p: 'p/' };
};
const queue = [...jobs];
await Promise.all(Array.from({ length: 6 }, async () => { for (let j; (j = queue.shift()); ) await one(j); }));

// the client's own pictures, already in public/img as <key>-<width>.webp
for (const f of (await readdir(own)).sort()) {
  const m = f.match(/^((?:sandip|jayant|project)-[a-z0-9]+)-(\d+)\.webp$/);
  if (!m) continue;
  const q = (photos[m[1]] ??= { r: 0, w: [], p: '' });
  q.w.push(+m[2]);
  if (!q.r) { const d = await sharp(await readFile(new URL(f, own))).metadata(); q.r = +(d.height / d.width).toFixed(4); }
}
for (const q of Object.values(photos)) q.w.sort((a, b) => a - b);
await writeFile(new URL('../src/data/photos.json', import.meta.url), JSON.stringify(Object.fromEntries(Object.entries(photos).sort()), null, 1) + '\n');
console.log(jobs.length, 'photos,', Object.keys(photos).length, 'in all');
