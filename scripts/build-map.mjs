// Builds the leadership world map from Natural Earth data (world-atlas), once, at authoring time:
//   node scripts/build-map.mjs
// Writes public/img/world-map.svg (land, India, graticule; lazy-loaded image) and
// src/data/map.json (viewBox, projected pins, the great-circle arc, the lens coastline).
// The site itself ships no map library and no map data.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { geoNaturalEarth1, geoPath, geoGraticule, geoMercator } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import { presimplify, simplify, quantile } from 'topojson-simplify';

const require = createRequire(import.meta.url);
// smooth but light: 50m outlines, simplified to what shows at ~1000px
const thin = (topo, q) => { const p = presimplify(topo); return simplify(p, quantile(p, q)); };
const land50 = thin(require('world-atlas/land-50m.json'), 0.04);
const countries50 = thin(require('world-atlas/countries-50m.json'), 0.04);
const countries10 = require('world-atlas/countries-10m.json');

const W = 1000;
const round = (d, k = 1) => d.replace(/-?\d+\.\d+/g, (n) => (+n).toFixed(k)).replace(/\.0(?=\D)/g, '');

// ---------- the world ----------
const land = feature(land50, land50.objects.land);
// leave Antarctica out: it only takes space
for (const f of land.type === 'FeatureCollection' ? land.features : [land]) {
  if (f.geometry.type === 'MultiPolygon') f.geometry.coordinates = f.geometry.coordinates.filter((poly) => poly[0].some(([, lat]) => lat > -58));
}
const countries = feature(countries50, countries50.objects.countries);
const india = countries.features.find((f) => f.id === '356');

const proj = geoNaturalEarth1().fitWidth(W, { type: 'Sphere' });
const path = geoPath(proj);
// crop to 82N .. 57S
const yTop = proj([0, 82])[1], yBot = proj([0, -57])[1];
const VB = [0, Math.floor(yTop), W, Math.ceil(yBot - yTop)];

const grat = geoGraticule().step([30, 30]).extentMinor([[-180, -60], [180, 80]])();
const borders = mesh(countries50, countries50.objects.countries, (a, b) => a !== b);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VB.join(' ')}">
<path d="${round(path(grat))}" fill="none" stroke="#1b2346" stroke-opacity=".07" stroke-width=".8"/>
<path d="${round(path(land))}" fill="#1b2346" fill-opacity=".085" stroke="#1b2346" stroke-opacity=".28" stroke-width=".7" stroke-linejoin="round"/>
<path d="${round(path(borders))}" fill="none" stroke="#1b2346" stroke-opacity=".1" stroke-width=".45"/>
<path d="${round(path(india))}" fill="#3e6b1f" fill-opacity=".2" stroke="#3e6b1f" stroke-opacity=".55" stroke-width=".8" stroke-linejoin="round"/>
</svg>`;
fs.writeFileSync('public/img/world-map.svg', svg);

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
const L = (lon, lat) => lp([lon, lat]).map((v) => +v.toFixed(1));
const lens = {
  land: lensLand,
  mumbai: L(72.86, 19.05),
  navi: L(73.02, 19.04),
  pune: L(73.86, 18.52),
};

fs.writeFileSync('src/data/map.json', JSON.stringify({ viewBox: VB.join(' '), w: VB[2], h: VB[3], y0: VB[1], places, arc, lens }, null, 1));
console.log('world-map.svg', (svg.length / 1024).toFixed(1) + ' KB', 'lens', (lensLand.length / 1024).toFixed(1) + ' KB', VB);
