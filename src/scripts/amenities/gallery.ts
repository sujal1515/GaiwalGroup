// Amenities: photographs hung on a curved wall in a dark room, standing on a polished floor that
// reflects them. The active one swings to the front; the rest wrap around the arc. Dragging bends
// the panels with the speed of the move.
import * as THREE from 'three';

export interface GalleryOpts {
  urls: string[];
  names: string[];
  mobile: boolean;
  onChange(i: number): void;
}

const BG = new THREE.Color('#0a1433');
const R = 16; // radius of the curved wall, camera at its centre
const PW = 6.7; // panel size (16:10)
const PH = 4.19;
const FLOOR = -2.55;
const GAP = 0.32; // panel bottom above the floor

const vert = /* glsl */ `
  uniform float uBend;
  uniform float uSkew;
  uniform float uMirror;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float nx = p.x / ${(PW / 2).toFixed(3)};
    p.z -= uBend * nx * nx * 1.6;          // speed bends the panel into a curve
    p.x += uSkew * (uv.y - 0.5) * 0.6;    // and leans it into the move
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const frag = /* glsl */ `
  precision highp float;
  uniform sampler2D uMap;
  uniform float uHasMap;
  uniform float uImgAspect;
  uniform float uShift;     // parallax of the photo inside its frame
  uniform float uDim;       // 0 = front panel, 1 = far
  uniform float uAlpha;
  uniform float uMirror;    // 1 for the reflection
  uniform vec3 uBg;
  varying vec2 vUv;
  float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main() {
    vec2 uv = vUv;
    // cover-fit the photo, slightly zoomed so it can slide inside the frame
    float pa = ${(PW / PH).toFixed(4)};
    vec2 s = vec2(1.0);
    if (uImgAspect > pa) s.x = pa / uImgAspect; else s.y = uImgAspect / pa;
    s *= 0.9;
    vec2 tuv = (uv - 0.5) * s + 0.5;
    tuv.x += uShift * (1.0 - s.x) * 0.5;
    float bias = uMirror > 0.5 ? 3.0 : 0.0;
    vec3 col = uHasMap > 0.5 ? texture2D(uMap, tuv, bias).rgb : vec3(0.12, 0.14, 0.2);
    // depth: far panels lose colour and light
    float g = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col, vec3(g), uDim * 0.45);
    col *= 1.0 - uDim * 0.55;
    // a soft fall-off at the photo's edges, like light on a print
    vec2 c = uv - 0.5;
    col *= 1.0 - dot(c, c) * 0.35;
    // rounded corners
    vec2 px = (uv - 0.5) * vec2(${PW.toFixed(2)}, ${PH.toFixed(2)});
    float d = box(px, vec2(${(PW / 2).toFixed(3)}, ${(PH / 2).toFixed(3)}), 0.06);
    float a = 1.0 - smoothstep(-0.012, 0.012, d);
    if (uMirror > 0.5) {
      // reflection in polished stone: fades with distance from the floor line
      float f = 1.0 - smoothstep(0.0, 0.62, uv.y); // uv.y = 0 is the edge touching the floor
      col = mix(uBg, col, 0.28);
      a *= f * 0.85;
    }
    gl_FragColor = vec4(col, a * uAlpha);
    #include <colorspace_fragment>
  }
