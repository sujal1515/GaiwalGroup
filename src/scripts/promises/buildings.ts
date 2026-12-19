/**
 * Six buildings, one per company, described as architectural line work. Particles are later laid
 * along these lines at an even spacing, so every edge, floor and mullion reads as a clean line of
 * points. Units: metres / 4 or so; y is up, the ground is y = 0.
 *
 * Each segment carries a weight: 1.6 for structural edges (corners, roof lines), 1 for detail,
 * 0.5 for ground marks. Heavier lines draw slightly larger, brighter points.
 */
export type Seg = [number, number, number, number, number, number, number]; // ax ay az bx by bz weight
/** a solid mass as a stack of rings (same point count each); hides the lines behind it */
export type Solid = { rings: number[][][]; caps: boolean; open?: boolean };
export type Building = { segs: Seg[]; solids: Solid[] };

class Draw {
  s: Seg[] = [];
  solids: Solid[] = [];
  /** an invisible mass between rings, so the far side of the building is hidden */
  mass(rings: number[][][], caps = true, open = false) {
    this.solids.push({ rings, caps, open });
  }
  massBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    const sq = (y: number) => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
    this.mass([sq(y0), sq(y1)]);
  }
  massCyl(cx: number, cz: number, r: number, y0: number, y1: number, n = 16) {
    const ring = (y: number) => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * r, y, cz + Math.sin((i / n) * Math.PI * 2) * r]);
    this.mass([ring(y0), ring(y1)]);
  }
  get out(): Building {
    return { segs: this.s, solids: this.solids };
  }
  line(a: number[], b: number[], w = 1) {
    this.s.push([a[0], a[1], a[2], b[0], b[1], b[2], w]);
  }
  poly(pts: number[][], w = 1, closed = true) {
    for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) this.line(pts[i], pts[(i + 1) % pts.length], w);
  }
  /** a horizontal rectangle at height y */
  rect(x0: number, z0: number, x1: number, z1: number, y: number, w = 1) {
    this.poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], w);
  }
  /** the 12 edges of a box */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, w = 1.6) {
    this.rect(x0, z0, x1, z1, y0, w);
    this.rect(x0, z0, x1, z1, y1, w);
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) this.line([x, y0, z], [x, y1, z], w);
  }
  /** a horizontal circle or ellipse */
  ring(cx: number, cz: number, rx: number, rz: number, y: number, n = 48, w = 1, a0 = 0) {
    const p: number[][] = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      p.push([cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz]);
    }
    this.poly(p, w);
  }
  /** floor lines and mullions on the four faces of a box, between y0 and y1 */
  facade(x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, floors: number, bx: number, bz: number, w = 1) {
    const fh = (y1 - y0) / floors;
    for (let f = 1; f < floors; f++) this.rect(x0, z0, x1, z1, y0 + f * fh, w);
    for (let i = 1; i < bx; i++) {
      const x = x0 + ((x1 - x0) * i) / bx;
      this.line([x, y0, z0], [x, y1, z0], w * 0.8);
      this.line([x, y0, z1], [x, y1, z1], w * 0.8);
    }
    for (let i = 1; i < bz; i++) {
      const z = z0 + ((z1 - z0) * i) / bz;
      this.line([x0, y0, z], [x0, y1, z], w * 0.8);
      this.line([x1, y0, z], [x1, y1, z], w * 0.8);
    }
  }
  /** a square plot outline with corner ticks, drawn on the ground */
  plot(r: number) {
    this.rect(-r, -r, r, r, 0, 0.5);
    const t = 0.35;
    for (const [x, z, dx, dz] of [[-r, -r, 1, 1], [r, -r, -1, 1], [r, r, -1, -1], [-r, r, 1, -1]]) {
      this.line([x - dx * t, 0, z], [x, 0, z], 0.5);
      this.line([x, 0, z - dz * t], [x, 0, z], 0.5);
    }
  }
}

/* ---------- shared: an extruded plan (any closed outline) with floors and mullions ---------- */
type P2 = [number, number];
const rot2 = (p: P2, a: number, cx = 0, cz = 0): P2 => [cx + p[0] * Math.cos(a) - p[1] * Math.sin(a), cz + p[0] * Math.sin(a) + p[1] * Math.cos(a)];
const rectPlan = (w: number, dz: number, a = 0, cx = 0, cz = 0): P2[] =>
  ([[-w / 2, -dz / 2], [w / 2, -dz / 2], [w / 2, dz / 2], [-w / 2, dz / 2]] as P2[]).map((p) => rot2(p, a, cx, cz));

