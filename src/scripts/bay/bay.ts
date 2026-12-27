// The story's world: Mumbai's bay at Bandra–Worli, after the reference footage. A cable-stayed sea
// link sweeps across the water on paired piers, one great pair of towers over the main channel and two small
// pairs towards Worli, as it really stands (client's photo, Dec 2026);
// the Worli and Lower Parel skyline stands in the haze across the bay over calm, olive-grey water;
// and the camera's own headland is wave-cut basalt, palms and scrub. No traffic and no boats (client, Dec 2026).
// Not a survey model: proportions are tuned to read right from the shots in engine.ts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FACADE, facadeMaterial, type SharedUniforms } from './facade';
import * as TX from './textures';
import { rng, FacadeBatch, rect, chamfer, yieldMain } from './world';
import { leafClusterTexture, grassTexture, frondTexture, crownGeometry, tuftGeometry, frondGeometry, swayMaterial } from './foliage';
import { WATER_FRAG } from './water';
import { risingTowers, inTheWay } from './rising';

type V2 = [number, number];

/* ---------------- layout ---------------- */
// bridge centreline (x, z): lands on Bandra (left, behind the headland), sweeps across, then runs away to Worli
const BRIDGE: V2[] = [
  [-1180, 150], [-860, 40], [-520, -55], [-170, -130], [150, -215], [395, -345],
  [535, -525], [590, -760], [612, -1050], [640, -1450], [700, -1950], [790, -2420],
];
// Each carriageway has its own towers, side by side: one pair 126 m high over the Bandra channel, then two
// low pairs over the Worli channel, on the south Bombay side.
type Pylon = { at: V2; top: number; fork: number; leg: number; foot: number; part: number; k: number; stays: number; first: number; step: number };
const PYLONS: Pylon[] = [
  // top and fork: heights; leg: half the stance at the deck; foot: at the water; part: half the gap between the
  // carriageways; k: thickness; stays per fan, the first one's distance along the deck, and the step between them
  { at: [620, -1160], top: 146, fork: 92, leg: 12.4, foot: 6.4, part: 21, k: 1, stays: 25, first: 24, step: 8.2 },
  { at: [668, -1700], top: 66, fork: 45, leg: 11.2, foot: 7.4, part: 15.5, k: 0.52, stays: 9, first: 13, step: 7 },
  { at: [690, -1848], top: 66, fork: 45, leg: 11.2, foot: 7.4, part: 15.5, k: 0.52, stays: 9, first: 13, step: 7 },
];
// near shore: the headland juts out in front of the camera
export const shoreZ = (x: number) => 65 - 62 * Math.exp(-(((x + 150) / 230) ** 2)) + 18 * Math.sin(x * 0.006);
// far shore across the bay
const FAR: V2[] = [[-4200, -1350], [-3000, -1620], [-2100, -1820], [-1300, -1990], [-600, -2120], [100, -2260], [700, -2400], [1300, -2520], [2200, -2600], [3400, -2650]];

const CW = 8.55; // carriageway half width incl. barriers
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (d: number, r: number) => (Math.abs(d) < r ? 0.5 + 0.5 * Math.cos((Math.PI * d) / r) : 0);