`;

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function initGallery(canvas: HTMLCanvasElement, opts: GalleryOpts) {
  const N = opts.urls.length;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, opts.mobile ? 1.5 : 1.75));
  renderer.setClearColor(BG, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);

  // backdrop: a dark room, a little lighter where the wall meets the floor
  const backMat = new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: { uHorizon: { value: 0.42 }, uTop: { value: new THREE.Vector3(0.014, 0.024, 0.075) }, uWall: { value: new THREE.Vector3(0.04, 0.07, 0.19) }, uFloor: { value: new THREE.Vector3(0.008, 0.013, 0.042) } }, // midnight navy, dark enough for the photos to lead
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uHorizon;
      uniform vec3 uTop, uWall, uFloor;
      varying vec2 vUv;
      void main() {
        vec3 top = uTop;
        vec3 wall = uWall;
        vec3 floorC = uFloor;
        float h = vUv.y;
        vec3 c = mix(wall, top, smoothstep(uHorizon, 1.0, h));
        c = mix(floorC, c, smoothstep(uHorizon - 0.004, uHorizon + 0.004, h));
        c += vec3(0.06, 0.07, 0.085) * exp(-pow((h - uHorizon) * 26.0, 2.0)); // the floor line catches light
        vec2 v = vUv - 0.5;
        c *= 1.0 - dot(v, v) * 0.9;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), backMat);
  back.frustumCulled = false;
  back.renderOrder = -10;
  scene.add(back);



  // panels and their reflections
  const geo = new THREE.PlaneGeometry(PW, PH, 48, 1);
  const loader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  type Panel = { mesh: THREE.Mesh; mirror: THREE.Mesh; u: Record<string, THREE.IUniform>; mu: Record<string, THREE.IUniform> };
  const panels: Panel[] = [];
  for (let i = 0; i < N; i++) {
    const u = {
      uMap: { value: null as THREE.Texture | null },
      uHasMap: { value: 0 },
      uImgAspect: { value: 1.6 },
      uShift: { value: 0 },
      uDim: { value: 0 },
      uAlpha: { value: 0 },
      uMirror: { value: 0 },
      uBend: { value: 0 },
      uSkew: { value: 0 },
      uBg: { value: new THREE.Vector3(0.0034, 0.0001, 0.0005) }, // the floor colour, in linear space
    };
    const mu = { ...u, uMirror: { value: 1 } };
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag, transparent: true });
    const mmat = new THREE.ShaderMaterial({ uniforms: mu, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    const mirror = new THREE.Mesh(geo, mmat);
    mirror.renderOrder = -1;
    scene.add(mesh, mirror);
    panels.push({ mesh, mirror, u, mu });
    const arrived = (tex: THREE.Texture) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, maxAniso);
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      const img = tex.image as HTMLImageElement;
      for (const x of [u, mu]) {
        x.uMap.value = tex;
        x.uHasMap.value = 1;
        x.uImgAspect.value = img.width / img.height;
      }
    };
    // a photo that fails to arrive is asked for again, a little later each time
    const fetchPhoto = (n = 0) => loader.load(opts.urls[i], arrived, undefined, () => setTimeout(fetchPhoto, [1000, 3000, 8000][n] ?? 20000, n + 1));
    fetchPhoto();
  }

  // ---------- state ----------
  let p = 0; // continuous position (index)
  let target = 0;
  let vel = 0;
  let current = -1;
  let k = 1; // fit to narrow screens
  let introT = -1; // seconds since the section was first seen
  let active = false;
  let px = 0, py = 0, spx = 0, spy = 0;
  let scrollK = 0;
  let drag: { x: number; p: number; t: number; last: number; v: number } | null = null;
  let idleAt = performance.now();

  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // render the scene a little higher, leaving the lower part of the section for the caption
    camera.setViewOffset(w, h, 0, h * (opts.mobile ? 0.05 : 0.085), w, h);
    camera.updateProjectionMatrix();
    const visW = 2 * R * Math.tan(THREE.MathUtils.degToRad(15)) * camera.aspect;
    k = Math.min(0.8, (0.84 * visW) / PW); // front photo: about 40% of the width on desktop
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const wrap = (x: number) => ((((x + N / 2) % N) + N) % N) - N / 2;

  const go = (i: number) => {
    target = Math.round(i);
    idleAt = performance.now();
  };

  // ---------- input ----------
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, p: target, t: performance.now(), last: e.clientX, v: 0 };
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('is-dragging');
  });
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    px = ((e.clientX - r.left) / r.width) * 2 - 1;
    py = ((e.clientY - r.top) / r.height) * 2 - 1;
    if (!drag) return;
    const w = r.width * (opts.mobile ? 0.7 : 0.36);
    target = drag.p - (e.clientX - drag.x) / w;
    drag.v = (e.clientX - drag.last) / w;
    drag.last = e.clientX;
  });
  const end = (e: PointerEvent) => {
    if (!drag) return;
    const moved = Math.abs(e.clientX - drag.x) > 6;
    // flick: carry the throw, then settle on a panel
    target = Math.round(target - drag.v * 6);
    if (!moved) {
      // a tap on a side panel brings it forward
      const r = canvas.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      if (Math.abs(nx) > 0.45) target = Math.round(p) + Math.sign(nx);
    }
    drag = null;
    idleAt = performance.now();
    canvas.classList.remove('is-dragging');
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return; // vertical wheel keeps scrolling the page
      e.preventDefault();
      target += e.deltaX / 400;
      clearTimeout((canvas as any).__wt);
      (canvas as any).__wt = setTimeout(() => (target = Math.round(target)), 140);
      idleAt = performance.now();
    },
    { passive: false },
  );

  // ---------- frame ----------
  let last = performance.now();
  let raf = 0;
  const lookAt = new THREE.Vector3();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    // a rAF timestamp can be a little older than the performance.now() taken in setActive: never let time run backwards
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    if (introT >= 0) introT += dt;
    const t = now / 1000;

    // autoplay while nobody is touching it
    if (!drag && now - idleAt > 4800 && introT > 2.4) go(Math.round(target) + 1);

    const prev = p;
    p += (target - p) * (1 - Math.exp(-dt * (drag ? 14 : 5.2)));
    vel += ((p - prev) / Math.max(dt, 1e-3) - vel) * Math.min(1, dt * 10);

    const idx = ((Math.round(p) % N) + N) % N;
    if (idx !== current) {
      current = idx;
      opts.onChange(idx);
    }

    // camera: a slow dolly-in on first view, a breathing sway, the pointer leans it
    spx += (px - spx) * Math.min(1, dt * 3);
    spy += (py - spy) * Math.min(1, dt * 3);
    const it = introT < 0 ? 0 : ease(introT / 2.6);
    camera.fov = 30 + (1 - it) * 12 + scrollK * -2.5;
    camera.updateProjectionMatrix();
    camera.position.set(
      Math.sin(t * 0.17) * 0.35 + spx * 0.55,
      0.8 + Math.sin(t * 0.13) * 0.12 - spy * 0.25 + (1 - it) * 2.2,
      (1 - it) * 7 - scrollK * 1.2,
    );
    lookAt.set(spx * 0.4, 0.05 - (1 - it) * 0.8, -R);
    camera.lookAt(lookAt);
    camera.rotateZ((1 - it) * -0.05);

    // the wall
    const bend = THREE.MathUtils.clamp(Math.abs(vel) * 0.09, 0, 0.34);
    const skew = THREE.MathUtils.clamp(-vel * 0.05, -0.25, 0.25);
    for (let i = 0; i < N; i++) {
      const pn = panels[i];
      const x = wrap(i - p);
      const ax = Math.abs(x);
      const s = (1 - smooth(0, 1, ax) * 0.36) * k;
      const ang = x * 0.43 * (0.55 + 0.45 * k);
      const r = R - (1 - Math.min(ax, 1)) * 1.8; // the front panel steps out of the wall
      // assemble from the dark on first view, nearest first
      const iu = introT < 0 ? 0 : ease((introT - 0.25 - ax * 0.16) / 1.5);
      const vis = (1 - smooth(2.1, 2.9, ax)) * iu;
      const y = FLOOR + GAP + (PH * s) / 2;
      const zOff = (1 - iu) * -14;
      const lift = (1 - iu) * -1.2;

      pn.mesh.position.set(Math.sin(ang) * r, y + lift, -Math.cos(ang) * r + zOff);
      pn.mesh.rotation.set((1 - iu) * 0.35, -ang, 0);
      pn.mesh.scale.setScalar(s);
      pn.mirror.position.set(pn.mesh.position.x, 2 * FLOOR - y - lift, pn.mesh.position.z);
      pn.mirror.rotation.set(-(1 - iu) * 0.35, -ang, 0);
      pn.mirror.scale.set(s, -s, s);
      pn.mesh.visible = pn.mirror.visible = vis > 0.001;
      for (const u of [pn.u, pn.mu]) {
        u.uAlpha.value = vis;
        u.uDim.value = smooth(0, 1.6, ax);
        u.uShift.value = THREE.MathUtils.clamp(x * 0.8, -1, 1);
        u.uBend.value = bend + 0.02;
        u.uSkew.value = skew;
      }
    }


    renderer.render(scene, camera);
  };

  const setActive = (on: boolean) => {
    if (on === active) return;
    active = on;
    if (on) {
      if (introT < 0) introT = 0;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    } else cancelAnimationFrame(raf);
  };

  if (import.meta.env.DEV) (window as any).__gal = { scene, camera, panels, renderer, backMat, get introT() { return introT; }, get p() { return p; }, get k() { return k; } };
  return {
    setActive,
    next: () => go(target + 1),
    prev: () => go(target - 1),
    goTo: (i: number) => {
      const cur = ((Math.round(target) % N) + N) % N;
      let d = i - cur;
      if (d > N / 2) d -= N;
      if (d < -N / 2) d += N;
      go(target + d);
    },
    setScroll: (v: number) => (scrollK = v),
    pause: () => (idleAt = performance.now() + 1e9),
    resume: () => (idleAt = performance.now()),
  };
}