function prism(d: Draw, plan: P2[], y0: number, y1: number, floors: number, perEdge: number, o: { floorW?: number; mullW?: number; mass?: boolean } = {}) {
  const at = (p: P2, y: number) => [p[0], y, p[1]];
  d.poly(plan.map((p) => at(p, y0)), 1.6);
  d.poly(plan.map((p) => at(p, y1)), 1.6);
  for (const p of plan) d.line(at(p, y0), at(p, y1), 1.6);
  const fh = (y1 - y0) / floors;
  for (let f = 1; f < floors; f++) d.poly(plan.map((p) => at(p, y0 + f * fh)), o.floorW ?? 0.85);
  plan.forEach((p, i) => {
    const q = plan[(i + 1) % plan.length];
    for (let k = 1; k < perEdge; k++) {
      const t = k / perEdge;
      const m: P2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      d.line(at(m, y0), at(m, y1), o.mullW ?? 0.6);
    }
  });
  if (o.mass !== false) d.mass([plan.map((p) => at(p, y0)), plan.map((p) => at(p, y1))]);
}

/* 01 · GAJ Infra: redevelopment, so homes stacked like a new life on an old plot. Five volumes of
   flats, each turned a little against the last, with deep balconies on the cantilevers and a roof garden. */
function stacked(): Building {
  const d = new Draw();
  d.plot(4.6);
  const vols = [
    { cx: 0, cz: 0, w: 3.8, dz: 2.5, a: 0 },
    { cx: 0.55, cz: 0.15, w: 3.9, dz: 2.4, a: 0.26 },
    { cx: -0.45, cz: -0.1, w: 4.0, dz: 2.4, a: -0.16 },
    { cx: 0.45, cz: 0.2, w: 3.7, dz: 2.3, a: 0.4 },
    { cx: -0.15, cz: 0, w: 3.4, dz: 2.2, a: 0.08 },
  ];
  const VH = 2.1, F = 4;
  vols.forEach((v, i) => {
    const y0 = i * VH, y1 = y0 + VH;
    const plan = rectPlan(v.w, v.dz, v.a, v.cx, v.cz);
    prism(d, plan, y0, y1, F, i === 0 ? 8 : 6, { floorW: 0.8, mullW: 0.55 });
    // deep balconies with railings on both long faces, one per floor
    for (const s of [1, -1]) {
      for (let f = 0; f < F; f++) {
        if (i === 0 && f === 0) continue; // the lobby has no balcony
        const y = y0 + f * (VH / F) + 0.02;
        const bw = v.w * 0.42, depth = 0.5;
        const a = rot2([-bw, (s * v.dz) / 2], v.a, v.cx, v.cz), b = rot2([bw, (s * v.dz) / 2], v.a, v.cx, v.cz);
        const ao = rot2([-bw, (s * v.dz) / 2 + s * depth], v.a, v.cx, v.cz), bo = rot2([bw, (s * v.dz) / 2 + s * depth], v.a, v.cx, v.cz);
        d.poly([[a[0], y, a[1]], [ao[0], y, ao[1]], [bo[0], y, bo[1]], [b[0], y, b[1]]], 1, false);
        d.line([ao[0], y + 0.2, ao[1]], [bo[0], y + 0.2, bo[1]], 0.8);
        d.line([ao[0], y, ao[1]], [ao[0], y + 0.2, ao[1]], 0.6);
        d.line([bo[0], y, bo[1]], [bo[0], y + 0.2, bo[1]], 0.6);
      }
    }
  });
  // roof garden: a pergola and three trees
  const top = vols.length * VH, v = vols[vols.length - 1];
  const pg = rectPlan(1.6, 1.2, v.a, v.cx - 0.6, v.cz);
  for (const p of pg) d.line([p[0], top, p[1]], [p[0], top + 0.7, p[1]], 1);
  d.poly(pg.map((p) => [p[0], top + 0.7, p[1]]), 1.1);
  for (let k = 1; k < 7; k++) {
    const a = rot2([-0.8 + (1.6 * k) / 7, -0.6], v.a, v.cx - 0.6, v.cz), b = rot2([-0.8 + (1.6 * k) / 7, 0.6], v.a, v.cx - 0.6, v.cz);
    d.line([a[0], top + 0.7, a[1]], [b[0], top + 0.7, b[1]], 0.6);
  }
  for (const [x, z, s] of [[0.9, 0.3, 1], [1.2, -0.5, 0.8], [0.3, -0.6, 0.7]]) {
    const c = rot2([x, z], v.a, v.cx, v.cz);
    d.line([c[0], top, c[1]], [c[0], top + 0.5 * s, c[1]], 0.9);
    d.ring(c[0], c[1], 0.36 * s, 0.36 * s, top + 0.62 * s, 18, 0.8);
    d.ring(c[0], c[1], 0.26 * s, 0.26 * s, top + 0.85 * s, 14, 0.8);
  }
  return d.out;
}

