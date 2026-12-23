// Builds the leadership world map once, at authoring time:
//   node scripts/build-map.mjs [folder to keep the downloaded imagery in]
// Real satellite pictures from NASA (GIBS, free to use): Blue Marble for the world, and a clear MODIS day
// after the monsoon for the Mumbai coast. Both are bent onto the map's projection, lightened, and written
// to src/assets/map/. Positions (pins, the great-circle arc, the lens cities) go to src/data/map.json.
// Only the land is kept: sea and lakes are cut out, so the page shows through. No country borders are drawn. The site itself ships no map library and no map data.
import fs from 'node:fs';
import os from 'node:os';
import path_ from 'node:path';
import { createRequire } from 'node:module';
import sharp from 'sharp';
import { geoNaturalEarth1, geoPath, geoMercator } from 'd3-geo';
import { feature } from 'topojson-client';
import { presimplify, simplify, quantile } from 'topojson-simplify';

const require = createRequire(import.meta.url);
// smooth but light: 50m outlines, simplified to what shows at ~1000px
const thin = (topo, q) => { const p = presimplify(topo); return simplify(p, quantile(p, q)); };
const land50 = thin(require('world-atlas/land-50m.json'), 0.04);
const countries10 = require('world-atlas/countries-10m.json');

const W = 1000;
const round = (d, k = 1) => d.replace(/-?\d+\.\d+/g, (n) => (+n).toFixed(k)).replace(/\.0(?=\D)/g, '');

// ---------- the pictures ----------
const cache = process.argv[2] || path_.join(os.tmpdir(), 'gaiwal-map');
fs.mkdirSync(cache, { recursive: true });
const WMS = 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&STYLES=';
async function picture(file, query, w, h) {
  const p = path_.join(cache, file);
  if (!fs.existsSync(p)) {
    const r = await fetch(`${WMS}&${query}&WIDTH=${w}&HEIGHT=${h}`);
    if (!r.ok || !/image/.test(r.headers.get('content-type'))) throw new Error(`${file}: ${r.status}`);
    fs.writeFileSync(p, Buffer.from(await r.arrayBuffer()));
  }
  return (await sharp(p).removeAlpha().raw().toBuffer({ resolveWithObject: true })).data;
}
const SR = 'FORMAT=image/png&LAYERS=BlueMarble_ShadedRelief_Bathymetry';
const tiles = await Promise.all([-180, -90, 0, 90].map((x, i) => picture(`w${i}.png`, `${SR}&BBOX=${x},-90,${x + 90},90`, 1350, 2700)));
const COAST = [72.2, 18.0, 74.3, 19.7];
const coast = await picture('m-2022-10-28.jpg', `FORMAT=image/jpeg&LAYERS=MODIS_Terra_CorrectedReflectance_TrueColor&TIME=2022-10-28&BBOX=${COAST.join(',')}`, 1050, 850);

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const px = (x, y) => {
  const X = ((x % 5400) + 5400) % 5400, t = Math.floor(X / 1350);
  return [tiles[t], (clamp(y, 0, 2699) * 1350 + (X - t * 1350)) * 3];
};
function bilinear(at, x, y, out) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const [a, i] = at(x0, y0), [b, j] = at(x0 + 1, y0), [c, k] = at(x0, y0 + 1), [d, l] = at(x0 + 1, y0 + 1);
  for (let n = 0; n < 3; n++) out[n] = mix(mix(a[i + n], b[j + n], fx), mix(c[k + n], d[l + n], fx), fy);
}
const mask = async (svg, w, h) => (await sharp(Buffer.from(svg)).resize(w, h, { fit: 'fill' }).ensureAlpha().extractChannel(3).raw().toBuffer());

