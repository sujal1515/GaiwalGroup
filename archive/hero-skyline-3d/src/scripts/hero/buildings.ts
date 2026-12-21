// Ten original buildings for the hero skyline, modelled with real depth: recessed glass, piers,
// slab edges, fins, balconies, louvres and crowns, so every edge reads clearly.
// Each builder fills a Kit with geometry per material; the skyline merges and skins them.
import * as THREE from 'three';

export type MatKey =
  | 'stucco'
  | 'paint'
  | 'paint2'
  | 'cladding'
  | 'sandstone'
  | 'tiles'
  | 'brick'
  | 'cedar'
  | 'concrete'
  | 'marble'
  | 'glass'
  | 'glassDark'
  | 'railing'
  | 'bronze'
  | 'metal'
  | 'leaf'
  | 'trunk'
  | 'planter';

export const FH = 3.3; // floor-to-floor height (m)

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v = new THREE.Vector3();
const sc = new THREE.Vector3(1, 1, 1);

export class Kit {
  parts = new Map<MatKey, THREE.BufferGeometry[]>();
  tint?: Partial<Record<MatKey, string>>;
  add(key: MatKey, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    if (geo.attributes.uv1) geo.deleteAttribute('uv1');
    geo.applyMatrix4(m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), sc));
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key)!.push(geo);
    return this;
  }
  /** box sitting on y (base), centred on x/z */
  box(key: MatKey, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(0, h / 2, 0);
    return this.add(key, g, x, y, z, ry);
  }
  cyl(key: MatKey, r: number, h: number, x: number, y: number, z: number, seg = 32, rBottom = r, open = false) {
    const g = new THREE.CylinderGeometry(r, rBottom, h, seg, 1, open);
    g.translate(0, h / 2, 0);
    return this.add(key, g, x, y, z);
  }
  /** extrude a plan shape (x, z) upward from y by h */
  slab(key: MatKey, shape: THREE.Shape, y: number, h: number, ry = 0, bevel = 0) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: h - bevel * 2,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
      curveSegments: 18,
    });
    g.rotateX(Math.PI / 2); // shape (x, y) -> (x, z), extrusion goes down: flip below
    g.translate(0, h - bevel, 0);
    return this.add(key, g, 0, y, 0, ry);
  }
}

/* ---------- plan shapes (shape y is world z) ---------- */
export const rectShape = (w: number, d: number, r = 0) => {
  const s = new THREE.Shape();
  const x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2;
  if (r <= 0) {
    s.moveTo(x0, z0);
    s.lineTo(x1, z0);
    s.lineTo(x1, z1);
    s.lineTo(x0, z1);
    s.closePath();
    return s;
  }
  s.moveTo(x0 + r, z0);
  s.lineTo(x1 - r, z0);
  s.quadraticCurveTo(x1, z0, x1, z0 + r);
  s.lineTo(x1, z1 - r);
  s.quadraticCurveTo(x1, z1, x1 - r, z1);
  s.lineTo(x0 + r, z1);
  s.quadraticCurveTo(x0, z1, x0, z1 - r);
  s.lineTo(x0, z0 + r);
  s.quadraticCurveTo(x0, z0, x0 + r, z0);
  return s;
};
const chamferShape = (w: number, d: number, c: number) => {
  const s = new THREE.Shape();
  const x0 = -w / 2, x1 = w / 2, z0 = -d / 2, z1 = d / 2;
  s.moveTo(x0 + c, z0);
  s.lineTo(x1 - c, z0);
  s.lineTo(x1, z0 + c);
  s.lineTo(x1, z1 - c);
  s.lineTo(x1 - c, z1);
  s.lineTo(x0 + c, z1);
  s.lineTo(x0, z1 - c);
  s.lineTo(x0, z0 + c);
  s.closePath();
  return s;
};