/* 02 · Somtil: approvals, the way through. Twin towers joined by a sky bridge: a gateway. */
function gateway(): Building {
  const d = new Draw();
  d.plot(4.8);
  const H = 10.6, s = 1.55, gap = 1.9;
  // podium that ties the two towers together at the street
  prism(d, rectPlan(2 * (gap + s) + 0.6, 2.6), 0, 1.2, 2, 16, { floorW: 0.9, mullW: 0.55 });
  for (const sx of [-1, 1]) {
    const cx = sx * (gap + s / 2);
    // a chamfered square plan reads finer than a plain box
    const c = 0.32, h = s / 2;
    const plan: P2[] = [[-h + c, -h], [h - c, -h], [h, -h + c], [h, h - c], [h - c, h], [-h + c, h], [-h, h - c], [-h, -h + c]].map(([x, z]) => [x + cx, z] as P2);
    prism(d, plan, 1.2, H, 30, 2, { floorW: 0.8, mullW: 0.6 });
    // a crown of fins above the roof
    for (const p of plan) d.line([p[0], H, p[1]], [p[0], H + 0.6, p[1]], 0.9);
    d.poly(plan.map((p) => [p[0], H + 0.6, p[1]]), 1.2);
  }
  // the sky bridge: a two-storey truss between the towers
  const bx = gap, b0 = 7.6, b1 = 8.8, bz = 0.55;
  d.box(-bx, b0, -bz, bx, b1, bz);
  d.massBox(-bx, b0, -bz, bx, b1, bz);
  const P = 8;
  for (const z of [-bz, bz]) {
    for (let k = 0; k <= P; k++) {
      const x = -bx + (2 * bx * k) / P;
      d.line([x, b0, z], [x, b1, z], 0.8);
      if (k < P) d.line([x, k % 2 ? b1 : b0, z], [x + (2 * bx) / P, k % 2 ? b0 : b1, z], 1.1);
    }
  }
  d.line([-bx, (b0 + b1) / 2, -bz], [bx, (b0 + b1) / 2, -bz], 0.6);
  d.line([-bx, (b0 + b1) / 2, bz], [bx, (b0 + b1) / 2, bz], 0.6);
  // a gate frame on the street, in line with the bridge above
  for (const x of [-gap + 0.25, gap - 0.25]) d.line([x, 1.2, 1.3], [x, 3.4, 1.3], 1.2);
  d.line([-gap + 0.25, 3.4, 1.3], [gap - 0.25, 3.4, 1.3], 1.2);
  return d.out;
}

/* 03 · Sucheta Commercial: structural audits and site supervision, so the structure is the facade.
   A round tower in a triangulated steel diagrid that swells and then tapers to a point. */
