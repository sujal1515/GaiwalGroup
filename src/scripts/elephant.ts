// The elephant in the logo, moved by bending the official artwork itself.
// Nothing is cut or redrawn: every point of the body path is carried by the head (which turns on the
// neck) and, along the trunk, by a bend that grows towards the tip. The rest of the G never moves, and
// with everything at zero the path is the official one.
type P2 = [number, number];
type Cubic = [P2, P2, P2, P2];
const D = Math.PI / 180;

/** absolute path data (M C L H V Z, as in data/logo.ts) to cubics */
function toCubics(d: string): Cubic[] {
  const out: Cubic[] = [];
  let at: P2 = [0, 0], start: P2 = [0, 0];
  const line = (to: P2) => {
    const mix = (t: number): P2 => [at[0] + (to[0] - at[0]) * t, at[1] + (to[1] - at[1]) * t];
    out.push([at, mix(1 / 3), mix(2 / 3), to]);
    at = to;
  };
  for (const [, c, args] of d.matchAll(/([MCLHVZ])([^MCLHVZ]*)/g)) {
    const n = (args.match(/-?\d*\.?\d+/g) || []).map(Number);
    if (c === 'M') at = start = [n[0], n[1]];
    else if (c === 'C')
      for (let i = 0; i < n.length; i += 6) {
        const to: P2 = [n[i + 4], n[i + 5]];
        out.push([at, [n[i], n[i + 1]], [n[i + 2], n[i + 3]], to]);
        at = to;
      }
    else if (c === 'L') for (let i = 0; i < n.length; i += 2) line([n[i], n[i + 1]]);
    else if (c === 'H') n.forEach((x) => line([x, at[1]]));
    else if (c === 'V') n.forEach((y) => line([at[0], y]));
    else if (Math.hypot(at[0] - start[0], at[1] - start[1]) > 0.01) line(start);
  }
  return out;
}
const mixP = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
function split(c: Cubic, n: number): Cubic[] {
  const out: Cubic[] = [];
  let [a, b, d, e] = c;
  for (let k = n; k > 1; k--) {
    const t = 1 / k;
    const ab = mixP(a, b, t), bd = mixP(b, d, t), de = mixP(d, e, t);
    const x = mixP(ab, bd, t), y = mixP(bd, de, t), m = mixP(x, y, t);
    out.push([a, ab, x, m]);
    [a, b, d] = [m, y, de];
  }
  out.push([a, b, d, e]);
  return out;
}
const ss = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const near = (p: P2, x: number, y: number) => Math.abs(p[0] - x) < 0.02 && Math.abs(p[1] - y) < 0.02;

/** where the head turns: the neck, low behind the jaw */
export const NECK: P2 = [165, 366];
// the middle of the trunk, from inside the head to the tip
const SPINE: P2[] = [[243, 330], [246.5, 319], [246.5, 308], [241, 298], [233, 291.5], [225, 286.5], [220.5, 279.5], [220.8, 270.4]];

// a point ready to move: rest position, how much the head carries it, how far along the trunk it is
type Pt = { x: number; y: number; w: number; s: number };

