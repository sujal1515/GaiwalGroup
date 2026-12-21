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
export type Solid = { rings: number[][][]; caps: boolean };
export type Building = { segs: Seg[]; solids: Solid[] };

class Draw {
  s: Seg[] = [];
  solids: Solid[] = [];
  /** an invisible mass between rings, so the far side of the building is hidden */
  mass(rings: number[][][], caps = true) {
    this.solids.push({ rings, caps });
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

/* 01 · GAJ Infra: a redevelopment tower. Podium, slender residential slab, a balcony on every floor. */
function residential(): Building {
  const d = new Draw();
  d.plot(4.4);
  // podium: shops and parking
  d.box(-3, 0, -2.4, 3, 1.5, 2.4);
  d.facade(-3, -2.4, 3, 2.4, 0, 1.5, 2, 10, 8, 0.9);
  // the tower
  const x0 = -1.8, x1 = 1.8, z0 = -1.35, z1 = 1.35, y0 = 1.5, H = 10.2, F = 24;
  d.box(x0, y0, z0, x1, H, z1);
  const fh = (H - y0) / F;
  for (let f = 1; f < F; f++) {
    const y = y0 + f * fh;
    d.rect(x0, z0, x1, z1, y, 0.9);
    // balconies on the long faces, alternating wide and narrow like a real stack of flats
    const bw = f % 2 ? 1.5 : 1.1;
    for (const zf of [z1, z0]) {
      const s = zf > 0 ? 1 : -1, zo = zf + s * 0.42;
      d.poly([[-bw, y, zf], [-bw, y, zo], [bw, y, zo], [bw, y, zf]], 1, false);
      d.line([-bw, y + 0.13, zo], [bw, y + 0.13, zo], 0.8); // railing
    }
  }
  for (let i = 1; i < 6; i++) {
    const x = x0 + ((x1 - x0) * i) / 6;
    d.line([x, y0, z0], [x, H, z0], 0.7);
    d.line([x, y0, z1], [x, H, z1], 0.7);
  }
  for (let i = 1; i < 3; i++) {
    const z = z0 + ((z1 - z0) * i) / 3;
    d.line([x0, y0, z], [x0, H, z], 0.7);
    d.line([x1, y0, z], [x1, H, z], 0.7);
  }
  // rooftop: lift room and a pergola frame
  d.massBox(-3, 0, -2.4, 3, 1.5, 2.4);
  d.massBox(x0, y0, z0, x1, H, z1);
  d.massBox(-0.7, H, -0.5, 0.7, H + 0.8, 0.5);
  d.box(-0.7, H, -0.5, 0.7, H + 0.8, 0.5, 1.2);
  d.box(-1.8, H + 0.55, -1.35, 1.8, H + 0.62, 1.35, 1.2);
  for (let i = 0; i <= 8; i++) {
    const x = -1.8 + (3.6 * i) / 8;
    d.line([x, H + 0.62, -1.35], [x, H + 0.62, 1.35], 0.7);
  }
  return d.out;
}

/* 02 · Somtil: approvals, so a civic building. Steps, a colonnade, a pediment and a dome. */
function civic(): Building {
  const d = new Draw();
  d.plot(4.6);
  // stepped plinth
  for (let i = 0; i < 4; i++) d.box(-4 + i * 0.12, i * 0.16, -2.6 + i * 0.12, 4 - i * 0.12, (i + 1) * 0.16, 2.6 - i * 0.12, i === 3 ? 1.6 : 1);
  const base = 0.64;
  // the main hall behind the portico
  d.box(-3.4, base, -2.2, 3.4, 3.6, 1.0);
  d.facade(-3.4, -2.2, 3.4, 1.0, base, 3.6, 3, 12, 6, 0.8);
  // colonnade: eight columns, each a ring of fluted lines
  const cz = 1.9, top = 3.2;
  for (let c = 0; c < 8; c++) {
    const cx = -3.15 + (6.3 * c) / 7;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      d.line([cx + Math.cos(a) * 0.17, base, cz + Math.sin(a) * 0.17], [cx + Math.cos(a) * 0.15, top, cz + Math.sin(a) * 0.15], 0.8);
    }
    d.ring(cx, cz, 0.24, 0.24, base + 0.08, 12, 1);
    d.ring(cx, cz, 0.22, 0.22, top, 12, 1);
  }
  // entablature and pediment over the portico
  d.box(-3.5, top, 1.0, 3.5, 3.6, 2.3);
  const pk = 4.75;
  for (const z of [1.0, 2.3]) d.poly([[-3.5, 3.6, z], [0, pk, z], [3.5, 3.6, z]], 1.6, false);
  d.line([0, pk, 1.0], [0, pk, 2.3], 1.6);
  d.poly([[-2.8, 3.75, 2.3], [0, 4.55, 2.3], [2.8, 3.75, 2.3]], 0.8); // tympanum
  // drum and dome on the hall
  const dc = -0.6, dy = 3.6;
  for (let i = 0; i < 4; i++) d.ring(0, dc, 1.6, 1.6, dy + i * 0.3, 48, i === 0 || i === 3 ? 1.4 : 0.8);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    d.line([Math.cos(a) * 1.6, dy, dc + Math.sin(a) * 1.6], [Math.cos(a) * 1.6, dy + 0.9, dc + Math.sin(a) * 1.6], 0.7);
  }
  const R = 1.6, dome = dy + 0.9;
  for (let j = 1; j < 7; j++) {
    const ph = (j / 7) * (Math.PI / 2);
    d.ring(0, dc, R * Math.cos(ph), R * Math.cos(ph), dome + R * Math.sin(ph), 40, 0.8);
  }
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const p: number[][] = [];
    for (let j = 0; j <= 10; j++) {
      const ph = (j / 10) * (Math.PI / 2);
      p.push([Math.cos(a) * R * Math.cos(ph), dome + R * Math.sin(ph), dc + Math.sin(a) * R * Math.cos(ph)]);
    }
    d.poly(p, 1, false);
  }
  d.box(-0.18, dome + R, dc - 0.18, 0.18, dome + R + 0.55, dc + 0.18, 1.2); // lantern
  d.massBox(-4, 0, -2.6, 4, base, 2.6);
  d.massBox(-3.4, base, -2.2, 3.4, 3.6, 1.0);
  d.massBox(-3.5, top, 1.0, 3.5, 3.6, 2.3);
  d.mass([[[-3.5, 3.6, 1.0], [0, pk, 1.0], [3.5, 3.6, 1.0]], [[-3.5, 3.6, 2.3], [0, pk, 2.3], [3.5, 3.6, 2.3]]]);
  for (let c = 0; c < 8; c++) d.massCyl(-3.15 + (6.3 * c) / 7, cz, 0.15, base, top, 10);
  const domeRings: number[][][] = [];
  const ringAt = (r: number, y: number) => Array.from({ length: 24 }, (_, i) => [Math.cos((i / 24) * Math.PI * 2) * r, y, dc + Math.sin((i / 24) * Math.PI * 2) * r]);
  domeRings.push(ringAt(R, dy), ringAt(R, dome));
  for (let j = 1; j <= 10; j++) {
    const ph = (j / 10) * (Math.PI / 2);
    domeRings.push(ringAt(Math.max(0.02, R * Math.cos(ph)), dome + R * Math.sin(ph)));
  }
  d.mass(domeRings);
  return d.out;
}