function diagrid(): Building {
  const d = new Draw();
  d.plot(4.4);
  const H = 11.4;
  const r = (y: number) => {
    const t = y / H;
    return 1.75 + 0.6 * Math.sin(Math.PI * t) - 1.35 * Math.pow(t, 4);
  };
  const P = (y: number, a: number) => [Math.cos(a) * r(y), y, Math.sin(a) * r(y)];
  // floors
  const F = 32;
  for (let f = 1; f < F; f++) d.ring(0, 0, r((f * H) / F), r((f * H) / F), (f * H) / F, 48, 0.65);
  d.ring(0, 0, r(0), r(0), 0, 64, 1.6);
  // the diagrid: K nodes round, M diamonds up; each member follows the curved skin
  const K = 14, M = 9;
  for (let j = 0; j < M; j++) {
    const ya = (j * H) / M, yb = ((j + 1) * H) / M;
    for (let k = 0; k < K; k++) {
      const a0 = ((k + (j % 2) * 0.5) / K) * Math.PI * 2;
      for (const dir of [-0.5, 0.5]) {
        const a1 = a0 + (dir / K) * Math.PI * 2;
        const pts: number[][] = [];
        for (let s = 0; s <= 6; s++) pts.push(P(ya + ((yb - ya) * s) / 6, a0 + ((a1 - a0) * s) / 6));
        d.poly(pts, 1.25, false);
      }
    }
    // the node rings where the diamonds meet are stiffer
    d.ring(0, 0, r(yb), r(yb), yb, 56, 1.1);
  }
  const rings: number[][][] = [];
  for (let f = 0; f <= 24; f++) {
    const y = (f * H) / 24;
    rings.push(Array.from({ length: 24 }, (_, i) => P(y, (i / 24) * Math.PI * 2)));
  }
  d.mass(rings);
  // spire, and a glass plaza canopy at the foot
  d.line([0, H, 0], [0, H + 1.4, 0], 1.3);
  d.ring(0, 0, 3.1, 3.1, 0.9, 64, 1);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    d.line([Math.cos(a) * 3.1, 0, Math.sin(a) * 3.1], [Math.cos(a) * 3.1, 0.9, Math.sin(a) * 3.1], 0.6);
    d.line([Math.cos(a) * 3.1, 0.9, Math.sin(a) * 3.1], [Math.cos(a) * r(0.9), 0.9, Math.sin(a) * r(0.9)], 0.6);
  }
  return d.out;
}

/* 05 · Nripesh Ventures: real estate and leasing, so a landmark office tower. A crescent plan that
   rises like a sail, its roof sweeping up to a spire, with fins on the curved glass. */
function sail(): Building {
  const d = new Draw();
  d.plot(4.6);
  const R = 2.9, SX = -1.6, U = 36;
  const wid = (u: number) => 1.45 * Math.pow(Math.sin(Math.PI * u), 0.75) + 0.06;
  const ang = (u: number) => -1.25 + 2.5 * u;
  const outer = (u: number): P2 => [Math.cos(ang(u)) * R + SX, Math.sin(ang(u)) * R];
  const inner = (u: number): P2 => [Math.cos(ang(u)) * (R - wid(u)) + SX, Math.sin(ang(u)) * (R - wid(u))];
  const top = (u: number) => 6.8 + 5.2 * Math.pow(u, 1.25);
  const us = Array.from({ length: U + 1 }, (_, i) => i / U);
  const at = (p: P2, y: number) => [p[0], y, p[1]];
  // floors, each cut by the sweeping roof
  const F = 34, fh = 12 / F;
  for (let f = 1; f <= F; f++) {
    const y = f * fh;
    for (const edge of [outer, inner])
      for (let i = 0; i < U; i++) {
        if (y < top(us[i]) - 0.02 && y < top(us[i + 1]) - 0.02) d.line(at(edge(us[i]), y), at(edge(us[i + 1]), y), 0.8);
      }
  }
  // ground and roof edges, the two tips
  d.poly([...us.map((u) => at(outer(u), 0)), ...[...us].reverse().map((u) => at(inner(u), 0))], 1.6);
  d.poly(us.map((u) => at(outer(u), top(u))), 1.6, false);
  d.poly(us.map((u) => at(inner(u), top(u))), 1.6, false);
  for (const u of [0, 1]) {
    d.line(at(outer(u), 0), at(outer(u), top(u)), 1.6);
    d.line(at(inner(u), 0), at(inner(u), top(u)), 1.6);
    d.line(at(outer(u), top(u)), at(inner(u), top(u)), 1.4);
  }
  // vertical fins on the curved glass: every fourth one stronger
  for (let i = 1; i < U; i++) {
    const u = us[i], o = outer(u);
    d.line(at(o, 0), at(o, top(u)), i % 4 === 0 ? 1.3 : 0.55);
    if (i % 3 === 0) {
      const n = inner(u);
      d.line(at(n, 0), at(n, top(u)), 0.55);
    }
    // a roof edge rib across the plan
    if (i % 4 === 0) d.line(at(outer(u), top(u)), at(inner(u), top(u)), 0.7);
  }
  // spire at the high tip
  const tip = outer(1), tin = inner(1);
  const sx = (tip[0] + tin[0]) / 2, sz = (tip[1] + tin[1]) / 2;
  d.line([sx, top(1), sz], [sx, top(1) + 1.8, sz], 1.3);
  // masses: side walls as a loft of floor outlines, and the roof as an open strip
  const outline = (y: number) => [...us.map((u) => at(outer(u), Math.min(y, top(u)))), ...[...us].reverse().map((u) => at(inner(u), Math.min(y, top(u))))];
  d.mass(Array.from({ length: 26 }, (_, f) => outline((f * 12.2) / 25)), false);
  d.mass([us.map((u) => at(outer(u), top(u))), us.map((u) => at(inner(u), top(u)))], false, true);
  // a low entrance pavilion in the curve's hollow
  d.box(-0.6, 0, -1.2, 0.9, 0.9, 1.2, 1.2);
  d.massBox(-0.6, 0, -1.2, 0.9, 0.9, 1.2);
  for (let k = 1; k < 6; k++) d.line([0.9, 0, -1.2 + (2.4 * k) / 6], [0.9, 0.9, -1.2 + (2.4 * k) / 6], 0.6);
  return d.out;
}

