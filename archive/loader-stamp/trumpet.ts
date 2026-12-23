// The loader's elephant: it raises its trunk the way a real one does (keyed from the client's reference
// film, Dec 2026). The trunk hangs; the head tips up and the trunk swings forward and up, the tip trailing;
// it curls back over the head, holds, then straightens to its full length and sways.
// The official G has no room for that, so the loader's G is drawn opened up: a slimmer top stroke, a short
// bar and a deeper bowl. As the page opens, G and elephant ease back into the official artwork, and the live
// mark (scripts/elephant.ts) carries on from there.
// The head is the official outline. The trunk is drawn along a centre line, so it can take any pose.
import { logoPaths as L } from '../data/logo.ts';
import { makeElephant, gesture, NECK } from './elephant.ts';

type P2 = [number, number];
const D = Math.PI / 180;
const ss = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/* ---- the G: the same strokes drawn twice, official and opened up ---- */
const ARC = [
  [127.58, 277.88, 148.18, 180.58, 254.63, 168.25, 336.19, 194.37, 331.53, 214.89, 291.07, 219.66, 286.41, 240.18, 266.14, 234.78, 232.57, 231.98, 208.15, 251.69, 195.79, 250.52, 182.34, 253.39, 166.33, 265.6, 153.21, 261.7, 140.36, 268.47, 127.58, 277.88],
  [118, 262, 138, 152, 256, 132, 350, 167, 346, 184, 314, 186, 308, 204, 279, 191, 235, 188, 200, 206, 185, 207, 167, 216, 153, 233, 140, 233, 129, 246, 118, 262],
];
// from the jaw, round the outside, up the right edge, along the bar and back through the bowl to the chin
const BOWL = [
  [154.64, 373.91, 148.28, 376.62, 140.24, 377.03, 129.12, 372.2, 133.6, 378, 138, 384, 142.54, 389.66, 200.91, 465.6, 304.1, 460.58, 374.64, 405.6, 374.64, 365, 374.64, 325, 374.64, 285.02, 339, 285.02, 303, 285.02, 267.58, 285.02, 270.32, 300.35, 273.05, 315.69, 275.79, 331.02, 285.2, 343.23, 306.3, 335.29, 324.12, 335.29, 316.89, 348.75, 303.52, 360.79, 290.19, 368.23, 245.72, 393.06, 260.23, 354.3, 239.72, 363.32, 229.31, 367.9, 214.39, 377.21, 202.8, 364.83, 198.77, 360.53, 195.28, 357.63, 192.18, 355.82],
  [154.64, 373.91, 148.28, 376.62, 140.24, 377.03, 129.12, 372.2, 133.6, 378, 138, 384, 142.54, 389.66, 198, 482, 312, 478, 388, 414, 388, 377, 388, 338, 388, 300, 366, 300, 345, 300, 323, 300, 324.5, 312, 326, 324, 328, 336, 332, 341, 338, 340, 346, 340, 342, 363, 330, 384, 310, 398, 287, 414, 261, 418, 240, 412, 222, 406, 211, 394, 204, 376, 200, 366, 196, 360, 192.18, 355.82],
];
const cubic = (n: number[]) => {
  let d = `M${n[0].toFixed(2)} ${n[1].toFixed(2)}`;
  for (let i = 2; i < n.length; i += 6) d += 'C' + n.slice(i, i + 6).map((v) => v.toFixed(2)).join(' ');
  return d + 'Z';
};
/** open: 1 with room inside, 0 the official G */
export const letter = (open: number) => {
  const at = ([a, b]: number[][]) => cubic(a.map((v, i) => mix(v, b[i], open)));
  // opened up it is a little larger, so it is drawn smaller about its middle and keeps its size on the page
  const k = 1 - 0.1 * open;
  return { arc: at(ARC), bowl: at(BOWL), fit: `translate(${(248 - (248 + 5 * open) * k).toFixed(3)} ${(315 - (315 - 13 * open) * k).toFixed(3)}) scale(${k.toFixed(4)})` };
};

/* ---- the elephant ---- */
const nums = (s: string) => (s.match(/-?\d*\.?\d+/g) || []).map(Number);
const B = L.body, cut = (a: string, b: string) => nums(B.slice(B.indexOf(a), B.indexOf(b) + b.length));
const pts = (n: number[]) => Array.from({ length: n.length / 2 }, (_, i) => [n[i * 2], n[i * 2 + 1]] as P2);
const MOUTH = pts([...cut('192.18 355.82', '226.1 338.48'), 230, 341, 238, 338, 237, 330]); // chin, mouth, to under the trunk
const CROWN = pts(cut('234.79 318.07', '154.64 373.91')); // brow, crown, nape, to the jaw
const weigh = (p: P2) => ss((p[0] - 124) / 58); // the nape stays with the G, the face turns
const FACE = [...MOUTH.map((p, i) => ({ p, w: ss(i / 6) })), ...CROWN.map((p) => ({ p, w: weigh(p) }))];
const TUSK: P2[] = [[219, 339], [229, 346.5], [246, 347], [262, 333], [247, 340.5], [231, 340.5], [221, 335]];
const ROOT: P2 = [226, 327]; // where the trunk's centre line starts, inside the head
const N = 34;
const girth = (s: number) => 9.4 + 18.6 * (1 - s) ** 1.2 + 1.1 * ss((s - 0.86) / 0.14); // the tip flares a little

