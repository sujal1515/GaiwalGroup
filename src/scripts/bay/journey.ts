// The hero film's camera, keyed in seconds. One unbroken move: a bright morning beside the sea link, its great
// pair of towers near, the two low pairs beyond them towards Worli, seen from the height of the client's photo;
// the camera sinks towards the water and climbs again over the bay, always turning the same way; then over the tower tips to the skyline, where two of the group's own
// towers go up floor by floor.
// From 17 s on, the keys are the client's approved shots ("perfect", Dec 2026), sampled from the first film:
// leave the camera alone. Every channel runs through its keys as a natural cubic, so speed never jumps.
type V3 = [number, number, number];
/** seconds, camera, looking at, lens (deg), light (see PRESETS in atmosphere.ts), exposure */
type Key = [number, V3, V3, number, number, number];
const KEYS: Key[] = [
  [0, [60, 172, -640], [749, 2, -1742], 35, 0.095, 1.1],
  [5, [20, 114, -735], [728, 30, -1830], 36, 0.098, 1.11],
  [9, [28, 64, -775], [690, 50, -1905], 38, 0.1, 1.12],
  [12.5, [98, 94, -668], [521, 45, -1897], 40, 0.102, 1.13],
  [14.8, [214, 128, -588], [250, 38, -1890], 41, 0.104, 1.14],
  [17, [447, 151, -627.4], [-0.2, 36.4, -1883.2], 40.7, 0.106, 1.15],
  [18, [591, 167.4, -825.7], [-70.6, 47.3, -2181.3], 39.56, 0.107, 1.155],
  [19, [690.4, 175.9, -1026.6], [-151.9, 60.3, -2402], 38, 0.108, 1.16],
  [20, [648.5, 164.4, -1167.3], [-200.5, 67, -2419], 38, 0.109, 1.165],
  [21, [548, 121.1, -1305.6], [-222.1, 76.2, -2420.5], 38.57, 0.11, 1.17],
  [22, [429.9, 65.8, -1429.7], [-233.7, 84.2, -2419.2], 39.16, 0.111, 1.175],
  [23, [313.2, 22.2, -1556.8], [-245.5, 93, -2419.1], 39.78, 0.112, 1.18],
  [24, [224.3, 22.2, -1689.3], [-265.9, 106.2, -2427.3], 40, 0.113, 1.185],
  [25, [164, 50.9, -1805.4], [-287.9, 120.2, -2442], 40, 0.114, 1.19],
  [26, [130, 66, -1870], [-300, 128, -2450], 40, 0.115, 1.195],
];
/** the film plays its keys at twice their pace (client, Dec 2026) */
export const PACE = 2;
export const FILM_LENGTH = 26 / PACE;
// the sun is behind the camera and only climbs a little, so the whole sky slowly brightens
const SUN: [number, number][] = [[0, 29], [26, 36]];
const BUILD: [number, number] = [15.4, 23.8]; // when the two towers go up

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
const aside = spline([0, 5, 9, 12.5, 16, 19], [0.11, 0.26, 0.36, 0.27, 0.09, 0]);

/** where the film is after so many seconds of playing; below zero it holds the opening. The tall cut sees far less sideways, so it
 *  stays turned towards the great towers and joins the wide one's line as the camera reaches the city */
export const journey = (at: number, tall = false) => {
  const t = at * PACE;
  const pos = P.map((f) => f(t)) as V3, look = L.map((f) => f(t)) as V3;
  const turn = tall ? aside(t) : 0;
  if (turn) {
    const x = look[0] - pos[0], z = look[2] - pos[2], c = Math.cos(turn), s = Math.sin(turn);
    look[0] = pos[0] + x * c - z * s;
    look[2] = pos[2] + x * s + z * c;
  }
  return {
    pos, look, fov: fov(t), tod: tod(t), exp: exp(t),
    sun: SUN[0][1] + (SUN[1][1] - SUN[0][1]) * Math.min(1, Math.max(0, t / SUN[1][0])),
    built: Math.min(1, Math.max(0, (t - BUILD[0]) / (BUILD[1] - BUILD[0]))),
  };
};