/* ---------------- noise ---------------- */
const h2 = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const vnoise = (x: number, y: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const fbm = (x: number, y: number, oct = 5) => {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
};

/** ground height on the Bandra side: rock shelf at the waterline, the fort's hill behind it */
export function landH(x: number, z: number) {
  const d = z - shoreZ(x);
  if (d < -40) return -5;
  const n = fbm(x * 0.045, z * 0.045, 5);
  const ridges = Math.abs(Math.sin(x * 0.09 + n * 4)) * 0.5; // wave-cut basalt ledges
  let h = -1.4 + 2.6 * smooth(-30, 12, d) + (n - 0.5) * 2.4 + ridges * smooth(-20, 0, d);
  const hill = smooth(-660, -430, x) * (1 - smooth(250, 470, x));
  h += hill * (24 * smooth(14, 58, d) + 14 * smooth(70, 260, d) + (fbm(x * 0.012, z * 0.012, 3) - 0.5) * 8 * smooth(40, 140, d));
  h += (1 - hill) * 3.5 * smooth(25, 70, d);
  return h;
}

/* ---------------- textures ---------------- */
function loadTex(url: string, aniso: number, srgb: boolean, repeat = true) {
  const t = new THREE.TextureLoader().load(url);
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** asphalt with this carriageway's markings: u = 0..1 across 16.2 m, v = 0..1 along 24 m */
function deckTexture(aniso: number) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const x = c.getContext('2d')!;
  const base = TX.asphaltTextures(aniso, 256).map.image as HTMLCanvasElement;
  x.drawImage(base, 0, 0, 512, 512);
  x.fillStyle = 'rgba(40,40,42,0.35)';
  x.fillRect(0, 0, 512, 512);
  const m = (u: number) => (u / 16.2) * 512;
  x.fillStyle = 'rgba(236,232,220,0.92)';
  x.fillRect(m(0.9) - 2, 0, 4, 512); // solid edge lines
  x.fillRect(m(15.3) - 2, 0, 4, 512);
  x.fillStyle = 'rgba(236,232,220,0.85)';
  for (let k = 1; k < 4; k++) {
    const u = m(0.9 + 3.6 * k);
    for (let v = 0; v < 512; v += 256) x.fillRect(u - 1.5, v, 3, 64); // 3 m dash, 9 m gap
  }
  // tyre polish down the middle of each lane
  x.fillStyle = 'rgba(20,20,20,0.18)';
  for (let k = 0; k < 4; k++) {
    const u0 = m(0.9 + 3.6 * k);
    x.fillRect(u0 + m(0.7), 0, m(0.6), 512);
    x.fillRect(u0 + m(2.3), 0, m(0.6), 512);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

/** the towers' concrete, 8 m of it: poured in 4 m lifts, each a slightly different shade, with a dark joint and a
 *  bright lip between them, board marks up the face, and rain streaks under every joint */
function pylonTexture(aniso: number, grain: HTMLCanvasElement) {
  const c = document.createElement('canvas'), S = 512, q = rng(5126);
  c.width = c.height = S;
  const x = c.getContext('2d')!;
  x.fillStyle = '#eeeae0'; x.fillRect(0, 0, S, S);
  x.fillStyle = '#ddd7ca'; x.fillRect(0, S / 2, S, S / 2);
  x.globalAlpha = 0.3; x.globalCompositeOperation = 'multiply'; x.drawImage(grain, 0, 0, S, S);
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  for (let i = 0; i <= 8; i++) { x.fillStyle = 'rgba(96,84,66,0.16)'; x.fillRect((i * S) / 8, 0, 2, S); }
  for (const y of [0, S / 2]) {
    for (let i = 0; i < 46; i++) {
      const g = x.createLinearGradient(0, y, 0, y + 60 + q() * 150);
      g.addColorStop(0, `rgba(92,80,62,${0.05 + q() * 0.13})`); g.addColorStop(1, 'rgba(92,80,62,0)');
      x.fillStyle = g; x.fillRect(q() * S, y, 2 + q() * 9, 210);
    }
    x.fillStyle = 'rgba(74,64,50,0.62)'; x.fillRect(0, y, S, 11);
    x.fillStyle = 'rgba(255,250,238,0.75)'; x.fillRect(0, y + 11, S, 6);
    x.fillStyle = 'rgba(70,60,46,0.5)';
    for (let i = 0; i < 4; i++) for (const v of [80, 190]) { x.beginPath(); x.arc((i + 0.5) * (S / 4), y + v, 4, 0, 7); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.5, 0.5); // members are mapped 4 m to the tile
  t.anisotropy = aniso;
  return t;
}

/* ---------------- geometry helpers ---------------- */
type Frame = { p: THREE.Vector3; t: THREE.Vector3; n: THREE.Vector3; y: number; c: number; s: number };

/** a cross-section swept along the bridge. profile (u across, v up) goes round the solid with it on the right */
function sweep(frames: Frame[], profile: V2[], side: 1 | -1, uvScale: number) {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  let vbase = 0;
  let acc = 0;
  for (let j = 0; j < profile.length - 1; j++) {
    const [u0, v0] = profile[j], [u1, v1] = profile[j + 1];
    const du = u1 - u0, dv = v1 - v0, len = Math.hypot(du, dv);
    const nu = -dv / len, nv = du / len;
    for (const f of frames) {
      const cx = f.p.x + f.n.x * f.c * side, cz = f.p.z + f.n.z * f.c * side;
      for (const [u, v] of [[u0, v0], [u1, v1]]) {
        pos.push(cx + f.n.x * u * side, f.y + v, cz + f.n.z * u * side);
        nor.push(f.n.x * nu * side, nv, f.n.z * nu * side);
      }
      uv.push(acc / uvScale, f.s / uvScale, (acc + len) / uvScale, f.s / uvScale);
    }
    for (let i = 0; i < frames.length - 1; i++) {
      const a = vbase + i * 2, b = a + 1, c = a + 2, d = a + 3;
      if (side > 0) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
    vbase += frames.length * 2;
    acc += len;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** a tapered four-sided member from a to b; `across` is the direction its width is measured in */
function member(a: THREE.Vector3, b: THREE.Vector3, across: THREE.Vector3, wa: V2, wb: V2) {
  const axis = b.clone().sub(a).normalize();
  const w = across.clone().sub(axis.clone().multiplyScalar(across.dot(axis))).normalize();
  const d = new THREE.Vector3().crossVectors(axis, w).normalize();
  const corner = (o: THREE.Vector3, s: V2, i: number) => {
    const sx = i === 0 || i === 3 ? -1 : 1, sy = i < 2 ? -1 : 1;
    return o.clone().addScaledVector(w, (sx * s[0]) / 2).addScaledVector(d, (sy * s[1]) / 2);
  };
  const A = [0, 1, 2, 3].map((i) => corner(a, wa, i)), B = [0, 1, 2, 3].map((i) => corner(b, wb, i));
  const pos: number[] = [], uv: number[] = [];
  const len = a.distanceTo(b);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const q = [A[i], A[j], B[j], A[i], B[j], B[i]];
    const uvq = [[0, 0], [1, 0], [1, len / 4], [0, 0], [1, len / 4], [0, len / 4]];
    q.forEach((v, k) => {
      pos.push(v.x, v.y, v.z);
      uv.push(uvq[k][0] * (i % 2 ? wa[1] : wa[0]) / 4, uvq[k][1]);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  // make sure faces point outwards
  const n = g.attributes.normal as THREE.BufferAttribute;
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3(), nn = new THREE.Vector3();
  v.fromBufferAttribute(p, 0);
  nn.fromBufferAttribute(n, 0);
  const proj = v.clone().sub(mid);
  proj.sub(axis.clone().multiplyScalar(proj.dot(axis)));
  if (nn.dot(proj) < 0) {
    const ix: number[] = [];
    for (let i = 0; i < p.count; i += 3) ix.push(i, i + 2, i + 1);
    g.setIndex(ix);
    g.computeVertexNormals();
    return g.toNonIndexed();
  }
  return g;
}

function boxAt(w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

/* ================================================================== */
export async function buildBay(scene: THREE.Scene, shared: SharedUniforms, o: { aniso: number; mobile: boolean; water: 'mirror' | 'simple'; sunDir: THREE.Vector3; mirrorRes?: number; mirrorEvery?: number; lite?: boolean }) {
  const r = rng(27890193);
  const wind = { value: 0 };
  // small detail (trees, cars, lamps, rocks) is skipped when the sea renders its reflection:
  // it is barely visible in the ripples and would double the cost of the mirror
  const skipInMirror: THREE.Object3D[] = [];
  const noReflect = <T extends THREE.Object3D>(o3: T) => {
    skipInMirror.push(o3);
    return o3;
  };
  const texSize = o.mobile ? 256 : 512;
  const concrete = TX.concreteTextures(o.aniso, texSize);
  shared.uConcreteN.value = concrete.normal;
  await yieldMain();

  const rockMap = loadTex('/tex/rocks_diff.webp', o.aniso, true);
  const rockNor = loadTex('/tex/rocks_nor.webp', o.aniso, false);
  const boulderMap = loadTex('/tex/boulder_diff.webp', o.aniso, true);
  const boulderNor = loadTex('/tex/boulder_nor.webp', o.aniso, false);

  // weathered off-white concrete of the sea link
  const bridgeConcrete = new THREE.MeshStandardMaterial({ color: '#d6d1c5', map: concrete.map, normalMap: concrete.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.86 });
  const pierMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: concrete.map, normalMap: concrete.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.88, vertexColors: true });
  const capMat = new THREE.MeshStandardMaterial({ color: '#3d3a35', map: concrete.map, roughness: 0.95 });
  const pylonMat = new THREE.MeshStandardMaterial({ color: '#f4f2ec', map: pylonTexture(16, concrete.map.image as HTMLCanvasElement), normalMap: concrete.normal, normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.82, emissive: new THREE.Color('#f3e4c4'), emissiveIntensity: 0 });
  const metal = new THREE.MeshStandardMaterial({ color: '#7d8084', roughness: 0.45, metalness: 0.75 });

  /* ===================== the sea link ===================== */
  const curve = new THREE.CatmullRomCurve3(BRIDGE.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const L = curve.getLength();
  const STEP = 2;
  const NS = Math.floor(L / STEP) + 1;
  // dense lookup: centre, tangent, normal per 2 m
  const P = new Float32Array(NS * 2), T = new Float32Array(NS * 2);
  for (let i = 0; i < NS; i++) {
    const u = Math.min(1, (i * STEP) / L);
    const p = curve.getPointAt(u), t = curve.getTangentAt(u);
    P[i * 2] = p.x;
    P[i * 2 + 1] = p.z;
    const tl = Math.hypot(t.x, t.z);
    T[i * 2] = t.x / tl;
    T[i * 2 + 1] = t.z / tl;
  }
  const nearestS = (x: number, z: number) => {
    let best = 0, bd = Infinity;
    for (let i = 0; i < NS; i++) {
      const d = (P[i * 2] - x) ** 2 + (P[i * 2 + 1] - z) ** 2;
      if (d < bd) (bd = d), (best = i);
    }
    return best * STEP;
  };
  const pylonS = PYLONS.map(({ at: [x, z] }) => nearestS(x, z));
  const reach = PYLONS.map((p) => p.first + (p.stays - 1) * p.step); // how far the cables hold the deck
  const deckY = (s: number) => {
    let y = 4 + 9.5 * smooth(0, 300, s);
    y += 7.5 * bump(s - pylonS[0], 380) + 1.5 * bump(s - (pylonS[1] + pylonS[2]) / 2, 260);
    y -= 7 * smooth(L - 320, L, s);
    return y;
  };
  const halfSep = (s: number) => {
    let c = 0;
    pylonS.forEach((ps, i) => (c = Math.max(c, (PYLONS[i].part - 10.3) * bump(s - ps, i ? 170 : 300))));
    return 10.3 + c;
  };
  const frameAt = (s: number, out: Frame) => {
    const f = Math.min(NS - 1.001, Math.max(0, s / STEP));
    const i = Math.floor(f), k = f - i;
    const x = P[i * 2] + (P[i * 2 + 2] - P[i * 2]) * k, z = P[i * 2 + 1] + (P[i * 2 + 3] - P[i * 2 + 1]) * k;
    let tx = T[i * 2] + (T[i * 2 + 2] - T[i * 2]) * k, tz = T[i * 2 + 1] + (T[i * 2 + 3] - T[i * 2 + 1]) * k;
    const tl = Math.hypot(tx, tz);
    tx /= tl;
    tz /= tl;
    out.p.set(x, 0, z);
    out.t.set(tx, 0, tz);
    out.n.set(-tz, 0, tx);
    out.y = deckY(s);
    out.c = halfSep(s);
    out.s = s;
    return out;
  };
  const newFrame = (): Frame => ({ p: new THREE.Vector3(), t: new THREE.Vector3(), n: new THREE.Vector3(), y: 0, c: 0, s: 0 });

  const frames: Frame[] = [];
  for (let s = 0; s <= L; s += 4) frames.push(frameAt(s, newFrame()));

  const deckTex = deckTexture(o.aniso);
  const asphaltMat = new THREE.MeshStandardMaterial({ color: '#8a8987', map: deckTex, roughness: 0.92 });
  const concreteProfile: V2[] = [[8.1, 0], [8.1, 1.05], [CW, 1.05], [CW, -0.75], [5.3, -3.1], [-5.3, -3.1], [-CW, -0.75], [-CW, 0.95], [-8.1, 0.95], [-8.1, 0]];
  for (const side of [1, -1] as const) {
    const road = sweep(frames, [[-8.1, 0.02], [8.1, 0.02]], side, 1);
    // remap uv: across 0..1 = 16.2 m, along 24 m
    const uvA = road.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) / 16.2, uvA.getY(i) / 24);
    const roadMesh = new THREE.Mesh(road, asphaltMat);
    roadMesh.receiveShadow = true;
    const shell = new THREE.Mesh(sweep(frames, concreteProfile, side, 4), bridgeConcrete);
    shell.castShadow = shell.receiveShadow = true;
    scene.add(roadMesh, shell);
  }
  // a thin steel rail on top of each outer parapet
  {
    const parts: THREE.BufferGeometry[] = [];
    for (const side of [1, -1] as const) parts.push(sweep(frames, [[CW - 0.05, 1.05], [CW - 0.05, 1.45], [CW - 0.2, 1.45]], side, 4));
    scene.add(new THREE.Mesh(mergeGeometries(parts)!, metal));
  }
  await yieldMain();

  // piers: one column per carriageway, flared head, dark pile cap at the waterline
  {
    const parts: THREE.BufferGeometry[] = [];
    const caps: THREE.BufferGeometry[] = [];
    const col = new THREE.CylinderGeometry(1, 1.08, 1, 16, 4);
    col.translate(0, 0.5, 0);
    const head = new THREE.CylinderGeometry(1, 0.52, 1, 16, 1);
    head.translate(0, 0.5, 0);
    const f = newFrame();
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pp = new THREE.Vector3();
    for (let s = 150; s < L - 60; s += 44) {
      if (pylonS.some((ps, i) => Math.abs(s - ps) < reach[i] + 6)) continue;
      frameAt(s, f);
      if (landH(f.p.x, f.p.z) > 1.5) continue; // on land the deck rests on the approach
      const rot = Math.atan2(f.t.x, f.t.z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
      for (const side of [1, -1]) {
        const cx = f.p.x + f.n.x * f.c * side, cz = f.p.z + f.n.z * f.c * side;
        const top = f.y - 3.1;
        const headH = 2.6;
        const colH = top - headH - 1.2;
        parts.push(col.clone().applyMatrix4(m4.compose(pp.set(cx, 1.2, cz), q, sc.set(1.7, colH, 1.25))));
        parts.push(head.clone().applyMatrix4(m4.compose(pp.set(cx, 1.2 + colH, cz), q, sc.set(4.2, headH, 1.9))));
        caps.push(boxAt(5.4, 2.4, 4.6, 0, 0, 0).applyMatrix4(m4.compose(pp.set(cx, -0.4, cz), q, sc.set(1, 1, 1))));
      }
    }
    const piers = mergeGeometries(parts)!;
    // tide line: darker and greener at the foot
    const p = piers.attributes.position as THREE.BufferAttribute;
    const colr = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const k = smooth(1.5, 5.5, y);
      colr[i * 3] = 0.5 + 0.38 * k;
      colr[i * 3 + 1] = 0.5 + 0.36 * k;
      colr[i * 3 + 2] = 0.44 + 0.36 * k;
    }
    piers.setAttribute('color', new THREE.BufferAttribute(colr, 3));
    const pm = new THREE.Mesh(piers, pierMat);
    pm.castShadow = pm.receiveShadow = true;
    const cm = new THREE.Mesh(mergeGeometries(caps)!, capMat);
    cm.receiveShadow = true;
    scene.add(pm, cm);
  }
  await yieldMain();

  // the towers: over each carriageway a pair of legs, splayed from a narrow foot to clear the road, then
  // leaning in to meet and run on as one slender needle; the cables hold both edges of the deck
  const fans: number[][] = []; // one list of cables per fan: anchor, then deck
  const stayRods: THREE.Matrix4[] = [];
  {
    const parts: THREE.BufferGeometry[] = [];
    const f = newFrame(), g = newFrame();
    const up = new THREE.Vector3(0, 1, 0);
    PYLONS.forEach((p, i) => {
      const ps = pylonS[i], k = p.k;
      frameAt(ps, f);
      const f0 = { p: f.p.clone(), n: f.n.clone(), t: f.t.clone(), y: f.y, c: f.c };
      const heading = Math.atan2(f0.t.x, f0.t.z);
      for (const way of [-1, 1]) {
        const base = f0.p.clone().addScaledVector(f0.n, way * f0.c);
        const at = (off: number, y: number, along = 0) => base.clone().addScaledVector(f0.n, off).addScaledVector(f0.t, along).setY(y);
        const waist = f0.y - 3; // the widest point, just under the deck
        for (const side of [-1, 1]) {
          parts.push(member(at(side * p.foot, 1.2), at(side * p.leg, waist + 0.6), f0.n, [4.6 * k + 0.6, 8.2 * k + 0.6], [3.7 * k + 0.4, 7.2 * k + 0.4]));
          parts.push(member(at(side * p.leg, waist - 0.6), at(side * 1.7 * k, p.fork), f0.n, [3.7 * k + 0.4, 7.2 * k + 0.4], [3 * k, 5.6 * k]));
          // the needle: two fins with a shadow gap between them, drawing together at the tip
          parts.push(member(at(side * 1.7 * k, p.fork - 2), at(side * 1.15 * k, p.top - 9 * k), f0.n, [2.5 * k, 5.6 * k], [1.7 * k, 3.6 * k]));
          parts.push(member(at(side * 1.15 * k, p.top - 9 * k), at(side * 0.5 * k, p.top + (side > 0 ? 3 : 0) * k), f0.n, [1.7 * k, 3.6 * k], [0.7 * k, 1.1 * k]));
        }
        parts.push(member(at(0, p.fork - 3), at(0, p.top - 6 * k), f0.n, [2.4 * k, 4.2 * k], [1.6 * k, 2.6 * k])); // the web between the fins
        parts.push(member(at(-p.leg, waist - 1.2), at(p.leg, waist - 1.2), f0.t, [4.4 * k + 0.6, 3 * k + 0.8], [4.4 * k + 0.6, 3 * k + 0.8])); // the beam under the road
        const capG = boxAt(p.foot * 2 + 9 * k + 2, 4.5, 17 * k + 3, 0, 0, 0, heading);
        capG.translate(base.x, -0.6, base.z);
        const capM = new THREE.Mesh(capG, capMat);
        capM.receiveShadow = true;
        scene.add(capM);
        for (const dir of [-1, 1]) for (const side of [-1, 1]) {
          const fan: number[] = [];
          for (let c = 0; c < p.stays; c++) {
            frameAt(ps + dir * (p.first + c * p.step), g);
            const deck = g.p.clone().addScaledVector(g.n, way * g.c + side * (CW + 0.1)).setY(g.y + 0.4);
            const anchor = at(side * 1.6 * k, p.fork + 4 * k + (c * (p.top - 11 * k - p.fork)) / p.stays, dir * 1.6 * k);
            fan.push(anchor.x, anchor.y, anchor.z, deck.x, deck.y, deck.z);
            const len = anchor.distanceTo(deck);
            const mid = anchor.clone().add(deck).multiplyScalar(0.5);
            const q = new THREE.Quaternion().setFromUnitVectors(up, deck.clone().sub(anchor).normalize());
            stayRods.push(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, len, 1)));
          }
          fans.push(fan);
        }
      }
    });
    const pyl = new THREE.Mesh(mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))!, pylonMat);
    pyl.castShadow = pyl.receiveShadow = true;
    scene.add(pyl);
  }
  // stays: thin rods up close, plus hairlines so the fans still read as sails from far away
  let sailMat: THREE.MeshStandardMaterial;
  // HDPE-sheathed steel strands: pale grey, with a soft sheen along their length
  const stayMat = new THREE.MeshStandardMaterial({ color: '#f4f5f6', roughness: 0.45, metalness: 0 });
  {
    const rod = new THREE.CylinderGeometry(0.2, 0.2, 1, 8);
    const im = new THREE.InstancedMesh(rod, stayMat, stayRods.length);
    stayRods.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = true;
    // far away a cable is thinner than a pixel and would flicker; one mipmapped line per quad draws it
    // smoothly instead. The quads are clear between cables, so the fan reads as strands, not a sheet
    const vp: number[] = [], vu: number[] = [];
    for (const stays of fans) for (let i = 0; i + 6 < stays.length; i += 6) {
      const a = stays.slice(i, i + 6), b = stays.slice(i + 6, i + 12);
      vp.push(a[0], a[1], a[2], a[3], a[4], a[5], b[3], b[4], b[5], a[0], a[1], a[2], b[3], b[4], b[5], b[0], b[1], b[2]);
      vu.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
    }
    const vg = new THREE.BufferGeometry();
    vg.setAttribute('position', new THREE.Float32BufferAttribute(vp, 3));
    vg.setAttribute('uv', new THREE.Float32BufferAttribute(vu, 2));
    vg.computeVertexNormals();
    // each quad carries one cable along its edge; mipmapping blends them into a sail at a distance
    const sc = document.createElement('canvas');
    sc.width = 64;
    sc.height = 4;
    const sx = sc.getContext('2d')!;
    sx.clearRect(0, 0, 64, 4);
    sx.fillStyle = 'rgba(255,255,255,1)';
    sx.fillRect(0, 0, 5, 4);
    const sailTex = new THREE.CanvasTexture(sc);
    sailTex.anisotropy = o.aniso;
    sailMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: sailTex, roughness: 0.5, metalness: 0, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
    const sail = new THREE.Mesh(vg, sailMat);
    sail.renderOrder = 3;
    scene.add(im, noReflect(sail)); // mirrored, the sails would lie on the water as one pale sheet
  }
  await yieldMain();

  // street lights along the outer edge of each carriageway, reaching in over the lanes, as on the real
  // sea link; every pole carries a strip of light in the colours of the flag (client, Dec 2026)
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: '#d9d6cf', roughness: 0.4, emissive: new THREE.Color('#ffd49a'), emissiveIntensity: 0 });
  const FLAG = ['#ff7a14', '#fff4e2', '#0fbf3c'].map((c) => ({ c: new THREE.Color(c), m: new THREE.MeshBasicMaterial({ color: c }) }));
  const lampPos: THREE.Vector3[] = [];
  const lamp = (f: Frame, side: number, edge: number, foot: number, poles: THREE.BufferGeometry[], heads: THREE.BufferGeometry[], strips: THREE.BufferGeometry[][] | null) => {
    const base = f.p.clone().addScaledVector(f.n, side * edge).setY(f.y + foot);
    const over = f.n.clone().multiplyScalar(-side); // inwards, over the road
    const topP = base.clone().setY(base.y + 11);
    poles.push(member(base, topP, f.t, [0.32, 0.32], [0.2, 0.2]));
    const armEnd = topP.clone().addScaledVector(over, 2.6).setY(topP.y + 0.35);
    poles.push(member(topP, armEnd, f.t, [0.14, 0.14], [0.12, 0.12]));
    const h = boxAt(1.1, 0.22, 0.45, 0, 0, 0, Math.atan2(over.x, over.z) + Math.PI / 2);
    h.translate(armEnd.x, armEnd.y - 0.12, armEnd.z);
    heads.push(h.toNonIndexed());
    // saffron at the top, white, green at the foot
    strips?.forEach((set, k) => set.push(boxAt(0.8, 2.5, 0.8, base.x, base.y + 8.6 - k * 2.5, base.z, Math.atan2(f.t.x, f.t.z)).toNonIndexed()));
    lampPos.push(armEnd.clone().setY(f.y));
  };
  {
    const poles: THREE.BufferGeometry[] = [], heads: THREE.BufferGeometry[] = [], strips: THREE.BufferGeometry[][] = [[], [], []];
    const f = newFrame();
    for (let s = 40; s < L - 40; s += 38) {
      frameAt(s, f);
      for (const side of [1, -1]) lamp(f, side, f.c + CW - 0.3, 1.05, poles, heads, strips);
    }
    scene.add(noReflect(new THREE.Mesh(mergeGeometries(poles.map((p) => (p.index ? p.toNonIndexed() : p)))!, metal)));
    scene.add(noReflect(new THREE.Mesh(mergeGeometries(heads)!, lampHeadMat)));
    strips.forEach((set, k) => scene.add(new THREE.Mesh(mergeGeometries(set)!, FLAG[k].m))); // these do show in the water
  }
  await yieldMain();

  /* ===================== the coastal road, on from Worli towards south Bombay ===================== */
  // It leaves the sea link just before the landing, crosses the water on a pair of tied arches, then runs
  // along a reclaimed strip of garden off the shore, twin carriageways side by side.
  {
    const road = new THREE.CatmullRomCurve3(([[722, -2085], [752, -2175], [815, -2262], [930, -2322], [1120, -2352], [1420, -2372], [1850, -2402], [2400, -2442], [3000, -2492], [3700, -2560]] as V2[]).map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    const RL = road.getLength(), start = deckY(nearestS(722, -2085));
    const rf: Frame[] = [];
    const roadAt = (s: number): Frame => {
      const u = Math.min(1, s / RL), p = road.getPointAt(u), t = road.getTangentAt(u).setY(0).normalize();
      return { p, t, n: new THREE.Vector3(-t.z, 0, t.x), y: 6.5 + (start - 6.5) * (1 - smooth(0, 160, s)) + 5 * bump(s - 360, 230) - 1.6 * smooth(620, 800, s), c: 9.4, s };
    };
    for (let s = 0; s <= RL; s += 6) rf.push(roadAt(s));
    for (const side of [1, -1] as const) {
      const g = sweep(rf, [[-8.1, 0.02], [8.1, 0.02]], side, 1);
      const uvA = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uvA.count; i++) uvA.setXY(i, uvA.getX(i) / 16.2, uvA.getY(i) / 24);
      scene.add(new THREE.Mesh(g, asphaltMat), new THREE.Mesh(sweep(rf, concreteProfile, side, 4), bridgeConcrete));
    }
    const parts: THREE.BufferGeometry[] = [], poles: THREE.BufferGeometry[] = [], heads: THREE.BufferGeometry[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    // piers up to the strip, clear of the arches' span
    for (let s = 30; s < 660; s += 40) {
      if (s > 292 && s < 428) continue;
      const f = roadAt(s);
      for (const side of [1, -1]) {
        const c = new THREE.CylinderGeometry(1.7, 1.9, f.y - 1, 14).toNonIndexed();
        c.translate(f.p.x + f.n.x * f.c * side, (f.y - 3) / 2, f.p.z + f.n.z * f.c * side);
        parts.push(c);
      }
    }
    // the tied arches: a pair of ribs leaning on each other's braces, with hangers down to the deck
    const S0 = 286, S1 = 434, RISE = 31;
    const rib = (side: number, k: number) => {
      const f = roadAt(S0 + (S1 - S0) * k);
      return f.p.clone().addScaledVector(f.n, side * (18.6 - 5 * Math.sin(Math.PI * k))).setY(f.y + 0.6 + RISE * 4 * k * (1 - k));
    };
    for (const side of [1, -1]) for (let i = 0; i < 24; i++) {
      const a = rib(side, i / 24), b = rib(side, (i + 1) / 24);
      parts.push(member(a, b, up, [2, 2], [2, 2]));
      if (i > 0) { const f = roadAt(S0 + ((S1 - S0) * i) / 24); poles.push(member(a, f.p.clone().addScaledVector(f.n, side * 18.6).setY(f.y + 0.6), f.t, [0.22, 0.22], [0.22, 0.22])); }
    }
    for (let i = 5; i <= 19; i += 2) parts.push(member(rib(1, i / 24), rib(-1, i / 24), up, [0.9, 0.9], [0.9, 0.9]));
    for (let s = 40; s < RL - 60; s += 42) { const f = roadAt(s); if (s > S0 - 10 && s < S1 + 10) continue; for (const side of [1, -1]) lamp(f, side, f.c + CW - 0.3, 1.05, poles, heads, null); }
    const flat = (g: THREE.BufferGeometry[]) => mergeGeometries(g.map((p) => (p.index ? p.toNonIndexed() : p)))!;
    scene.add(new THREE.Mesh(flat(parts), pylonMat), noReflect(new THREE.Mesh(flat(poles), metal)), noReflect(new THREE.Mesh(flat(heads), lampHeadMat)));

    // the reclaimed strip: a sea wall towards the bay, lawns and trees behind the road
    const strip: number[] = [], wall: number[] = [], col: number[] = [];
    const lawn = new THREE.Color('#5d6a45'), path = new THREE.Color('#b9ac94');
    for (let s = 640; s < RL - 6; s += 12) {
      const f = roadAt(s), g = roadAt(s + 12);
      const at = (h: Frame, off: number, y: number) => [h.p.x + h.n.x * off, y, h.p.z + h.n.z * off];
      for (const [o0, o1, c] of [[-120, -30, lawn], [-30, 30, path], [30, 44, lawn], [44, 52, path]] as [number, number, THREE.Color][]) {
        const q = [at(f, o0, 3.4), at(f, o1, 3.4), at(g, o1, 3.4), at(f, o0, 3.4), at(g, o1, 3.4), at(g, o0, 3.4)];
        q.forEach((v) => { strip.push(...(v as [number, number, number])); col.push(c.r, c.g, c.b); });
      }
      const w = [at(f, 52, 4.4), at(f, 60, -1), at(g, 60, -1), at(f, 52, 4.4), at(g, 60, -1), at(g, 52, 4.4)];
      w.forEach((v) => wall.push(...(v as [number, number, number])));
    }
    const mk = (pos: number[], mat: THREE.Material, c?: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      if (c) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      g.computeVertexNormals();
      scene.add(new THREE.Mesh(g, mat));
    };
    mk(strip, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), col);
    mk(wall, new THREE.MeshStandardMaterial({ color: '#57524a', roughness: 1, side: THREE.DoubleSide }));
    const q2 = rng(2412); // its own dice, so the rest of the city stays where it was
    const trees = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: '#46543a', roughness: 1 }), 900);
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3();
    for (let i = 0; i < 900; i++) {
      const f = roadAt(660 + q2() * (RL - 700)), off = q2() < 0.25 ? 32 + q2() * 10 : -34 - q2() * 80, z = 3 + q2() * 3.4;
      trees.setMatrixAt(i, m4.compose(f.p.clone().addScaledVector(f.n, off).setY(3.4 + z * 0.7), qt, sc.set(z, z * 0.85, z)));
    }
    scene.add(noReflect(trees));
  }
  // pools of light on the deck at night (no halos)
  const glow = TX.glowSprite();
  const poolMat = new THREE.MeshBasicMaterial({ map: glow, color: '#ffbf73', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  {
    const poolG = new THREE.CircleGeometry(9, 18);
    poolG.rotateX(-Math.PI / 2);
    const pools = new THREE.InstancedMesh(poolG, poolMat, lampPos.length);
    const m4 = new THREE.Matrix4();
    lampPos.forEach((p, i) => pools.setMatrixAt(i, m4.makeTranslation(p.x, p.y + 0.06, p.z)));
    scene.add(pools);
  }
  await yieldMain();

  /* ===================== the sea ===================== */
  // Turbid bay water: a true mirror for the sky, the bridge and the skyline, broken up by four
  // octaves of drifting wind waves, Fresnel-weighted against an olive, silty body colour that is lit
  // like any other surface, with shadowed patches under the deck and sun glitter on the ripples.
  let water: any = null;
  const waterGeo = new THREE.PlaneGeometry(14000, 14000);
  const waterNor = loadTex('/tex/water_nor.webp', o.aniso, false);
  if (o.water === 'mirror') {
    const { Water } = await import('three/examples/jsm/objects/Water.js');
    water = new Water(waterGeo, {
      textureWidth: o.mirrorRes ?? 1024,
      textureHeight: o.mirrorRes ?? 1024,
      waterNormals: waterNor,
      sunDirection: o.sunDir.clone(),
      sunColor: 0xffffff,
      waterColor: 0x33413f,
      distortionScale: 2.2,
      fog: true,
    });
    const u = water.material.uniforms;
    u.size.value = 1;
    u.uAmb = { value: new THREE.Color(0.6, 0.62, 0.66) };
    // keep the reflected sky in high range: an 8-bit target would clip it to flat white
    const rt = u.mirrorSampler.value.renderTarget as THREE.WebGLRenderTarget | undefined;
    if (rt) {
      rt.texture.type = THREE.HalfFloatType;
      rt.dispose();
    }
    water.material.fragmentShader = WATER_FRAG;
    const mirror = water.onBeforeRender.bind(water);
    let mirrorFrame = 0;
    water.onBeforeRender = (...args: any[]) => {
      // the reflection is a second render of the whole scene: weaker GPUs refresh it every other frame.
      // the texture and the matrix that projects it stay paired, so a skipped frame only lags, never tears
      if (mirrorFrame++ % (o.mirrorEvery ?? 1)) return;
      const was = skipInMirror.map((m) => m.visible);
      skipInMirror.forEach((m) => (m.visible = false));
      // the mirror camera is a mirrored view, so a sideways lens shift must flip with it
      const pe = (args[2] as THREE.PerspectiveCamera).projectionMatrix.elements;
      const shiftX = pe[8];
      pe[8] = -shiftX;
      mirror(...args);
      pe[8] = shiftX;
      skipInMirror.forEach((m, i) => (m.visible = was[i]));
    };
  } else {
    waterNor.repeat.set(900, 900);
    water = new THREE.Mesh(waterGeo, new THREE.MeshStandardMaterial({ color: '#6f6a5a', roughness: 0.12, metalness: 0.1, normalMap: waterNor, normalScale: new THREE.Vector2(0.22, 0.22) }));
  }
  water.rotation.x = -Math.PI / 2;
  water.receiveShadow = true; // the deck and piers throw shadows on the bay, as in the footage
  water.position.set(0, 0, -2500);
  scene.add(water);
  await yieldMain();

  /* ===================== the headland (camera side) ===================== */
  {
    const make = (x0: number, x1: number, z0: number, z1: number, res: number) => {
      const nx = Math.round((x1 - x0) / res), nz = Math.round((z1 - z0) / res);
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
      g.rotateX(-Math.PI / 2);
      g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
      const p = g.attributes.position as THREE.BufferAttribute;
      const col = new Float32Array(p.count * 3);
      const uv = new Float32Array(p.count * 2);
      const mix2 = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i);
        const h = landH(x, z);
        p.setY(i, h);
        const d = z - shoreZ(x);
        // shore sand and rock at the waterline -> basalt shelf -> grass and earth on the cliff top
        const n = fbm(x * 0.02, z * 0.02, 3), n2 = fbm(x * 0.09 + 3, z * 0.09, 2);
        const wet = 1 - smooth(-0.6, 1.4, h);
        const grass = smooth(16, 40, d) * smooth(1.5, 5, h) * smooth(0.3, 0.55, n * 0.7 + n2 * 0.5);
        const sand = (1 - smooth(-4, 7, d)) * (1 - grass);
        const k = (0.82 + n2 * 0.3) * (1 - wet * 0.42);
        col[i * 3] = k;
        col[i * 3 + 1] = k;
        col[i * 3 + 2] = k * (1 - wet * 0.06);
        mix2[i * 2] = grass;
        mix2[i * 2 + 1] = sand;
        uv[i * 2] = x / 14;
        uv[i * 2 + 1] = z / 14;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setAttribute('aMix', new THREE.BufferAttribute(mix2, 2));
      g.computeVertexNormals();
      return g;
    };
    const landMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: rockMap, normalMap: rockNor, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.92, vertexColors: true });
    const grassMap = loadTex('/tex/grass_diff.webp', o.aniso, true), shoreMap = loadTex('/tex/shore_diff.webp', o.aniso, true);
    landMat.onBeforeCompile = (sh) => {
      sh.uniforms.uGrass = { value: grassMap };
      sh.uniforms.uShore = { value: shoreMap };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 aMix;\nvarying vec2 vMix;\nvarying vec2 vGuv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMix = aMix;\nvGuv = uv;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uGrass;\nuniform sampler2D uShore;\nvarying vec2 vMix;\nvarying vec2 vGuv;')
        .replace(
          '#include <map_fragment>',
          `vec4 rockC = texture2D(map, vGuv);
          // two scales of the grass map break up visible tiling
          vec4 grassC = mix(texture2D(uGrass, vGuv * 0.55), texture2D(uGrass, vGuv * 0.13 + 0.37), 0.4);
          vec4 shoreC = texture2D(uShore, vGuv * 1.6);
          vec4 tc = mix(rockC, shoreC, vMix.y);
          tc = mix(tc, grassC, vMix.x);
          diffuseColor *= tc;`,
        );
    };
    const near = new THREE.Mesh(make(-560, 300, -70, 330, o.mobile ? 4 : 2.5), landMat);
    near.receiveShadow = true;
    scene.add(near);
    await yieldMain();
    // the rest of the Bandra shore, coarser
    for (const [x0, x1] of [[-1500, -560], [300, 1300]]) {
      const m = new THREE.Mesh(make(x0, x1, -60, 700, 10), landMat);
      m.receiveShadow = true;
      scene.add(m);
    }
    {
      const m = new THREE.Mesh(make(-560, 300, 330, 900, 10), landMat);
      scene.add(m);
    }
  }
  await yieldMain();

  // surf: a broken white line where the swell meets the rock shelf
  const foamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uLight: { value: 1 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uLight; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        float along = vUv.x * 900.0;
        float wave = sin(along * 0.05 - uTime * 0.9 + n(vec2(along * 0.02, 0.0)) * 6.0) * 0.5 + 0.5;
        float streak = n(vec2(along * 0.25, vUv.y * 6.0 - uTime * 0.6));
        float edge = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        float a = edge * smoothstep(0.35, 0.8, streak * 0.7 + wave * 0.5) * 0.85;
        gl_FragColor = vec4(vec3(0.93, 0.93, 0.9) * uLight, a);
      }`,
  });
  {
    const pos: number[] = [], uv: number[] = [];
    const xs: number[] = [];
    for (let x = -1400; x <= 1300; x += 4) xs.push(x);
    // follow the actual waterline of the terrain
    const edge = xs.map((x) => {
      let z = shoreZ(x) - 40;
      while (z < shoreZ(x) + 40 && landH(x, z) < 0.05) z += 1;
      return z;
    });
    for (let i = 0; i < xs.length - 1; i++) {
      const a = [xs[i], edge[i]], b = [xs[i + 1], edge[i + 1]];
      const u0 = i / xs.length, u1 = (i + 1) / xs.length;
      const q = [[a[0], a[1] - 7, u0, 0], [b[0], b[1] - 7, u1, 0], [b[0], b[1] + 1, u1, 1], [a[0], a[1] - 7, u0, 0], [b[0], b[1] + 1, u1, 1], [a[0], a[1] + 1, u0, 1]];
      q.forEach(([x, z, u, v]) => {
        pos.push(x, 0.06, z);
        uv.push(u, v);
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const foam = new THREE.Mesh(g, foamMat);
    foam.renderOrder = 2;
    scene.add(foam);
  }

  // boulders: the sea wall of the promenade to the right
  {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 0.75 + 0.45 * vnoise(x * 2.1 + 3, z * 2.3 + y * 1.7);
      p.setXYZ(i, x * k, y * k * 0.72, z * k);
    }
    g.computeVertexNormals();
    const count = o.mobile ? 260 : 620;
    const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#7a756c', map: boulderMap, normalMap: boulderNor, roughness: 0.92 }), count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), pp = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const x = 170 + r() * 900;
      const z = shoreZ(x) - 6 + r() * 18;
      pp.set(x, Math.max(landH(x, z), -1.2) + r() * 0.6, z);
      q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6));
      const sz = 1.2 + r() * 2.2;
      im.setMatrixAt(i, m4.compose(pp, q, s.set(sz, sz, sz)));
    }
    im.castShadow = im.receiveShadow = true;
    scene.add(noReflect(im)); // boulders
  }

  /* ---------- vegetation: leaf-card trees, scrub, grass and palms on the headland ---------- */
  {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), e = new THREE.Euler(), c = new THREE.Color(), pp = new THREE.Vector3();
    // keep the lens clear: nothing tall right under the opening shot
    const eye = { x: -249, z: 153 };
    const leafTex = leafClusterTexture(o.aniso, o.mobile ? 256 : 512, 11);
    const leafTex2 = leafClusterTexture(o.aniso, o.mobile ? 256 : 512, 29);
    const leafMat = swayMaterial(leafTex, wind, 0.06, { alphaTest: 0.45, translucency: 0.07 });
    const leafMat2 = swayMaterial(leafTex2, wind, 0.06, { alphaTest: 0.45, translucency: 0.07 });
    // integrated GPUs get fewer leaf cards per crown: the same crowns, far less overdraw
    const crownA = crownGeometry(o.mobile ? 18 : o.lite ? 20 : 30, 3, 0.84), crownB = crownGeometry(o.mobile ? 14 : o.lite ? 16 : 24, 7, 0.78);
    const bushG = crownGeometry(o.mobile ? 8 : o.lite ? 9 : 12, 13, 0.6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3d31', roughness: 0.95 });
    const trunkG = new THREE.CylinderGeometry(0.16, 0.3, 1, 6);
    trunkG.translate(0, 0.5, 0);

    // trees: a main crown and two offset sub-crowns each, so no two silhouettes match
    const nTrees = o.mobile ? 520 : 1500;
    const crownsA = new THREE.InstancedMesh(crownA, leafMat, nTrees * 2);
    const crownsB = new THREE.InstancedMesh(crownB, leafMat2, nTrees);
    const trunks = new THREE.InstancedMesh(trunkG, trunkMat, nTrees);
    let ka = 0, kb = 0, kt = 0;
    for (let i = 0; i < nTrees * 8 && kt < nTrees; i++) {
      const x = -540 + r() * 820, z = -10 + r() * 340;
      const d = z - shoreZ(x);
      if (d < 16 || d > 320) continue;
      const R = 2.8 + r() * 3.0;
      if (Math.hypot(x - eye.x, z - eye.z) < 18 + R * 1.5) continue;
      // trees bunch together into groves, with open scrub between
      if (fbm(x * 0.012 + 4, z * 0.012, 3) < 0.4 && r() < 0.6) continue;
      const g = landH(x, z);
      const H = R * (0.45 + r() * 0.6); // tropical crowns sit low and wide, trunks mostly hidden
      trunks.setMatrixAt(kt, m4.compose(pp.set(x, g - 0.3, z), q.setFromEuler(e.set((r() - 0.5) * 0.12, r() * 6, (r() - 0.5) * 0.12)), s.set(R * 0.32, H + R * 0.3, R * 0.32)));
      const tint = () => c.setHSL(0.19 + r() * 0.07, 0.1 + r() * 0.14, 0.4 + r() * 0.17);
      crownsB.setMatrixAt(kb, m4.compose(pp.set(x, g + H + R * 0.25, z), q.setFromEuler(e.set(0, r() * 6, 0)), s.set(R, R * (0.85 + r() * 0.25), R)));
      crownsB.setColorAt(kb++, tint());
      for (let j = 0; j < 2; j++) {
        const a = r() * Math.PI * 2, rr = R * (0.5 + r() * 0.35), sz = R * (0.6 + r() * 0.25);
        crownsA.setMatrixAt(ka, m4.compose(pp.set(x + Math.cos(a) * rr, g + H + R * (r() * 0.4 - 0.15), z + Math.sin(a) * rr), q.setFromEuler(e.set(0, r() * 6, 0)), s.set(sz, sz, sz)));
        crownsA.setColorAt(ka++, tint());
      }
      kt++;
    }
    crownsA.count = ka;
    crownsB.count = kb;
    trunks.count = kt;
    for (const m of [crownsA, crownsB, trunks]) {
      m.castShadow = m.receiveShadow = true;
      scene.add(noReflect(m));
    }

    // scrub on the cliff lip and between the trees
    {
      const n2 = o.mobile ? 700 : 2000;
      const im = new THREE.InstancedMesh(bushG, leafMat2, n2);
      let k = 0;
      for (let i = 0; i < n2 * 5 && k < n2; i++) {
        const x = -540 + r() * 820, z = -10 + r() * 340;
        const d = z - shoreZ(x);
        if (d < 12 || d > 320) continue;
        if (Math.hypot(x - eye.x, z - eye.z) < 12) continue;
        const sz = 0.8 + r() * 1.8;
        im.setMatrixAt(k, m4.compose(pp.set(x, landH(x, z) + sz * 0.3, z), q.setFromEuler(e.set(0, r() * 6, 0)), s.set(sz * (1.1 + r() * 0.5), sz * 0.8, sz * (1.1 + r() * 0.5))));
        im.setColorAt(k, c.setHSL(0.15 + r() * 0.1, 0.14 + r() * 0.2, 0.44 + r() * 0.2));
        k++;
      }
      im.count = k;
      im.receiveShadow = true; // scrub is too low to throw a shadow worth its cost
      scene.add(noReflect(im));
    }

    // grass: tufts of single blades over the open ground, densest near the lens
    {
      const n3 = o.mobile ? 7000 : o.lite ? 11000 : 30000;
      const grassMat = swayMaterial(grassTexture(o.aniso, 256, 5), wind, 0.16, { alphaTest: 0.4, roughness: 0.9, translucency: 0.05 });
      const im = new THREE.InstancedMesh(tuftGeometry(), grassMat, n3);
      let k = 0;
      for (let i = 0; i < n3 * 4 && k < n3; i++) {
        // half the tufts within ~200 m of the opening shot, the rest over the whole headland
        const near = r() < 0.55;
        const x = near ? eye.x + 60 + (r() - 0.5) * 420 : -540 + r() * 820;
        const z = near ? eye.z - 70 + (r() - 0.5) * 220 : -10 + r() * 340;
        const d = z - shoreZ(x);
        if (d < 14 || d > 320) continue;
        if (fbm(x * 0.03, z * 0.03 + 9, 3) < 0.36) continue; // bare patches
        const w = 0.7 + r() * 0.9, h = 0.45 + r() * 0.6;
        im.setMatrixAt(k, m4.compose(pp.set(x, landH(x, z) - 0.05, z), q.setFromEuler(e.set(0, r() * 6, 0)), s.set(w, h, w)));
        im.setColorAt(k, c.setHSL(0.15 + r() * 0.08, 0.15 + r() * 0.2, 0.6 + r() * 0.25));
        k++;
      }
      im.count = k;
      im.receiveShadow = true;
      scene.add(noReflect(im));
    }

    // coconut palms standing above the canopy, fronds drawn leaflet by leaflet
    {
      const frond = frondGeometry(5.2, 1.7);
      const parts: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 16; k++) {
        const g = frond.clone();
        g.rotateZ(0.55 - (k % 3) * 0.32); // some up, some arching down
        g.rotateY((k / 16) * Math.PI * 2 + (k % 2) * 0.2);
        parts.push(g);
      }
      const crown = mergeGeometries(parts)!;
      const spots: THREE.Vector3[] = [];
      for (let i = 0; i < 1200 && spots.length < (o.mobile ? 50 : 110); i++) {
        const x = -520 + r() * 800, z = 10 + r() * 310;
        const d = z - shoreZ(x);
        if (d < 22 || d > 300) continue;
        if (Math.hypot(x - eye.x, z - eye.z) < 36) continue;
        spots.push(new THREE.Vector3(x, landH(x, z) - 0.3, z));
      }
      const frondMat = swayMaterial(frondTexture(o.aniso), wind, 0.25, { alphaTest: 0.4, translucency: 0.08 });
      const crowns = new THREE.InstancedMesh(crown, frondMat, spots.length);
      const ptrunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.27, 1, 7).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#7a6a58', roughness: 0.95 }), spots.length);
      spots.forEach((t, i) => {
        const h = 10 + r() * 10;
        const lean = (r() - 0.5) * 0.26;
        q.setFromEuler(e.set(lean, r() * 6, lean * 0.7));
        ptrunks.setMatrixAt(i, m4.compose(t, q, s.set(1, h, 1)));
        const top = new THREE.Vector3(0, h, 0).applyQuaternion(q).add(t);
        crowns.setMatrixAt(i, m4.compose(top, new THREE.Quaternion().setFromEuler(e.set(0, r() * 6, 0)), s.setScalar(0.85 + r() * 0.35)));
        crowns.setColorAt(i, c.setHSL(0.19 + r() * 0.05, 0.16, 0.5 + r() * 0.16));
      });
      crowns.castShadow = ptrunks.castShadow = true;
      scene.add(noReflect(crowns), noReflect(ptrunks));
    }
  }
  await yieldMain();

  /* ===================== across the bay: Worli and Lower Parel ===================== */
  const farCurve = new THREE.CatmullRomCurve3(FAR.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  {
    // land behind the far shore
    const shape = new THREE.Shape();
    const pts = farCurve.getSpacedPoints(120);
    shape.moveTo(pts[0].x, -pts[0].z);
    pts.forEach((p) => shape.lineTo(p.x, -p.z));
    shape.lineTo(pts[pts.length - 1].x, 7000);
    shape.lineTo(pts[0].x, 7000);
    const g = new THREE.ShapeGeometry(shape, 1);
    g.rotateX(-Math.PI / 2);
    const land = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#8b867b', roughness: 1 }));
    land.position.y = 1.2;
    scene.add(land);
    // sea wall and promenade along the far shore
    const wall: THREE.BufferGeometry[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = a.distanceTo(b);
      const g2 = boxAt(len + 1, 3.2, 6, 0, 0, 0, Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2);
      g2.translate((a.x + b.x) / 2, 0.4, (a.z + b.z) / 2);
      wall.push(g2.toNonIndexed());
    }
    scene.add(new THREE.Mesh(mergeGeometries(wall)!, new THREE.MeshStandardMaterial({ color: '#b6b0a4', roughness: 0.95 })));
  }
  {
    const batches: Record<number, FacadeBatch> = { 0: new FacadeBatch(), 1: new FacadeBatch(), 2: new FacadeBatch(), 3: new FacadeBatch() };
    const tops = new FacadeBatch();
    let seed = 1;
    const clusters = [
      { x: -650, z: -2350, r: 520, w: 1.0 }, // Lower Parel
      { x: 260, z: -2500, r: 420, w: 0.9 }, // Worli
      { x: -2100, z: -2050, r: 450, w: 0.28 }, // Prabhadevi / Dadar
      { x: 1200, z: -2750, r: 380, w: 0.5 },
    ];
    const towerP = (x: number, z: number) => clusters.reduce((m, c) => Math.max(m, c.w * Math.exp(-(((x - c.x) ** 2 + (z - c.z) ** 2) / (c.r * c.r)))), 0);
    const pts = farCurve.getSpacedPoints(1200);
    const spare = new FacadeBatch(); // whatever would hide the group's towers goes in here and is never shown, so the rest of the skyline stays put
    // Room to breathe (client, Dec 2026: fewer buildings): a tower is left out if it would crowd one already
    // standing, and a few more go by lot. It has its own dice, so the ones that stay do not move.
    const lot = rng(90210), stood: V2[] = [];
    let skip = false;
    const crowded = (x: number, z: number, h: number) => {
      const near = 74 + (h > 120 ? 14 : 0);
      if (lot() < 0.24 || stood.some(([a, b]) => Math.hypot(a - x, b - z) < near)) return true;
      stood.push([x, z]);
      return false;
    };
    const add = (poly: V2[], h: number, style: number, y0 = 0) => {
      const s = seed++, hidden = skip || inTheWay(poly, h), walls = hidden ? spare : batches[style], roofs = hidden ? spare : tops;
      walls.prism(poly, y0, h, s);
      roofs.cap(poly, h, s);
      // roof plant: lift machine rooms and water tanks, as on every Mumbai roof
      const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cz = poly.reduce((a, p) => a + p[1], 0) / poly.length;
      for (let k = 0, nk = 1 + Math.floor(r() * 2.5); k < nk; k++) {
        const bw = 3 + r() * 5, bd = 3 + r() * 4, bh = 2.5 + r() * 2.5;
        const box = rect(cx + (r() - 0.5) * 8, cz + (r() - 0.5) * 8, bw, bd);
        roofs.prism(box, h, h + bh, s);
        roofs.cap(box, h + bh, s);
      }
    };
    const n = o.mobile ? 1300 : 2800;
    for (let i = 0; i < n; i++) {
      const t = r();
      const base = pts[Math.floor(t * (pts.length - 2))];
      const next = pts[Math.floor(t * (pts.length - 2)) + 1];
      const tx = next.x - base.x, tz = next.z - base.z, tl = Math.hypot(tx, tz);
      const inl: V2 = [tz / tl, -tx / tl]; // inland, away from the bay
      const depth = 22 + Math.pow(r(), 2.1) * 1500;
      const x = base.x + inl[0] * depth + (r() - 0.5) * 30, z = base.z + inl[1] * depth + (r() - 0.5) * 30;
      if (Math.abs(x) > 3600) continue;
      const tp = towerP(x, z);
      const roll = r();
      let h: number, style: number, w: number, d: number;
      if (roll < tp * 0.42) {
        h = 80 + r() * (95 + tp * 115);
        style = r() < 0.3 ? FACADE.CURTAIN : r() < 0.7 ? FACADE.RESI : FACADE.OFFICE;
        w = 28 + r() * 16;
        d = 24 + r() * 14;
      } else if (roll < 0.1 + tp * 0.6) {
        h = 45 + r() * 60;
        style = r() < 0.6 ? FACADE.RESI : FACADE.OFFICE;
        w = 22 + r() * 18;
        d = 18 + r() * 14;
      } else {
        h = 9 + r() * 24 + (depth < 80 ? 6 : 0);
        style = r() < 0.6 ? FACADE.RESI : FACADE.OLD;
        w = 18 + r() * 26;
        d = 14 + r() * 18;
      }
      const poly = h > 100 && r() < 0.4 ? chamfer(w, d, 4).map(([px, pz]) => [px + x, pz + z] as V2) : rect(x, z, w, d);
      skip = h > 42 ? crowded(x, z, h) : lot() < 0.3;
      if (h > 60) {
        // towers stand on a car-park and retail podium, and some step back at the crown
        const ph = 9 + r() * 12;
        const pod = rect(x + (r() - 0.5) * 6, z + (r() - 0.5) * 6, w + 10 + r() * 16, d + 8 + r() * 14);
        const ps = seed++;
        const podAt = batches[r() < 0.6 ? FACADE.OFFICE : FACADE.OLD], away = skip || inTheWay(pod, ph);
        (away ? spare : podAt).prism(pod, 0, ph, ps);
        (away ? spare : tops).cap(pod, ph, ps);
        if (r() < 0.4) {
          add(poly, h * 0.88, style, ph - 0.5);
          add(rect(x, z, w * 0.72, d * 0.72), h, style, h * 0.88 - 0.5);
        } else add(poly, h, style, ph - 0.5);
      } else add(poly, h, style);
      if (i % 300 === 299) await yieldMain();
    }
    const mats = [0, 1, 2, 3].map((s) => facadeMaterial(s, shared, { litBias: 0.1 }));
    [0, 1, 2, 3].forEach((s) => {
      if (!batches[s].pos.length) return;
      const m = new THREE.Mesh(batches[s].geometry(), mats[s].mat);
      m.position.y = 1.2;
      scene.add(m);
    });
    const rg = tops.geometry();
    const rm = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: '#a8a296', roughness: 0.95 }));
    rm.position.y = 1.2;
    scene.add(rm);
  }
  const rise = risingTowers(scene, metal);
  // south Bombay in the distance, where the coastal road is heading
  {
    const q2 = rng(400020);
    const far = [new FacadeBatch(), new FacadeBatch(), new FacadeBatch(), new FacadeBatch()], tops = new FacadeBatch();
    for (let i = 0; i < 230; i++) {
      const x = 1750 + q2() * 1900, z = -2700 - q2() * 900 - Math.max(0, x - 2600) * 0.08;
      const peak = Math.exp(-(((x - 2750) / 520) ** 2)), h = 24 + q2() * 60 + peak * q2() * 170, w = 20 + q2() * 18, d = 18 + q2() * 14;
      const poly = rect(x, z, w, d), k = q2() < 0.35 ? FACADE.CURTAIN : q2() < 0.6 ? FACADE.RESI : FACADE.OFFICE;
      far[k].prism(poly, 0, h, 9000 + i);
      tops.cap(poly, h, 9000 + i);
    }
    far.forEach((b, k) => { if (b.pos.length) scene.add(new THREE.Mesh(b.geometry(), facadeMaterial(k, shared, { litBias: 0.1 }).mat)); });
    scene.add(new THREE.Mesh(tops.geometry(), new THREE.MeshStandardMaterial({ color: '#a8a296', roughness: 0.95 })));
  }
  await yieldMain();

  /* ===================== per frame ===================== */
  const state = { night: 0, lamps: 0, built: 1 }; // lamps: how bright the lights burn; built: how far up the group's towers are (0..1); both set by the hero film
  const update = (_dt: number, time: number) => {
    const n = state.night;
    lampHeadMat.emissiveIntensity = Math.max(3.2 * smooth(0.25, 0.75, n), state.lamps * 1.6);
    FLAG.forEach(({ c, m }) => m.color.copy(c).multiplyScalar(Math.max(0.55, state.lamps, 3 * n)));
    poolMat.opacity = 0.16 * smooth(0.35, 0.9, n);
    pylonMat.emissiveIntensity = 0.32 * smooth(0.4, 0.95, n); // the towers are floodlit after dark
    foamMat.uniforms.uTime.value = time;
    foamMat.uniforms.uLight.value = 1 - 0.8 * n;
    wind.value = time;
    rise(state.built);
    if (water?.material?.uniforms?.time) water.material.uniforms.time.value = time;
  };
  /** sun direction, colour and intensity, plus the sky light, so the water is lit like the land */
  const setSun = (dir: THREE.Vector3, color: THREE.Color, intensity = 3, amb?: THREE.Color) => {
    const u = water?.material?.uniforms;
    if (u?.sunDirection) {
      u.sunDirection.value.copy(dir);
      u.sunColor.value.copy(color).multiplyScalar(intensity);
      if (amb && u.uAmb) u.uAmb.value.copy(amb);
    }
  };
  // for the camera rig: points of interest
  const fA = frameAt(pylonS[0], newFrame());
  const poi = {
    pylonA: fA.p.clone().setY(70),
    pylonB: fA.p.clone().setY(70),
    deckAt: (s: number) => {
      const f = frameAt(s, newFrame());
      return { p: f.p.clone().setY(f.y), t: f.t.clone(), n: f.n.clone(), c: f.c };
    },
    pylonS,
    length: L,
  };
  return { state, update, setSun, water, poi };
}