export function makeElephant(body: string) {
  const raw = toCubics(body);
  const at = (x: number, y: number) => raw.findIndex((c) => near(c[3], x, y));
  const mouth = at(192.18, 355.82), jaw = at(154.64, 373.91); // the head's outline runs between these
  const t0 = at(246.05, 338.45), t1 = at(234.79, 318.07); // and the trunk's between these

  // smooth the spine into even stations
  const st: P2[] = [];
  for (let i = 0; i < SPINE.length - 1; i++) {
    const [p0, p1, p2, p3] = [SPINE[Math.max(0, i - 1)], SPINE[i], SPINE[i + 1], SPINE[Math.min(SPINE.length - 1, i + 2)]];
    for (let k = 0; k < 5; k++) {
      const t = k / 5;
      st.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t)) as P2);
    }
  }
  st.push(SPINE[SPINE.length - 1]);
  const M = st.length - 1;
  const along = (p: P2) => {
    let best = 0, bd = 1e9;
    for (let k = 0; k < M; k++) {
      const [ax, ay] = st[k], vx = st[k + 1][0] - ax, vy = st[k + 1][1] - ay;
      const f = Math.min(1, Math.max(0, ((p[0] - ax) * vx + (p[1] - ay) * vy) / (vx * vx + vy * vy)));
      const d = Math.hypot(p[0] - ax - vx * f, p[1] - ay - vy * f);
      if (d < bd) { bd = d; best = k + f; }
    }
    return best;
  };

  // distance along the head's outline, to ease the head's pull in from the neck on both sides
  const chord = (c: Cubic) => Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]);
  const pieces: { c: Cubic; i: number }[] = [];
  raw.forEach((c, i) => split(c, i > t0 && i <= t1 ? 4 : i > mouth && i <= jaw ? 2 : 1).forEach((q) => pieces.push({ c: q, i })));
  const head = pieces.filter((p) => p.i > mouth && p.i <= jaw);
  const total = head.reduce((a, p) => a + chord(p.c), 0);
  let run = 0;
  const pts: Pt[] = [];
  for (const { c, i } of pieces) {
    const inHead = i > mouth && i <= jaw, len = chord(c);
    [1, 2, 3].forEach((k) => {
      const d = run + (len * k) / 3;
      pts.push({
        x: c[k][0], y: c[k][1],
        w: inHead ? ss(d / 20) * ss((total - d) / 78) : 0,
        s: i > t0 && i <= t1 ? along(c[k]) : 0,
      });
    });
    if (inHead) run += len;
  }
  const first = pieces[0].c[0];
  const cx = new Float64Array(M + 1), cy = new Float64Array(M + 1), an = new Float64Array(M + 1);

  /**
   * head: degrees, negative lifts the face. bend(s): degrees at s (0 head, 1 tip), positive opens the
   * trunk up and outwards. stretch: 0.1 is 10% longer. dx, dy: the head carried forward / down.
   */
  const pose = function pose(headDeg: number, bend: (s: number) => number, stretch = 0, dx = 0, dy = 0): string {
    cx[0] = st[0][0]; cy[0] = st[0][1]; an[0] = 0;
    for (let k = 1; k <= M; k++) {
      an[k] = bend(k / M) * D;
      const a = (an[k] + an[k - 1]) / 2, c = Math.cos(a), n = Math.sin(a);
      const g = 1 + stretch * ss((k / M) * 1.6);
      const vx = (st[k][0] - st[k - 1][0]) * g, vy = (st[k][1] - st[k - 1][1]) * g;
      cx[k] = cx[k - 1] + vx * c - vy * n;
      cy[k] = cy[k - 1] + vx * n + vy * c;
    }
    let d = `M${first[0]} ${first[1]}`;
    pts.forEach((p, i) => {
      let x = p.x, y = p.y;
      if (p.s > 0) {
        const k = Math.min(M - 1, Math.floor(p.s)), f = p.s - k;
        const a = an[k] + (an[k + 1] - an[k]) * f, c = Math.cos(a), n = Math.sin(a);
        const ox = x - (st[k][0] + (st[k + 1][0] - st[k][0]) * f), oy = y - (st[k][1] + (st[k + 1][1] - st[k][1]) * f);
        x = cx[k] + (cx[k + 1] - cx[k]) * f + ox * c - oy * n;
        y = cy[k] + (cy[k + 1] - cy[k]) * f + ox * n + oy * c;
      }
      if (p.w > 0) {
        const a = headDeg * p.w * D, c = Math.cos(a), n = Math.sin(a), rx = x - NECK[0], ry = y - NECK[1];
        x = NECK[0] + rx * c - ry * n + dx * p.w;
        y = NECK[1] + rx * n + ry * c + dy * p.w;
      }
      d += `${i % 3 ? ' ' : 'C'}${x.toFixed(2)} ${y.toFixed(2)}`;
    });
    return d + 'Z';
  };

  /** cut a posed body in two at the neck: the elephant (head and trunk) and the bowl of the G */
  const h0 = pieces.findIndex((p) => p.i > mouth), h1 = h0 + head.length;
  const parts = (d: string) => {
    const [start, ...seg] = d.replace('Z', '').split('C');
    const end = (i: number) => (i < 0 ? start.slice(1) : seg[i].split(' ').slice(-2).join(' '));
    return {
      // the neck reaches down into the bowl, so no seam shows where the two meet
      elephant: `M${end(h0 - 1)}C${seg.slice(h0, h1).join('C')}L158 398L197 384Z`,
      bowl: `M${end(h1 - 1)}C${seg.slice(h1).join('C')}${h0 ? 'C' + seg.slice(0, h0).join('C') : ''}Z`,
    };
  };
  return Object.assign(pose, { parts });
}

/**
 * The performance, as an animator would key it. One round:
 * calm, a dip of the head to gather, then the head goes up and the trunk is flung open out of the G;
 * it waves from the raised pose, the head rocking against each wave, sinks into a low nod, sniffs about
 * twice with the tip, and comes back to calm.
 * [seconds, head (deg, - is up), trunk (deg, + opens), tip (deg), reach (0.1 = 10% longer)]
 */