/* ---------- reusable elements ---------- */
/** a block with a deep punched-window grid: spandrel bands, piers and glass set back behind them */
function gridBlock(
  k: Kit,
  o: { w: number; d: number; y0: number; floors: number; bay: number; pier: number; spand: number; depth: number; wall: MatKey; glass?: MatKey; roof?: MatKey },
) {
  const H = o.floors * FH;
  const t = o.depth;
  k.box(o.glass ?? 'glass', o.w - t * 2 + 0.02, H, o.d - t * 2 + 0.02, 0, o.y0, 0);
  for (let f = 0; f <= o.floors; f++) {
    const y = o.y0 + f * FH - (f === o.floors ? o.spand : 0);
    const h = f === 0 ? o.spand * 0.6 : o.spand;
    k.box(o.wall, o.w, h, t, 0, y, o.d / 2 - t / 2);
    k.box(o.wall, o.w, h, t, 0, y, -o.d / 2 + t / 2);
    k.box(o.wall, t, h, o.d - t * 2, o.w / 2 - t / 2, y, 0);
    k.box(o.wall, t, h, o.d - t * 2, -o.w / 2 + t / 2, y, 0);
  }
  const piersAlong = (len: number, cb: (p: number) => void) => {
    const n = Math.max(1, Math.round(len / o.bay));
    for (let i = 0; i <= n; i++) cb(-len / 2 + (len * i) / n);
  };
  piersAlong(o.w - o.pier, (x) => {
    k.box(o.wall, o.pier, H, t, x, o.y0, o.d / 2 - t / 2);
    k.box(o.wall, o.pier, H, t, x, o.y0, -o.d / 2 + t / 2);
  });
  piersAlong(o.d - o.pier, (z) => {
    k.box(o.wall, t, H, o.pier, o.w / 2 - t / 2, o.y0, z);
    k.box(o.wall, t, H, o.pier, -o.w / 2 + t / 2, o.y0, z);
  });
  // roof slab and parapet coping
  k.box(o.roof ?? 'concrete', o.w - t * 2, 0.3, o.d - t * 2, 0, o.y0 + H - 0.3, 0);
  k.box(o.wall, o.w + 0.3, 0.25, o.d + 0.3, 0, o.y0 + H + 0.9, 0);
  k.box(o.wall, o.w, 0.9, t, 0, o.y0 + H, o.d / 2 - t / 2);
  k.box(o.wall, o.w, 0.9, t, 0, o.y0 + H, -o.d / 2 + t / 2);
  k.box(o.wall, t, 0.9, o.d, o.w / 2 - t / 2, o.y0 + H, 0);
  k.box(o.wall, t, 0.9, o.d, -o.w / 2 + t / 2, o.y0 + H, 0);
  return o.y0 + H;
}

/** glass railing following a polyline at height y */
function railing(k: Kit, pts: [number, number][], y: number, closed = false) {
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length];
    const len = Math.hypot(x1 - x0, z1 - z0);
    const ang = Math.atan2(-(z1 - z0), x1 - x0);
    k.box('railing', len, 1.05, 0.04, (x0 + x1) / 2, y, (z0 + z1) / 2, ang);
    k.box('metal', len, 0.06, 0.08, (x0 + x1) / 2, y + 1.05, (z0 + z1) / 2, ang);
  }
}

/** a rounded tree: trunk + three lumpy canopy masses */
export function tree(k: Kit, x: number, z: number, h: number, y = 0, rnd = Math.random) {
  k.cyl('trunk', 0.14 * (h / 7), h * 0.55, x, y, z, 7, 0.2 * (h / 7));
  const lump = (cx: number, cy: number, cz: number, r: number) => {
    const g = new THREE.IcosahedronGeometry(r, 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = 1 + 0.16 * Math.sin(v.x * 3.1 + v.y * 2.3) * Math.cos(v.z * 2.7 - v.y);
      p.setXYZ(i, v.x * n, v.y * n * 0.85, v.z * n);
    }
    g.computeVertexNormals();
    k.add('leaf', g, cx, cy, cz);
  };
  const r = h * 0.28;
  lump(x, y + h * 0.66, z, r);
  lump(x + r * 0.6 * (rnd() - 0.3), y + h * 0.56, z + r * 0.5 * (rnd() - 0.5), r * 0.75);
  lump(x - r * 0.6 * rnd(), y + h * 0.6, z - r * 0.4 * rnd(), r * 0.7);
}

export function palm(k: Kit, x: number, z: number, h: number, y = 0) {
  k.cyl('trunk', 0.16, h, x, y, z, 7, 0.24);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const g = new THREE.BoxGeometry(3.4, 0.05, 0.55);
    g.translate(1.7, 0, 0);
    g.rotateZ(-0.45 - (i % 2) * 0.2);
    g.rotateY(a);
    k.add('leaf', g, x, y + h, z);
  }
}

/* ======================= the ten buildings ======================= */
export type BuildingDef = { name: string; width: number; build: (k: Kit, rnd: () => number) => void };

