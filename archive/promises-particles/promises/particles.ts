import * as THREE from 'three';
import { BUILDINGS, type Seg, type Solid } from './buildings';

/**
 * The promises stage: one cloud of particles that is, in turn, each company's building. Particles
 * sit at an even spacing along the drawing's lines, so edges stay crisp. Between two buildings
 * every particle lifts, scatters and settles into its place in the next one, from the ground up.
 */
interface Shape {
  pos: Float32Array;
  w: Float32Array;
  r: number; // radius around the vertical axis
  h: number; // height
}

function sample(segs: Seg[], N: number): Shape {
  const len = segs.map((s) => Math.hypot(s[3] - s[0], s[4] - s[1], s[5] - s[2]));
  const total = len.reduce((a, b) => a + b, 0);
  const step = total / N;
  const pts: { x: number; y: number; z: number; w: number; k: number }[] = [];
  let si = 0, acc = 0;
  for (let k = 0; k < N; k++) {
    const t = (k + 0.5) * step;
    while (si < segs.length - 1 && acc + len[si] < t) acc += len[si++];
    const s = segs[si], u = len[si] ? (t - acc) / len[si] : 0;
    pts.push({ x: s[0] + (s[3] - s[0]) * u, y: s[1] + (s[4] - s[1]) * u, z: s[2] + (s[5] - s[2]) * u, w: s[6], k: Math.random() });
  }
  // order from the ground up, so a building is taken down and put up floor by floor
  pts.sort((a, b) => a.y + a.k * 0.25 - (b.y + b.k * 0.25));
  const pos = new Float32Array(N * 3), w = new Float32Array(N);
  let r = 0, h = 0;
  pts.forEach((p, i) => {
    pos[i * 3] = p.x;
    pos[i * 3 + 1] = p.y;
    pos[i * 3 + 2] = p.z;
    w[i] = p.w;
    if (p.w > 0.55) r = Math.max(r, Math.hypot(p.x, p.z)); // ground marks may run past the frame
    h = Math.max(h, p.y);
  });
  return { pos, w, r, h };
}