/* 04 · Vaishnavi Enterprises: civil engineering, so a tower that twists as it rises. */
function twist(): Building {
  const d = new Draw();
  d.plot(4.2);
  const F = 34, H = 11.2, fh = H / F, a = 1.55, n = 4;
  // a rounded square, rotated a little more on every floor
  const shape = (y: number, rot: number) => {
    const p: number[][] = [];
    const N = 40;
    for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2;
      const c = Math.cos(t), s = Math.sin(t);
      const r = a / Math.pow(Math.pow(Math.abs(c), n) + Math.pow(Math.abs(s), n), 1 / n);
      p.push([Math.cos(t + rot) * r, y, Math.sin(t + rot) * r]);
    }
    return p;
  };
  const rot = (f: number) => (f / F) * (Math.PI / 2) * 0.95;
  for (let f = 0; f <= F; f++) d.poly(shape(f * fh, rot(f)), f === 0 || f === F ? 1.6 : 0.9);
  d.mass(Array.from({ length: F + 1 }, (_, f) => shape(f * fh, rot(f))));
  d.mass([shape(H, rot(F)), shape(H + 0.9, rot(F))]);
  // ribs: follow 16 points of the outline up through every floor
  for (let k = 0; k < 40; k += 2.5) {
    const i = Math.round(k);
    const heavy = i % 10 === 5;
    const p: number[][] = [];
    for (let f = 0; f <= F; f++) p.push(shape(f * fh, rot(f))[i]);
    d.poly(p, heavy ? 1.6 : 0.7, false);
  }
  // a glazed lobby ring and a crown
  d.ring(0, 0, 2.6, 2.6, 0.02, 64, 0.8);
  d.ring(0, 0, 2.6, 2.6, 0.9, 64, 1.2);
  for (let k = 0; k < 24; k++) {
    const t = (k / 24) * Math.PI * 2;
    d.line([Math.cos(t) * 2.6, 0, Math.sin(t) * 2.6], [Math.cos(t) * 2.6, 0.9, Math.sin(t) * 2.6], 0.7);
  }
  const top = shape(H + 0.9, rot(F));
  d.poly(top, 1.4);
  for (let i = 0; i < 40; i += 5) d.line(shape(H, rot(F))[i], top[i], 1);
  d.line([0, H + 0.9, 0], [0, H + 2.4, 0], 1.2); // mast
  return d.out;
}