/* 03 · Sucheta Commercial: site supervision and structural audits. A frame going up, and its crane. */
function frame(): Building {
  const d = new Draw();
  d.plot(4.6);
  const xs = [-3, -1.5, 0, 1.5, 3], zs = [-1.8, -0.6, 0.6, 1.8], fh = 1.05, L = 8;
  const done = (lv: number, i: number, j: number) => lv < 6 || (lv === 6 && i < 3) || (lv === 7 && i < 2 && j < 2);
  for (let lv = 0; lv < L; lv++) {
    const y0 = lv * fh, y1 = y0 + fh;
    xs.forEach((x, i) =>
      zs.forEach((z, j) => {
        if (!done(lv, i, j)) return;
        // square columns
        const c = 0.11;
        for (const [ox, oz] of [[-c, -c], [c, -c], [c, c], [-c, c]]) d.line([x + ox, y0, z + oz], [x + ox, y1, z + oz], 1.1);
        d.massBox(x - c, y0, z - c, x + c, y1, z + c);
        if (lv === 7 || (lv === 6 && i === 2)) {
          // rebar sticking out of the last pour
          for (const [ox, oz] of [[-0.06, -0.06], [0.06, 0.06]]) d.line([x + ox, y1, z + oz], [x + ox, y1 + 0.4, z + oz], 0.6);
        }
      }),
    );
    // slab and beams over every finished bay
    if (lv < 6) {
      d.rect(-3.25, -2.05, 3.25, 2.05, y1, 1.6);
      d.massBox(-3.25, y1 - 0.12, -2.05, 3.25, y1, 2.05);
      d.rect(-3.25, -2.05, 3.25, 2.05, y1 - 0.12, 0.9);
      for (const z of zs) d.line([-3, y1 - 0.12, z], [3, y1 - 0.12, z], 0.8);
      for (const x of xs) d.line([x, y1 - 0.12, -1.8], [x, y1 - 0.12, 1.8], 0.8);
    } else if (lv === 6) {
      d.rect(-3.25, -2.05, 0.15, 2.05, y1, 1.6);
      d.massBox(-3.25, y1 - 0.12, -2.05, 0.15, y1, 2.05);
      for (const z of zs) d.line([-3, y1 - 0.12, z], [0, y1 - 0.12, z], 0.8);
    }
  }
  // scaffold with cross bracing on the front face
  for (let lv = 0; lv < 5; lv++) {
    const y0 = lv * fh, y1 = y0 + fh, z = 2.45;
    d.line([-3.2, y1, z], [3.2, y1, z], 0.7);
    for (let i = 0; i < 4; i++) {
      const xa = -3.2 + i * 1.6, xb = xa + 1.6;
      d.line([xa, y0, z], [xa, y1, z], 0.7);
      d.line(i % 2 ? [xa, y0, z] : [xb, y0, z], i % 2 ? [xb, y1, z] : [xa, y1, z], 0.5);
    }
  }
  // the tower crane: a lattice mast, the jib and its counter-jib
  const mx = 3.9, mz = -2.6, m = 0.22, mh = 11;
  for (const [ox, oz] of [[-m, -m], [m, -m], [m, m], [-m, m]]) d.line([mx + ox, 0, mz + oz], [mx + ox, mh, mz + oz], 1.3);
  for (let y = 0; y < mh; y += 0.5) {
    d.rect(mx - m, mz - m, mx + m, mz + m, y, 0.6);
    d.line([mx - m, y, mz + m], [mx + m, y + 0.5, mz + m], 0.5);
    d.line([mx + m, y, mz - m], [mx + m, y + 0.5, mz + m], 0.5);
  }
  const jy = mh, jx0 = mx + 2.4, jx1 = mx - 8.6;
  d.line([jx0, jy, mz], [jx1, jy, mz], 1.4);
  d.line([jx0, jy + 0.4, mz], [jx1, jy + 0.25, mz], 1);
  for (let x = jx1; x < jx0; x += 0.55) d.line([x, jy, mz], [x + 0.27, jy + 0.35, mz], 0.5);
  d.poly([[mx, jy + 2, mz], [jx1 + 0.5, jy + 0.3, mz]], 0.6, false); // pendant ties
  d.poly([[mx, jy + 2, mz], [jx0, jy + 0.4, mz]], 0.6, false);
  d.line([mx, jy, mz], [mx, jy + 2, mz], 1.2);
  d.box(jx0 - 0.9, jy - 0.7, mz - 0.35, jx0, jy, mz + 0.35, 1); // counterweight
  d.box(mx - 0.35, jy - 0.8, mz + m, mx + 0.35, jy - 0.15, mz + 0.75, 1); // cab
  const hx = -1.4;
  d.line([hx, jy, mz], [hx, 6.6, mz], 0.6);
  d.box(hx - 0.12, 6.35, mz - 0.12, hx + 0.12, 6.6, mz + 0.12, 1); // hook block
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

/* 05 · Nripesh Ventures: buying, selling and leasing, so a commercial glass tower with a raked crown. */
function glass(): Building {
  const d = new Draw();
  d.plot(4.6);
  const rx = 2.1, rz = 1.35, cx = -0.5, F = 30, H = 10.6, slope = 0.55;
  const topAt = (x: number) => H - slope * (x - cx);
  const fh = (H + slope * rx) / F;
  // floor plates, clipped by the raked roof
  for (let f = 1; f <= F + 2; f++) {
    const y = f * fh;
    const N = 56;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
      const p0 = [cx + Math.cos(a0) * rx, y, Math.sin(a0) * rz], p1 = [cx + Math.cos(a1) * rx, y, Math.sin(a1) * rz];
      if (y < topAt(p0[0]) - 0.02 && y < topAt(p1[0]) - 0.02) d.line(p0, p1, 0.85);
    }
  }
  d.ring(cx, 0, rx, rz, 0, 56, 1.6);
  // mullions, every fourth one heavier
  const M = 32;
  const crown: number[][] = [];
  for (let k = 0; k < M; k++) {
    const a = (k / M) * Math.PI * 2;
    const x = cx + Math.cos(a) * rx, z = Math.sin(a) * rz;
    d.line([x, 0, z], [x, topAt(x), z], k % 4 === 0 ? 1.4 : 0.6);
    crown.push([x, topAt(x), z]);
  }
  d.poly(crown, 1.6);
  const mr: number[][][] = [];
  for (let f = 0; f <= F + 3; f++) {
    const y = f * fh;
    mr.push(Array.from({ length: M }, (_, k) => {
      const a = (k / M) * Math.PI * 2, x = cx + Math.cos(a) * rx;
      return [x, Math.min(y, topAt(x)), Math.sin(a) * rz];
    }));
  }
  d.mass(mr);
  // a low retail pavilion wrapping the foot of the tower, under a thin canopy
  const pr = 3.6;
  for (const [y, w] of [[0, 1.4], [1.1, 1], [1.35, 1.6]] as const) {
    const p: number[][] = [];
    for (let i = 0; i <= 24; i++) {
      const a = -0.25 * Math.PI + (i / 24) * 1.35 * Math.PI;
      p.push([cx + Math.cos(a) * pr, y, Math.sin(a) * pr * 0.78]);
    }
    d.poly(p, w, false);
  }
  for (let i = 0; i <= 24; i += 2) {
    const a = -0.25 * Math.PI + (i / 24) * 1.35 * Math.PI;
    const x = cx + Math.cos(a) * pr, z = Math.sin(a) * pr * 0.78;
    d.line([x, 0, z], [x, 1.1, z], 0.7);
  }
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

export const BUILDINGS = [residential, civic, frame, twist, glass, vastu];