// ---------- the world ----------
const land = feature(land50, land50.objects.land);
// leave Antarctica out: without the sea it is only a white strip
for (const f of land.type === 'FeatureCollection' ? land.features : [land]) {
  if (f.geometry.type === 'MultiPolygon') f.geometry.coordinates = f.geometry.coordinates.filter((poly) => poly[0].some(([, lat]) => lat > -58));
}
// how much a satellite pixel is water: bluer than it is red or green
const water = (c) => smooth(5, 16, c[2] - Math.max(c[0], c[1]));
const proj = geoNaturalEarth1().fitWidth(W, { type: 'Sphere' });
const path = geoPath(proj);
// lone specks in the open Pacific and far south read as dust on the page: leave those out too
for (const f of land.type === 'FeatureCollection' ? land.features : [land]) {
  if (f.geometry.type === 'MultiPolygon') f.geometry.coordinates = f.geometry.coordinates.filter((poly) => {
    const [lon, lat] = poly[0][0], remote = (lon < -100 && lat < 40) || lon > 160 || (lat < -35 && lon > -50 && lon < 100);
    return !remote || path.area({ type: 'Polygon', coordinates: poly }) > 14;
  });
}
// 82N .. 57S
const Y0 = Math.floor(proj([0, 82])[1]), H = Math.ceil(proj([0, -57])[1] - Y0);
const VB = [0, Y0, W, H];
{
  // drawn at 3x and brought down to 2x, so coastlines are smooth
  const w = W * 3, h = H * 3, out = Buffer.alloc(w * h * 4), c = [0, 0, 0];
  const isLand = await mask(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VB.join(' ')}" width="${w}" height="${h}"><path d="${path(land)}"/></svg>`, w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const L = isLand[y * w + x] / 255;
    if (!L) continue;
    const ll = proj.invert([(x + 0.5) / 3, (y + 0.5) / 3 + Y0]);
    if (!ll || !isFinite(ll[0])) continue;
    bilinear(px, (clamp(ll[0], -180, 180) + 180) * 15 - 0.5, (90 - ll[1]) * 15 - 0.5, c);
    const o = (y * w + x) * 4;
    // land: the satellite's own colour, lifted out of the shadows and a little fresher
    const g = c.map((v) => 255 * (v / 255) ** 0.66), m = (g[0] + g[1] + g[2]) / 3;
    const veg = smooth(0, 26, g[1] - g[2]) * smooth(-14, 10, g[1] - g[0]);
    const soil = [m + (g[0] - m) * 1.12 - veg * 12, m + (g[1] - m) * 1.12 + veg * 10, m + (g[2] - m) * 1.12 - veg * 4];
    for (let n = 0; n < 3; n++) out[o + n] = clamp(soil[n], 0, 255);
    out[o + 3] = 255 * L * (1 - water(c));
  }
  const full = await sharp(out, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  fs.mkdirSync('src/assets/map', { recursive: true });
  for (const [name, width] of [['earth', 2000], ['earth-sm', 1000]])
    console.log(name, ((await sharp(full).resize(width).sharpen({ sigma: 0.6 }).webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(`src/assets/map/${name}.webp`)).size / 1024).toFixed(0) + ' KB');
}

const P = (lon, lat) => proj([lon, lat]).map((v) => +v.toFixed(1));
const places = {
  mumbai: P(72.88, 19.08),
  uk: P(-1.5, 52.6),
};
const arc = round(path({ type: 'LineString', coordinates: [[-1.5, 52.6], [72.88, 19.08]] }));

// ---------- the lens: Mumbai, Navi Mumbai and Pune on the real coastline ----------
const c10 = feature(countries10, countries10.objects.countries);
const india10 = c10.features.find((f) => f.id === '356');
// d3 rings run clockwise: this box is the small area, not the rest of the world
const box = { type: 'Polygon', coordinates: [[[72.35, 18.15], [72.35, 19.55], [74.15, 19.55], [74.15, 18.15], [72.35, 18.15]]] };
const lp = geoMercator().fitExtent([[0, 0], [100, 100]], box).clipExtent([[-2, -2], [102, 102]]);
const lpath = geoPath(lp);
// clip the land to the lens box by drawing it and letting the SVG viewBox crop it
const lensLand = round(lpath(india10), 1);
{
  const n = 640, out = Buffer.alloc(n * n * 4), c = [0, 0, 0];
  const at = (x, y) => [coast, (clamp(y, 0, 849) * 1050 + clamp(x, 0, 1049)) * 3];
  const soft = (await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${n}" height="${n}"><path d="${lensLand}"/></svg>`)).extractChannel(3).blur(1.2).raw().toBuffer());
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [lon, lat] = lp.invert([((x + 0.5) / n) * 100, ((y + 0.5) / n) * 100]);
    bilinear(at, ((lon - COAST[0]) / 2.1) * 1050 - 0.5, ((COAST[3] - lat) / 1.7) * 850 - 0.5, c);
    // take the haze out, then the same lift as the world
    const d = [(c[0] - 34) / 118, (c[1] - 44) / 104, (c[2] - 42) / 122].map((v) => 255 * clamp(v, 0, 1) ** 0.82);
    const o = (y * n + x) * 4;
    for (let k = 0; k < 3; k++) out[o + k] = d[k];
    out[o + 3] = soft[y * n + x];
  }
  console.log('coast', ((await sharp(out, { raw: { width: n, height: n, channels: 4 } }).sharpen({ sigma: 0.7 }).webp({ quality: 82, effort: 6 }).toFile('src/assets/map/coast.webp')).size / 1024).toFixed(0) + ' KB');
}
const L = (lon, lat) => lp([lon, lat]).map((v) => +v.toFixed(1));
const lens = {
  mumbai: L(72.86, 19.05),
  navi: L(73.02, 19.04),
  pune: L(73.86, 18.52),
};

fs.writeFileSync('src/data/map.json', JSON.stringify({ viewBox: VB.join(' '), w: VB[2], h: VB[3], y0: VB[1], places, arc, lens }, null, 1));
console.log('map', VB.join(' '));