/* 06 · Gaiwal Associates: Vastu. A square courtyard house on a nine-by-nine mandala. */
function vastu(): Building {
  const d = new Draw();
  // the Vastu Purusha mandala on the ground
  const g = 4.2;
  for (let i = 0; i <= 9; i++) {
    const t = -g + (2 * g * i) / 9;
    d.line([t, 0, -g], [t, 0, g], i === 0 || i === 9 ? 0.8 : 0.45);
    d.line([-g, 0, t], [g, 0, t], i === 0 || i === 9 ? 0.8 : 0.45);
  }
  const o = 3.1, c = 1.25, h1 = 1.3, h2 = 2.6;
  // two storeys around an open courtyard
  d.rect(-o, -o, o, o, 0, 1.6);
  d.rect(-o, -o, o, o, h1, 1.2);
  d.rect(-o, -o, o, o, h2, 1.6);
  d.rect(-c, -c, c, c, 0, 1.2);
  d.rect(-c, -c, c, c, h1, 1);
  d.rect(-c, -c, c, c, h2, 1.2);
  for (const [x, z] of [[-o, -o], [o, -o], [o, o], [-o, o]]) d.line([x, 0, z], [x, h2, z], 1.6);
  // verandah columns around the courtyard
  for (let i = 0; i <= 4; i++) {
    const t = -c + (2 * c * i) / 4;
    for (const [x, z] of [[t, -c], [t, c], [-c, t], [c, t]]) d.line([x, 0, z], [x, h2, z], 0.9);
  }
  // windows on the outer walls: three per storey per face
  for (const y0 of [0.35, 1.65]) {
    for (let i = 0; i < 3; i++) {
      const t = -2 + i * 2;
      for (const [ax, az, nx, nz] of [[t, -o, 1, 0], [t, o, 1, 0], [-o, t, 0, 1], [o, t, 0, 1]]) {
        const w = 0.35;
        d.poly([[ax - nx * w, y0, az - nz * w], [ax + nx * w, y0, az + nz * w], [ax + nx * w, y0 + 0.75, az + nz * w], [ax - nx * w, y0 + 0.75, az - nz * w]], 0.8);
      }
    }
  }
  d.massBox(-o, 0, -o, o, h2, -c);
  d.massBox(-o, 0, c, o, h2, o);
  d.massBox(-o, 0, -c, -c, h2, c);
  d.massBox(c, 0, -c, o, h2, c);
  // hipped roof over the ring of rooms, sloping both to the street and into the courtyard
  const ov = 0.35, rr = (o + c) / 2, rh = h2 + 1.05;
  d.rect(-o - ov, -o - ov, o + ov, o + ov, h2 - 0.1, 1.4);
  d.rect(-c + 0.15, -c + 0.15, c - 0.15, c - 0.15, h2 - 0.1, 1);
  d.rect(-rr, -rr, rr, rr, rh, 1.6);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    d.line([sx * (o + ov), h2 - 0.1, sz * (o + ov)], [sx * rr, rh, sz * rr], 1.3);
    d.line([sx * (c - 0.15), h2 - 0.1, sz * (c - 0.15)], [sx * rr, rh, sz * rr], 1);
  }
  for (let i = 1; i < 6; i++) {
    const t = -1 + (2 * i) / 6;
    for (const [ax, az, bx, bz] of [[t * (o + ov), -(o + ov), t * rr, -rr], [t * (o + ov), o + ov, t * rr, rr], [-(o + ov), t * (o + ov), -rr, t * rr], [o + ov, t * (o + ov), rr, t * rr]]) d.line([ax, h2 - 0.1, az], [bx, rh, bz], 0.5);
  }
  const sqr = (r: number, y: number) => [[-r, y, -r], [r, y, -r], [r, y, r], [-r, y, r]];
  d.mass([sqr(o + ov, h2 - 0.1), sqr(rr, rh)], false);
  d.mass([sqr(rr, rh), sqr(c - 0.15, h2 - 0.1)], false);
  d.mass([sqr(o + ov, h2 - 0.1), sqr(c - 0.15, h2 - 0.1)], false);
  // tulsi platform in the courtyard, and the entrance gateway on the east
  d.box(-0.35, 0, -0.35, 0.35, 0.45, 0.35, 1);
  d.box(-0.2, 0.45, -0.2, 0.2, 0.75, 0.2, 0.8);
  const gx = o + 0.9;
  for (const z of [-0.75, 0.75]) d.box(gx - 0.15, 0, z - 0.15, gx + 0.15, 1.9, z + 0.15, 1.2);
  const arch: number[][] = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI - (i / 12) * Math.PI;
    arch.push([gx, 1.5 + Math.sin(a) * 0.5, Math.cos(a) * 0.6]);
  }
  d.poly(arch, 1.2, false);
  d.box(gx - 0.2, 1.9, -0.95, gx + 0.2, 2.15, 0.95, 1.2);
  return d.out;
}


export const BUILDINGS = [stacked, gateway, diagrid, twist, sail, vastu];
