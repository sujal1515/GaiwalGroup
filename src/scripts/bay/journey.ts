// The hero film's camera, keyed in seconds. One unbroken move: the sun comes up between the two towers of
// the sea link; the camera swings slowly round them over the bay, always turning the same way; the coastal
// road opens up beyond the landing at Worli; then over the tower tips to the skyline.
// From 17 s on, the keys are the client's approved shots ("perfect", Dec 2026), sampled from the first film:
// leave them alone. Every channel runs through its keys as a natural cubic, so speed never jumps.
type V3 = [number, number, number];
/** seconds, camera, looking at, lens (deg), light (see PRESETS in atmosphere.ts), exposure */
type Key = [number, V3, V3, number, number, number];
const KEYS: Key[] = [
  [0, [60, 15, -1650], [640, 98, -985], 37, -0.06, 1.15],
  [3, [66, 17, -1628], [640, 99, -985], 37, -0.02, 0.5],
  [6, [48, 27, -1530], [638, 98, -985], 38, 0.02, 0.4],
  [9, [-40, 58, -1240], [642, 84, -1015], 40, 0.05, 0.56],
  [11.5, [-76, 92, -900], [668, 58, -1160], 42, 0.062, 1.05],
  [14.2, [104, 126, -640], [600, 33, -1680], 42, 0.0705, 1.28],
  [17, [447, 151, -627.4], [-0.2, 36.4, -1883.2], 40.7, 0.0766, 1.341],
  [18, [591, 167.4, -825.7], [-70.6, 47.3, -2181.3], 39.56, 0.0801, 1.34],
  [19, [690.4, 175.9, -1026.6], [-151.9, 60.3, -2402], 38, 0.085, 1.34],
  [20, [648.5, 164.4, -1167.3], [-200.5, 67, -2419], 38, 0.0855, 1.16],
  [21, [548, 121.1, -1305.6], [-222.1, 76.2, -2420.5], 38.57, 0.0921, 1.154],
  [22, [429.9, 65.8, -1429.7], [-233.7, 84.2, -2419.2], 39.16, 0.0995, 0.996],
  [23, [313.2, 22.2, -1556.8], [-245.5, 93, -2419.1], 39.78, 0.1072, 0.98],
  [24, [224.3, 22.2, -1689.3], [-265.9, 106.2, -2427.3], 40, 0.11, 0.976],
  [25, [164, 50.9, -1805.4], [-287.9, 120.2, -2442], 40, 0.11, 0.94],
  [26, [130, 66, -1870], [-300, 128, -2450], 40, 0.11, 0.94],
];
export const FILM_LENGTH = 26;
// the sun climbs from below the sea to the towers' tips as the film opens, then only creeps on
const SUN: [number, number][] = [[0, -0.95], [1.6, 0.5], [4, 4.4], [6, 7.6], [8, 9.6], [11, 10.5], [17, 11], [26, 14]];

/** a cubic through the keys with matching speed and acceleration, starting and ending at rest */
function spline(ts: number[], v: number[]) {
  const n = ts.length, a = new Array(n).fill(0), b = new Array(n).fill(1), c = new Array(n).fill(0), d = new Array(n).fill(0);
  // solve for the slope at each key
  for (let i = 1; i < n - 1; i++) {
    const h0 = ts[i] - ts[i - 1], h1 = ts[i + 1] - ts[i];
    a[i] = 1 / h0; c[i] = 1 / h1; b[i] = 2 * (a[i] + c[i]);
    d[i] = 3 * ((v[i] - v[i - 1]) / (h0 * h0) + (v[i + 1] - v[i]) / (h1 * h1));
  }
  d[n - 1] = ((v[n - 1] - v[n - 2]) / (ts[n - 1] - ts[n - 2])) * 0.5; // still drifting as it dissolves
  for (let i = 1; i < n; i++) { const m = a[i] / b[i - 1]; b[i] -= m * c[i - 1]; d[i] -= m * d[i - 1]; }
  const s = new Array(n).fill(0);
  s[n - 1] = d[n - 1] / b[n - 1];
  for (let i = n - 2; i >= 0; i--) s[i] = (d[i] - c[i] * s[i + 1]) / b[i];
  return (t: number) => {
    t = Math.min(ts[n - 1], Math.max(ts[0], t));
    let i = 0;
    while (i < n - 2 && t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v[i] + (u3 - 2 * u2 + u) * h * s[i] + (3 * u2 - 2 * u3) * v[i + 1] + (u3 - u2) * h * s[i + 1];
  };
}
const T = KEYS.map((k) => k[0]);
const ch = (f: (k: Key) => number) => spline(T, KEYS.map(f));
const P = [0, 1, 2].map((i) => ch((k) => k[1][i])), L = [0, 1, 2].map((i) => ch((k) => k[2][i]));
const fov = ch((k) => k[3]), tod = ch((k) => k[4]), exp = ch((k) => k[5]);
const sun = spline(SUN.map((s) => s[0]), SUN.map((s) => s[1]));

/** where the film is at t seconds; below zero it holds the opening */
export const journey = (t: number) => ({
  pos: P.map((f) => f(t)) as V3,
  look: L.map((f) => f(t)) as V3,
  fov: fov(t), tod: tod(t), exp: exp(t), sun: sun(t),
});