export type Pose = {
  y: number; // how far below its place the elephant still is
  head: number; dx: number; dy: number;
  line: P2[]; // the trunk's centre line
  tusk: number; // 1 the tusk as drawn here, 0 gone, as it all but is in the official mark
};
const turner = (p: Pose) => {
  return ([x, y]: P2, w = 1): P2 => {
    const a = p.head * w * D, c = Math.cos(a), n = Math.sin(a), rx = x - NECK[0], ry = y - NECK[1];
    return [NECK[0] + rx * c - ry * n + p.dx * w, NECK[1] + rx * n + ry * c + p.dy * w];
  };
};
const f = (p: P2) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;

/** the drawing: head, trunk, tusk, and how the eye sits */
export function draw(p: Pose) {
  const turn = turner(p);
  const face = FACE.map(({ p: q, w }) => f(turn(q, w)));
  let head = `M${face[0]}`;
  const m = MOUTH.length;
  for (let i = 1; i < m; i += 3) head += `C${face[i]} ${face[i + 1]} ${face[i + 2]}`;
  head += `L${face[m]}`;
  for (let i = m + 1; i < face.length; i += 3) head += `C${face[i]} ${face[i + 1]} ${face[i + 2]}`;
  head += 'L166 404L206 398Z'; // the neck reaches down into the bowl
  const left: string[] = [], right: string[] = [];
  p.line.forEach((c, i) => {
    const a = p.line[Math.max(0, i - 1)], b = p.line[Math.min(N, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, g = girth(i / N) / 2;
    const nx = (-(b[1] - a[1]) / l) * g, ny = ((b[0] - a[0]) / l) * g;
    left.push(f([c[0] + nx, c[1] + ny]));
    right.unshift(f([c[0] - nx, c[1] - ny]));
  });
  // a round end, inside the head
  const [a, b] = p.line, back = (girth(0) * 0.67) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
  const cap = (q: string) => { const [x, y] = q.split(' ').map(Number); return f([x - (b[0] - a[0]) * back, y - (b[1] - a[1]) * back]); };
  const trunk = `M${left.join('L')}L${right.join('L')}C${cap(right[right.length - 1])} ${cap(left[0])} ${left[0]}Z`;
  const k = TUSK.map((q) => f(turn([mix(TUSK[0][0], q[0], p.tusk), mix(TUSK[0][1], q[1], p.tusk)])));
  return {
    head, trunk,
    tusk: `M${k[0]}C${k[1]} ${k[2]} ${k[3]}C${k[4]} ${k[5]} ${k[6]}Z`,
    face: `translate(${p.dx.toFixed(2)} ${p.dy.toFixed(2)}) rotate(${p.head.toFixed(2)} ${NECK[0]} ${NECK[1]})`,
  };
}

/** the whole mark as plain outlines, for the seal: every point moved by fn */
export function outlines(p: Pose, open = 1) {
  const g = letter(open), d = draw(p), turn = turner(p), [tx, ty, k] = nums(g.fit);
  const fit = ([x, y]: P2): P2 => [x * k + tx, y * k + ty];
  const map = (path: string, fn: (q: P2) => P2) => path.replace(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g, (_, x, y) => f(fn([+x, +y])));
  return {
    arc: map(g.arc, fit), bowl: map(g.bowl, fit), trunk: map(d.trunk, fit), tusk: map(d.tusk, fit),
    head: map(d.head, fit) + ' ' + map(L.eye, (q) => fit(turn(q))),
  };
}

/* ---- the performance ---- */
export const CURL = 2.5; // the pose on the seal: the trunk curled back over the head
// [seconds, head (deg, - is up), the trunk's direction at its root, 1/3, 2/3 and tip, its length]
// Directions are as on screen: 90 hangs down, 0 points forward, -90 straight up, -180 back over the head.
const KEYS = [
  [0.0, 6, 60, 80, 92, 110, 54],
  [0.6, 7, 62, 82, 95, 114, 55], // up out of the bowl, trunk hanging
  [0.95, 9, 70, 92, 112, 136, 54], // it gathers
  [1.3, -5, 4, 42, 78, 108, 62], // the head tips up, the trunk swings forward, tip trailing
  [1.6, -16, -48, -28, 8, 44, 74],
  [1.95, -20, -58, -82, -92, -108, 86], // up
  [2.3, -19, -54, -84, -132, -222, 91], // the tip curls back over the head
  [2.75, -20, -56, -87, -138, -232, 91],
  [3.2, -22, -68, -90, -90, -78, 95], // and straightens to its full length
  [3.65, -21, -62, -84, -76, -56, 95], // swaying from here on
];
export const READY = 3.2; // the raise is done; the page may open
const SWAY = 1.7;
function channels(t: number): number[] {
  const n = KEYS.length - 1;
  const key = (k: number) => KEYS[Math.min(n, Math.max(0, k))];
  if (t >= KEYS[n][0]) return KEYS[n].slice(1);
  let k = n - 1;
  while (k > 0 && KEYS[k][0] > t) k--;
  const [a, b, c, d] = [key(k - 1), key(k), key(k + 1), key(k + 2)];
  const h = c[0] - b[0], u = Math.max(0, (t - b[0]) / h), u2 = u * u, u3 = u2 * u;
  return b.slice(1).map((_, i) => {
    const j = i + 1, m1 = k > 0 ? ((c[j] - a[j]) / (c[0] - a[0])) * h : 0, m2 = k + 2 <= n ? ((d[j] - b[j]) / (d[0] - b[0])) * h : 0;
    return (2 * u3 - 3 * u2 + 1) * b[j] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * c[j] + (u3 - u2) * m2;
  });
}

/** t: seconds since the elephant was called */
export function trumpet(t: number): Pose {
  const c = channels(t), T = Math.PI * 2;
  const w = ss((t - 3.0) / 0.9), sw = (late: number) => Math.sin((T * (t - 3.6 - late)) / SWAY);
  const breath = Math.sin(T * (t / 2.6));
  const head = c[0] + breath * 0.5 - w * 1.6 * sw(-0.1);
  const p: Pose = {
    y: t > 2.4 ? 0 : 120 * Math.exp(-4.1 * t) * Math.cos(4.4 * t), // springs up, a little over, and settles
    head, dx: -head * 0.12, dy: head * 0.1 + breath * 0.4,
    line: [], tusk: 1,
  };
  // the direction along the trunk: a smooth curve through the four, with a ripple running to the tip
  const dir = (s: number) => {
    const x = s * 3, i = Math.min(2, Math.floor(x)), u = x - i, v = (k: number) => c[1 + Math.min(3, Math.max(0, k))];
    const m1 = i ? (v(i + 1) - v(i - 1)) / 2 : v(1) - v(0), m2 = i < 2 ? (v(i + 2) - v(i)) / 2 : v(3) - v(2), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v(i) + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * v(i + 1) + (u3 - u2) * m2
      + 5 * s * s * Math.sin(T * (t / 1.3) - s * 3.4) - w * s * (9 * sw(0.1 + s * 0.3) + 16 * s * s * sw(0.45));
  };
  let at = turner(p)(ROOT);
  p.line.push(at);
  for (let i = 1; i <= N; i++) {
    const a = dir((i - 0.5) / N) * D, l = c[5] / N;
    p.line.push((at = [at[0] + Math.cos(a) * l, at[1] + Math.sin(a) * l]));
  }
  return p;
}

/** the way back to the official mark: k 0 the pose given, 1 the live mark's pose at that clock */
const live = makeElephant(L.body);
export function settle(p: Pose, clock: number, k: number): Pose {
  const g = gesture(1, clock), sp = live.spine(g.head, g.bend, g.stretch, g.dx, g.dy);
  const q: Pose = { y: 0, head: g.head, dx: g.dx, dy: g.dy, line: [], tusk: 0 };
  // the same number of steps along the official trunk, from inside the head
  const all: P2[] = [turner(q)(ROOT), turner(q)([236, 330]), ...sp.slice(3)];
  const run = [0];
  for (let i = 1; i < all.length; i++) run.push(run[i - 1] + Math.hypot(all[i][0] - all[i - 1][0], all[i][1] - all[i - 1][1]));
  const total = run[run.length - 1];
  let j = 0;
  for (let i = 0; i <= N; i++) {
    const d = (total * i) / N;
    while (j < all.length - 2 && run[j + 1] < d) j++;
    const u = (d - run[j]) / (run[j + 1] - run[j] || 1);
    q.line.push([mix(all[j][0], all[j + 1][0], u), mix(all[j][1], all[j + 1][1], u)]);
  }
  return {
    y: mix(p.y, 0, k), head: mix(p.head, q.head, k), dx: mix(p.dx, q.dx, k), dy: mix(p.dy, q.dy, k), tusk: p.tusk * (1 - k),
    line: p.line.map((c, i) => [mix(c[0], q.line[i][0], k), mix(c[1], q.line[i][1], k)]),
  };
}