export const BUILDINGS: BuildingDef[] = [
  {
    // 1 · residences with flowing balconies: every slab edge waves a little further than the last
    name: 'wave',
    width: 28,
    build(k) {
      const floors = 17, W = 24, D = 16;
      k.box('marble', W - 2, FH * 2, D - 2, 0, 0, 0);
      k.box('glassDark', W - 3, FH * 2 - 0.4, D - 1.6, 0, 0, 0.3);
      k.box('glass', W - 1.4, floors * FH - FH * 2, D - 3.2, 0, FH * 2, -0.4);
      // solid stucco end walls
      k.box('stucco', 0.5, floors * FH, D - 1, W / 2 - 0.9, 0, -0.3);
      k.box('stucco', 0.5, floors * FH, D - 1, -W / 2 + 0.9, 0, -0.3);
      for (let f = 2; f <= floors; f++) {
        const y = f * FH - 0.3;
        const s = new THREE.Shape();
        const pts: [number, number][] = [];
        for (let i = 0; i <= 24; i++) {
          const x = -W / 2 + (W * i) / 24;
          const z = D / 2 + 1.1 + 1.5 * Math.sin((i / 24) * Math.PI * 2 + f * 0.42) * Math.sin((i / 24) * Math.PI);
          pts.push([x, z]);
        }
        s.moveTo(-W / 2, -D / 2);
        s.lineTo(W / 2, -D / 2);
        pts
          .slice()
          .reverse()
          .forEach(([x, z]) => s.lineTo(x, z));
        s.closePath();
        k.slab('stucco', s, y, 0.34, 0, 0.05);
        if (f < floors) railing(k, pts.map(([x, z]) => [x, z - 0.15]), y + 0.34);
      }
      // roof pergola in cedar
      for (let x = -W / 2 + 2; x <= W / 2 - 2; x += 1.2) k.box('cedar', 0.18, 0.4, D - 4, x, floors * FH + 2.6, -0.6);
      k.box('bronze', 0.25, 2.6, 0.25, -W / 2 + 2, floors * FH, D / 2 - 2.5);
      k.box('bronze', 0.25, 2.6, 0.25, W / 2 - 2, floors * FH, D / 2 - 2.5);
    },
  },
  {
    // 2 · glass office tower behind deep cedar fins, chamfered corners and a framed crown
    name: 'fins',
    width: 30,
    build(k) {
      const floors = 28, W = 20, D = 20, c = 3.2;
      k.slab('sandstone', chamferShape(W + 6, D + 6, c + 2), 0, FH * 2, 0, 0.06);
      k.box('glassDark', 8, FH * 2 - 0.6, 0.4, 0, 0, (D + 6) / 2 + 0.05);
      k.slab('glass', chamferShape(W, D, c), FH * 2, floors * FH - FH * 2);
      for (let f = 2; f <= floors; f += 1) k.slab('cladding', chamferShape(W + 0.3, D + 0.3, c + 0.12), f * FH - 0.25, 0.5, 0, 0.04);
      const H = floors * FH - FH * 2;
      const fin = (x: number, z: number, ry: number) => k.box('cedar', 0.18, H, 0.75, x, FH * 2, z, ry);
      for (let x = -W / 2 + c + 0.8; x <= W / 2 - c - 0.8; x += 1.6) {
        fin(x, D / 2 + 0.38, 0);
        fin(x, -D / 2 - 0.38, 0);
      }
      for (let z = -D / 2 + c + 0.8; z <= D / 2 - c - 0.8; z += 1.6) {
        fin(W / 2 + 0.38, z, Math.PI / 2);
        fin(-W / 2 - 0.38, z, Math.PI / 2);
      }
      // crown: setback glass lantern in a bronze frame, mast
      const top = floors * FH;
      k.slab('glass', chamferShape(W - 4, D - 4, c - 1), top, 9);
      k.slab('bronze', chamferShape(W + 0.4, D + 0.4, c + 0.15), top + 9, 0.9, 0, 0.04);
      for (const [x, z] of [[-W / 2 + c, D / 2], [W / 2 - c, D / 2], [-W / 2 + c, -D / 2], [W / 2 - c, -D / 2]] as [number, number][]) k.box('bronze', 0.5, 9, 0.5, x, top, z);
      k.cyl('metal', 0.18, 14, 0, top + 9.9, 0, 8, 0.35);
    },
  },
  {
    // 3 · terraced residences: four tiers stepping back, each terrace planted
    name: 'terraces',
    width: 36,
    build(k, rnd) {
      const tiers = [
        [32, 22, 6],
        [27, 19, 6],
        [22, 16, 5],
        [17, 13, 5],
      ];
      let y = 0;
      tiers.forEach(([w, d, n], i) => {
        const top = gridBlock(k, { w, d, y0: y, floors: n, bay: 3.4, pier: 0.7, spand: 1.0, depth: 0.55, wall: 'tiles', roof: 'concrete' });
        if (i < tiers.length - 1) {
          const [nw, nd] = tiers[i + 1];
          // planters and trees on the terrace in front of the next tier
          k.box('planter', w - 1.2, 0.9, 1.2, 0, top + 0.3, d / 2 - 1.2);
          k.box('leaf', w - 1.6, 0.5, 0.9, 0, top + 1.1, d / 2 - 1.2);
          for (let t = 0; t < 4; t++) tree(k, -w / 2 + 3 + t * ((w - 6) / 3), d / 2 - 1.3, 3.2 + rnd(), top + 1.1, rnd);
          railing(k, [[-w / 2 + 0.3, d / 2 - 0.3], [w / 2 - 0.3, d / 2 - 0.3]], top + 1.1);
          void nw;
          void nd;
        }
        y = top + 0.9 + 0.25;
      });
    },
  },
  {
    // 4 · brick mansion block: deep reveals, timber shutters, a stone base and cornice
    name: 'brick',
    width: 30,
    build(k, rnd) {
      const W = 25, D = 18;
      k.box('sandstone', W + 0.6, FH * 2, D + 0.6, 0, 0, 0);
      for (let x = -W / 2 + 2; x <= W / 2 - 2; x += 3.5) k.box('glassDark', 2.2, FH * 1.6, 0.3, x, 0.3, D / 2 + 0.2);
      k.box('sandstone', W + 1.2, 0.5, D + 1.2, 0, FH * 2 - 0.1, 0);
      const top = gridBlock(k, { w: W, d: D, y0: FH * 2, floors: 11, bay: 3.1, pier: 1.2, spand: 1.25, depth: 0.5, wall: 'brick', glass: 'glassDark' });
      // stone sills and timber shutters on the street face
      const n = Math.round((W - 1.2) / 3.1);
      for (let f = 2; f < 13; f++) {
        for (let i = 0; i < n; i++) {
          const x = -W / 2 + 0.6 + ((W - 1.2) * (i + 0.5)) / n;
          k.box('sandstone', 2.0, 0.12, 0.35, x, f * FH + 1.18, D / 2 + 0.12);
          if (rnd() < 0.35) k.box('cedar', 0.85, 1.9, 0.08, x - 1.0, f * FH + 1.3, D / 2 + 0.04);
        }
      }
      k.box('sandstone', W + 1.4, 1.1, D + 1.4, 0, top + 0.6, 0);
      k.box('sandstone', W + 0.8, 0.35, D + 0.8, 0, top + 1.7, 0);
    },
  },
  {
    // 5 · twisting tower: every floor turns two degrees
    name: 'twist',
    width: 30,
    build(k) {
      const floors = 25;
      for (let f = 0; f < floors; f++) {
        const ry = (f * 2.1 * Math.PI) / 180;
        k.box(f < 2 ? 'glassDark' : 'glass', 16.6, FH - 0.36, 16.6, 0, f * FH + 0.36, 0, ry);
        k.slab('stucco', rectShape(19, 19, 2.4), f * FH, 0.36, ry, 0.05);
      }
      k.slab('stucco', rectShape(19, 19, 2.4), floors * FH, 0.5, (floors * 2.1 * Math.PI) / 180, 0.05);
      k.slab('bronze', rectShape(12, 12, 1.6), floors * FH + 0.5, 4, (floors * 2.1 * Math.PI) / 180);
    },
  },
  {
    // 6 · exoskeleton: a concrete frame with cross-bracing, glass set deep inside
    name: 'frame',
    width: 32,
    build(k) {
      const floors = 20, W = 22, H = floors * FH;
      k.box('glass', W - 2.4, H, W - 2.4, 0, 0, 0);
      const cols = [-11, -5.5, 0, 5.5, 11];
      cols.forEach((p) => {
        k.box('concrete', 0.9, H + 1, 0.9, p, 0, W / 2);
        k.box('concrete', 0.9, H + 1, 0.9, p, 0, -W / 2);
        if (Math.abs(p) < 11) {
          k.box('concrete', 0.9, H + 1, 0.9, W / 2, 0, p);
          k.box('concrete', 0.9, H + 1, 0.9, -W / 2, 0, p);
        }
      });
      for (let f = 2; f <= floors; f += 2) {
        const y = f * FH;
        k.box('concrete', W + 0.9, 0.8, 0.9, 0, y, W / 2);
        k.box('concrete', W + 0.9, 0.8, 0.9, 0, y, -W / 2);
        k.box('concrete', 0.9, 0.8, W, W / 2, y, 0);
        k.box('concrete', 0.9, 0.8, W, -W / 2, y, 0);
      }
      // X-bracing every six floors on each face
      for (let f = 2; f < floors; f += 6) {
        const y = f * FH, h = FH * 6, len = Math.hypot(W / 2, h), a = Math.atan2(h, W / 2);
        for (const side of [-1, 1]) {
          for (const half of [-1, 1]) {
            const cx = (half * W) / 4;
            const g = new THREE.BoxGeometry(len, 0.55, 0.55);
            k.add('concrete', g.clone(), cx, y + h / 2, (side * W) / 2 + side * 0.2, 0, 0, a * half);
            k.add('concrete', g.clone(), (side * W) / 2 + side * 0.2, y + h / 2, cx, Math.PI / 2, 0, a * half);
          }
        }
      }
      k.box('concrete', W + 1.6, 1.2, W + 1.6, 0, H + 1, 0);
    },
  },
  {
    // 7 · boutique low-rise: marble colonnade, cedar louvres, a deep timber canopy and roof garden
    name: 'boutique',
    width: 40,
    build(k, rnd) {
      const W = 34, D = 20;
      k.box('marble', W, 0.5, D + 4, 0, 0, 1.5);
      k.box('glassDark', W - 3, FH * 1.6, D - 3, 0, 0.5, 0);
      for (let x = -W / 2 + 1; x <= W / 2 - 1; x += 3.6) k.cyl('marble', 0.38, FH * 1.6, x, 0.5, D / 2 + 1.6, 24);
      k.box('sandstone', W + 0.6, 0.9, D + 4.4, 0, FH * 1.6 + 0.5, 1.5);
      const y1 = FH * 1.6 + 1.4;
      k.box('glass', W - 1.4, FH * 3, D - 1.4, 0, y1, 0);
      for (let x = -W / 2 + 0.5; x <= W / 2 - 0.5; x += 0.65) k.box('cedar', 0.14, FH * 3, 0.4, x, y1, D / 2 + 0.3);
      for (let z = -D / 2 + 0.5; z <= D / 2 - 0.5; z += 0.65) {
        k.box('cedar', 0.4, FH * 3, 0.14, W / 2 + 0.3, y1, z);
        k.box('cedar', 0.4, FH * 3, 0.14, -W / 2 - 0.3, y1, z);
      }
      const roof = y1 + FH * 3;
      k.box('cedar', W + 4, 0.6, D + 4, 0, roof, 0);
      k.box('stucco', W + 4.2, 0.25, D + 4.2, 0, roof + 0.6, 0);
      k.box('planter', W - 6, 0.8, D - 6, 0, roof + 0.85, 0);
      for (let i = 0; i < 6; i++) tree(k, -W / 2 + 5 + i * ((W - 10) / 5), (rnd() - 0.5) * 6, 4 + rnd() * 1.5, roof + 1.65, rnd);
    },
  },
  {
    // 8 · round tower ringed with balconies, a slatted cedar crown
    name: 'round',
    width: 30,
    build(k) {
      const floors = 22, R = 9;
      k.cyl('sandstone', R + 3, FH * 2, 0, 0, 0, 48);
      k.cyl('glass', R, floors * FH, 0, FH * 2, 0, 48);
      for (let f = 2; f <= floors; f++) {
        k.cyl('stucco', R + 1.7, 0.32, 0, f * FH - 0.32, 0, 48);
        if (f < floors) {
          const g = new THREE.CylinderGeometry(R + 1.55, R + 1.55, 1.05, 48, 1, true);
          g.translate(0, 0.525, 0);
          k.add('railing', g, 0, f * FH, 0);
          const t = new THREE.TorusGeometry(R + 1.55, 0.04, 4, 48);
          t.rotateX(Math.PI / 2);
          k.add('metal', t, 0, f * FH + 1.05, 0);
        }
      }
      const top = (floors + 2) * FH;
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        k.box('cedar', 0.16, 7, 0.5, Math.cos(a) * (R - 0.5), top, Math.sin(a) * (R - 0.5), -a);
      }
      k.cyl('bronze', R + 0.2, 0.5, 0, top + 7, 0, 48);
    },
  },
  {
    // 9 · Bombay art deco: rounded corner towers with eyebrow chajjas, a stepped central fin
    name: 'deco',
    width: 32,
    build(k) {
      const W = 26, D = 15, floors = 11;
      k.tint = { paint: '#efe3cc', paint2: '#d9b8a0' };
      k.box('sandstone', W, FH * 1.4, D, 0, 0, 0);
      const top = gridBlock(k, { w: W - 6, d: D, y0: FH * 1.4, floors, bay: 2.8, pier: 0.8, spand: 1.1, depth: 0.45, wall: 'paint', glass: 'glassDark' });
      for (const sx of [-1, 1]) {
        const x = sx * (W / 2 - 3);
        k.cyl('paint', 3, floors * FH, x, FH * 1.4, 0.5, 32);
        k.cyl('glassDark', 3.04, floors * FH * 0.98, x, FH * 1.4 + 1.2, 0.5, 32, 3.04, true);
        for (let f = 0; f <= floors; f++) k.cyl('paint2', 3.55, 0.18, x, FH * 1.4 + f * FH - 0.1, 0.5, 32);
        for (let f = 0; f < floors; f++) k.cyl('paint', 3.1, 1.1, x, FH * 1.4 + f * FH, 0.5, 32);
      }
      for (let f = 1; f <= floors; f++) k.box('paint2', W - 6, 0.16, 0.9, 0, FH * 1.4 + f * FH - 0.6, D / 2 + 0.45);
      // stepped central fin and crown
      k.box('paint2', 2.4, floors * FH + 6, 1.6, 0, FH * 1.4, D / 2 + 0.8);
      k.box('paint', 9, 2.2, D - 2, 0, top + 0.6, 0);
      k.box('paint', 5.5, 2.2, D - 5, 0, top + 2.8, 0);
      k.box('paint2', 3, 2.2, D - 8, 0, top + 5, 0);
      k.cyl('metal', 0.12, 6, 0, top + 7.2, 0, 6);
    },
  },
  {
    // 10 · sky-garden tower: two clad blocks with an open planted floor between them
    name: 'skygarden',
    width: 30,
    build(k, rnd) {
      const W = 21, D = 17;
      k.box('marble', W + 2, FH * 2, D + 2, 0, 0, 0);
      k.box('glassDark', W - 2, FH * 2 - 0.5, 0.3, 0, 0, (D + 2) / 2 + 0.02);
      const t1 = gridBlock(k, { w: W, d: D, y0: FH * 2, floors: 11, bay: 2.6, pier: 0.45, spand: 0.9, depth: 0.4, wall: 'cladding' });
      const gy = t1 + 1.15;
      k.box('concrete', W, 0.4, D, 0, gy, 0);
      for (const [x, z] of [[-W / 2 + 1, -D / 2 + 1], [W / 2 - 1, -D / 2 + 1], [-W / 2 + 1, D / 2 - 1], [W / 2 - 1, D / 2 - 1]] as [number, number][]) k.cyl('concrete', 0.55, FH * 2.2, x, gy + 0.4, z, 16);
      k.box('concrete', 7, FH * 2.2, 5, 0, gy + 0.4, -2);
      for (let i = 0; i < 5; i++) tree(k, -W / 2 + 3 + i * 3.7, D / 2 - 2.6 - rnd() * 2, 4.4 + rnd() * 1.4, gy + 0.4, rnd);
      railing(k, [[-W / 2 + 0.2, D / 2 - 0.2], [W / 2 - 0.2, D / 2 - 0.2]], gy + 0.4);
      const t2 = gridBlock(k, { w: W, d: D, y0: gy + 0.4 + FH * 2.2, floors: 9, bay: 2.6, pier: 0.45, spand: 0.9, depth: 0.4, wall: 'cladding' });
      k.box('bronze', W * 0.6, 5, D * 0.6, 0, t2 + 1.15, 0);
      k.box('bronze', W * 0.62, 0.4, D * 0.62, 0, t2 + 6.15, 0);
    },
  },
];