export const ROUND = 12;
export const CUE = 0.9; // where to jump in when something calls the elephant
export const CALM = 6; // from here to the end of the round it may be called again
const KEYS = [
  [0.0, 2, 8, 6, 0],
  [1.4, 8.5, -6, -26, 0],
  [2.7, -6.5, 108, 158, 0.25],
  [3.4, -2.2, 92, 64, 0.24],
  [4.1, -6.8, 115, 172, 0.29],
  [4.8, -2.4, 91, 66, 0.24],
  [5.6, -6.2, 112, 164, 0.27],
  [6.4, -2.6, 88, 78, 0.17],
  [7.9, 7.5, 20, -10, 0],
  [9.0, -1, 40, 66, 0],
  [9.9, -3.5, 30, 10, 0],
  [10.8, 0.5, 34, 48, 0],
];
const at = (k: number) => {
  const n = KEYS.length, w = Math.floor(k / n), key = KEYS[k - w * n];
  return [key[0] + w * ROUND, ...key.slice(1)];
};
/** the four channels at time t: a smooth curve through the keys, so nothing ever stops dead */
function channels(t: number): number[] {
  t = ((t % ROUND) + ROUND) % ROUND;
  let k = KEYS.length - 1;
  while (KEYS[k][0] > t) k--;
  const p0 = at(k - 1 < 0 ? KEYS.length - 1 : k - 1), p1 = at(k), p2 = at(k + 1), p3 = at(k + 2);
  const t0 = k - 1 < 0 ? p0[0] - ROUND : p0[0];
  const h = p2[0] - p1[0], u = (t - p1[0]) / h, u2 = u * u, u3 = u2 * u;
  return [1, 2, 3, 4].map((c) => {
    const m1 = ((p2[c] - p0[c]) / (p2[0] - t0)) * h, m2 = ((p3[c] - p1[c]) / (p3[0] - p1[0])) * h;
    return (2 * u3 - 3 * u2 + 1) * p1[c] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2[c] + (u3 - u2) * m2;
  });
}

// What never stops underneath, so it is alive between the poses too: ripples that run up the trunk from
// root to tip, and a slow breath in the head. The periods divide ROUND, so the round joins up unseen.
const TAU = Math.PI * 2;
const ripple = (t: number, s: number) =>
  4.5 * s * Math.sin(TAU * (t / 2.4) - s * 2.4) + 9 * s * s * Math.sin(TAU * (t / 1.5) - s * 3.6) + 5 * s ** 4 * Math.sin(TAU * (t / 0.8) - s * 4);
const breath = (t: number) => Math.sin(TAU * (t / 3)) + 0.35 * Math.sin(TAU * (t / 1.2) + 1);

/**
 * e: 0 the official pose, 1 performing. t: seconds into the round. lean: pointer pull (deg).
 * from, mix: while jumping to a new place in the round, where it was and how far the jump has got.
 * The head leads; every part of the trunk does the same a little later, the tip last.
 */
export function gesture(e: number, t: number, lean = 0, from = 0, mix = 1) {
  const read = (late: number) => {
    const a = channels(t - late);
    if (mix >= 1) return a;
    const b = channels(from - late);
    return a.map((v, i) => b[i] + (v - b[i]) * mix);
  };
  const alive = (fn: (time: number) => number) => (mix >= 1 ? fn(t) : fn(from) + (fn(t) - fn(from)) * mix);
  const air = alive(breath);
  const head = read(0)[0] + air * 0.55;
  const late = Array.from({ length: 7 }, (_, i) => read(0.1 + (0.4 * i) / 6));
  return {
    head: e * head + lean * 0.15,
    dx: e * (0.5 - head * 0.12),
    dy: e * (0.6 + head * 0.28 + air * 0.35),
    bend: (s: number) => {
      const i = Math.min(5, Math.floor(s * 6)), f = s * 6 - i;
      const ch = (c: number) => late[i][c] + (late[i + 1][c] - late[i][c]) * f;
      return s ** 0.85 * (e * (ch(1) + (ch(2) - ch(1)) * s * s + alive((time) => ripple(time, s))) + lean);
    },
    // it only lengthens once it has opened, so it never pokes the top of the G on the way
    stretch: e * Math.max(0, late[3][3]) * ss((late[3][1] - 55) / 45),
  };
}

/**
 * The entrance, for the loader: the elephant comes up out of the bowl of the G with its trunk folded and,
 * as it arrives, raises the trunk out through the opening of the G. It is the performance above, joined at
 * the dip of the head, on an elephant that is still coming up; so it runs straight on into the wave, with
 * no stop and no join. RISE_CLOCK is where in the round it starts, y how far below its place it is.
 */
export const RISE = 2.5;
export const RISE_CLOCK = 1;
export function rise(t: number) {
  const u = Math.min(1, Math.max(0, t / 1.6));
  return { y: 92 * (1 - u ** 1.3) ** 2.4, ...gesture(1, RISE_CLOCK + t) };
}