/** the invisible masses of one building, as one mesh that only writes depth */
function massGeometry(solids: Solid[]) {
  const pos: number[] = [];
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  for (const { rings, caps } of solids) {
    const n = rings[0].length;
    for (let r = 0; r < rings.length - 1; r++)
      for (let i = 0; i < n; i++) {
        const a = rings[r][i], b = rings[r][(i + 1) % n], c = rings[r + 1][(i + 1) % n], d = rings[r + 1][i];
        tri(a, b, c);
        tri(a, c, d);
      }
    if (caps)
      for (const ring of [rings[0], rings[rings.length - 1]]) {
        const m = [0, 1, 2].map((k) => ring.reduce((s, p) => s + p[k], 0) / n);
        for (let i = 0; i < n; i++) tri(m, ring[i], ring[(i + 1) % n]);
      }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
}

const VERT = /* glsl */ `
  attribute vec3 aFrom;
  attribute vec2 aW;
  attribute float aRnd;
  uniform float uMix, uSize, uPR, uDist, uR, uH;
  varying float vA;
  varying float vFly;
  vec3 hash3(float n) { return fract(sin(vec3(n * 91.3, n * 47.1, n * 13.7)) * 43758.5453) - 0.5; }
  void main() {
    vec3 to = position;
    float d = aRnd * 0.22 + clamp(to.y / uH, 0.0, 1.0) * 0.48;
    float t = smoothstep(d, d + 0.3, uMix);
    float mid = sin(3.14159 * t);
    vec3 p = mix(aFrom, to, t);
    float sw = mid * (aRnd - 0.5) * 1.2;
    p.xz = mat2(cos(sw), -sin(sw), sin(sw), cos(sw)) * p.xz;
    p += hash3(aRnd) * mid * 2.4 + vec3(0.0, mid * 0.9, 0.0);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float w = mix(aW.x, aW.y, t);
    // near edges full strength, the far side of the building softer: depth you can read
    float depth = -mv.z - uDist;
    float fade = 1.0 - 0.4 * smoothstep(-uR, uR, depth);
    vA = clamp(0.2 + w * 0.5, 0.0, 1.0) * fade * (1.0 - mid * 0.35);
    vFly = mid;
    gl_PointSize = uSize * uPR * (0.55 + w * 0.4) * clamp(uDist / -mv.z, 0.85, 1.2);
  }
`;
const FRAG = /* glsl */ `
  varying float vA;
  varying float vFly;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = vA * (1.0 - smoothstep(0.38, 0.5, r));
    if (a < 0.01) discard;
    vec3 ivory = vec3(0.98, 0.98, 0.97);
    vec3 sand = vec3(0.65, 0.83, 0.42);
    gl_FragColor = vec4(mix(ivory, sand, vFly * 0.8), a);
  }
`;

export function initPromises(canvas: HTMLCanvasElement, o: { mobile: boolean; reduced: boolean }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  const pr = Math.min(window.devicePixelRatio, o.mobile ? 2 : 1.75);
  renderer.setPixelRatio(pr);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
  const turn = new THREE.Group();
  scene.add(turn);

  const N = o.mobile ? 60000 : 120000;
  renderer.localClippingEnabled = true;
  const built = BUILDINGS.map((b) => b());
  const shapes = built.map((b) => sample(b.segs, N));
  // each building's masses: depth only, nudged back so lines on a face stay in front of it
  const masses = built.map((b) => {
    const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    const mat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 6, clippingPlanes: [plane] });
    const mesh = new THREE.Mesh(massGeometry(b.solids), mat);
    mesh.renderOrder = -1;
    mesh.visible = false;
    turn.add(mesh);
    return { mesh, plane };
  });

  const geo = new THREE.BufferGeometry();
  const to = new THREE.BufferAttribute(new Float32Array(shapes[0].pos), 3);
  const from = new THREE.BufferAttribute(new Float32Array(shapes[0].pos), 3);
  const w = new Float32Array(N * 2);
  const rnd = new Float32Array(N);
  for (let i = 0; i < N; i++) rnd[i] = Math.random();
  geo.setAttribute('position', to);
  geo.setAttribute('aFrom', from);
  geo.setAttribute('aW', new THREE.BufferAttribute(w, 2));
  geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1));

  const uniforms = {
    uMix: { value: 1 },
    uSize: { value: o.mobile ? 1.9 : 1.75 },
    uPR: { value: pr },
    uDist: { value: 30 },
    uR: { value: 4 },
    uH: { value: 10 },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false });
  const cloud = new THREE.Points(geo, mat);
  cloud.frustumCulled = false;
  turn.add(cloud);

  // the room the building stands in: a floor grid and three walls that fall away into shadow,
  // so the card reads as a real space with depth rather than a flat panel
  scene.fog = new THREE.Fog('#0a1230', 26, 70);
  const room = new THREE.Group();
  scene.add(room);
  {
    const S = 15, step = 1.5;
    const grid = (pts: number[], ax: (a: number, b: number) => number[]) => {
      for (let a = -S; a <= S + 1e-6; a += step) pts.push(...ax(a, -S), ...ax(a, S));
    };
    const floorPts: number[] = [];
    grid(floorPts, (a, b) => [a, 0, b]);
    grid(floorPts, (a, b) => [b, 0, a]);
    const wallPts: number[] = [];
    // back wall (z = -S) and the two side walls, 14 units tall
    const H = 14;
    for (let a = -S; a <= S + 1e-6; a += step) wallPts.push(a, 0, -S, a, H, -S);
    for (let y = 0; y <= H + 1e-6; y += step) wallPts.push(-S, y, -S, S, y, -S);
    for (const x of [-S, S]) {
      for (let z = -S; z <= S + 1e-6; z += step) wallPts.push(x, 0, z, x, H, z);
      for (let y = 0; y <= H + 1e-6; y += step) wallPts.push(x, y, -S, x, y, S);
    }
    const lines = (pts: number[], opacity: number) =>
      new THREE.LineSegments(
        new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)),
        new THREE.LineBasicMaterial({ color: '#c8d3f0', transparent: true, opacity, depthWrite: false, fog: true }),
      );
    room.add(lines(floorPts, 0.24), lines(wallPts, 0.13));
    // the room's corners, a touch brighter so the box reads at a glance
    const S2 = S, cornerPts = [-S2, 0, -S2, S2, 0, -S2, -S2, 0, -S2, -S2, H, -S2, S2, 0, -S2, S2, H, -S2, -S2, 0, -S2, -S2, 0, S2, S2, 0, -S2, S2, 0, S2];
    room.add(lines(cornerPts, 0.4));
    // soft wall and floor tones: lighter where the light falls, darker into the corners
    const shade = (w: number, h: number, c: string, o: number) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, fog: true }));
    const back = shade(2 * S, H, '#22306a', 0.6);
    back.position.set(0, H / 2, -S - 0.01);
    const fl = shade(2 * S, 2 * S, '#16214a', 0.5);
    fl.rotation.x = -Math.PI / 2;
    fl.position.y = -0.01;
    const lw = shade(2 * S, H, '#101a40', 0.6);
    lw.rotation.y = Math.PI / 2;
    lw.position.set(-S - 0.01, H / 2, 0);
    const rw = lw.clone();
    rw.rotation.y = -Math.PI / 2;
    rw.position.x = S + 0.01;
    [back, fl, lw, rw].forEach((m) => (m.renderOrder = -2));
    room.add(back, fl, lw, rw);
  }

  let pair = [-1, -1];
  const setPair = (a: number, b: number) => {
    if (a === pair[0] && b === pair[1]) return;
    pair = [a, b];
    (from.array as Float32Array).set(shapes[a].pos);
    (to.array as Float32Array).set(shapes[b].pos);
    for (let i = 0; i < N; i++) {
      w[i * 2] = shapes[a].w[i];
      w[i * 2 + 1] = shapes[b].w[i];
    }
    from.needsUpdate = to.needsUpdate = true;
    geo.attributes.aW.needsUpdate = true;
  };
  setPair(0, 0);

  /* ---------- state from the page ---------- */
  const st = { a: 0, b: 0, mix: 1, cw: 1, ch: 1, cy: 0 };
  let px = 0, py = 0, spx = 0, spy = 0;
  const onMove = (e: PointerEvent) => {
    px = (e.clientX / innerWidth) * 2 - 1;
    py = (e.clientY / innerHeight) * 2 - 1;
  };
  if (!o.mobile) addEventListener('pointermove', onMove, { passive: true });

  let vw = 1, vh = 1;
  const resize = () => {
    vw = canvas.clientWidth;
    vh = canvas.clientHeight;
    if (!vw || !vh) return;
    renderer.setSize(vw, vh, false);
    camera.aspect = vw / vh;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const EL = 0.2; // camera elevation, radians
  let raf = 0, running = false, last = 0, spin = 0, dist = 30;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;

    setPair(st.a, st.b);
    const m = st.mix;
    uniforms.uMix.value = m;
    const A = shapes[st.a], B = shapes[st.b];
    // the camera lerps from one building's framing to the next with the build-up
    const e = m * m * (3 - 2 * m);
    const r = A.r + (B.r - A.r) * e, h = A.h + (B.h - A.h) * e;
    uniforms.uR.value = r;
    const H = Math.max(A.h, B.h);
    uniforms.uH.value = H;
    // masses follow the particles: the old one is taken away from the ground up as it dissolves,
    // the new one rises with the floors as they land
    masses.forEach((x, i) => (x.mesh.visible = false));
    const mA = masses[st.a], mB = masses[st.b];
    if (st.a === st.b || m >= 1) {
      mB.mesh.visible = true;
      mB.plane.normal.set(0, -1, 0);
      mB.plane.constant = 1e3;
    } else {
      if (m < 0.9) {
        mA.mesh.visible = true;
        mA.plane.normal.set(0, 1, 0);
        mA.plane.constant = -(m / 0.48) * H; // keep above the departed floors
      }
      const done = ((m - 0.52) / 0.48) * H;
      if (done > 0) {
        mB.mesh.visible = true;
        mB.plane.normal.set(0, -1, 0);
        mB.plane.constant = done; // keep below the finished floors
      }
    }

    // fit the building in the card: its height and its turning width, with a margin
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const hEff = h * Math.cos(EL) + 2 * r * Math.sin(EL) * 0.6;
    const fy = (st.ch / vh) * 0.74, fx = (st.cw / vw) * 0.86;
    const want = Math.max(hEff / (fy * 2 * tan), (2 * r) / (fx * 2 * tan * camera.aspect));
    dist += (want - dist) * Math.min(1, dt * 6);
    uniforms.uDist.value = dist;

    if (!o.reduced) spin += dt * 0.07;
    spx += (px - spx) * Math.min(1, dt * 2.5);
    spy += (py - spy) * Math.min(1, dt * 2.5);
    turn.rotation.y = -0.55 + spin + spx * 0.18 + m * 0.4 + st.a * 0.4;
    const el = EL - spy * 0.05;
    // the card can sit off the viewport's centre; shift the view so the building stays in it
    const ty = h * 0.5;
    camera.position.set(0, ty + Math.sin(el) * dist, Math.cos(el) * dist);
    camera.lookAt(0, ty, 0);
    camera.setViewOffset(vw, vh, 0, -st.cy, vw, vh);

    renderer.render(scene, camera);
  };

  return {
    /** a, b: buildings to morph between; mix 0..1; cw, ch: the card's size in px; cy: its offset from the centre */
    set(s: Partial<typeof st>) {
      Object.assign(st, s);
    },
    run(on: boolean) {
      if (on === running) return;
      running = on;
      if (on) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      } else cancelAnimationFrame(raf);
    },
  };
}
