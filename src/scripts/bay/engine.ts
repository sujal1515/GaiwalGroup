// Mumbai's bay at the sea link. Two modes:
// - story: scroll progress (0..1) drives the camera and the time of day, morning to night;
// - hero: the home page's opening scene plays on its own, a loop that starts in the low morning
//   sun over the water and glides across the bay to the Worli skyline (client feedback, Dec 2026).
import * as THREE from 'three';
import { createAtmosphere } from './atmosphere';
import { createPost } from './post';
import { buildBay } from './bay';
import { grimeTexture } from './textures';
import type { SharedUniforms } from './facade';

export const CHAPTERS = 5;

type V3 = [number, number, number];
/**
 * One framed move per chapter. While the chapter's text is on screen the camera travels from
 * `from` to `to` (a slow dolly, crane or orbit); between chapters it glides to the next shot.
 * `shift` is a lens shift (fraction of the frame) that moves the subject away from the text.
 */
type Shot = { from: V3; to: V3; look: V3; lookTo?: V3; fov: number; tod: number; shift: number; exp?: [number, number] };
type Poi = Awaited<ReturnType<typeof buildBay>>['poi'];
/** the shots are placed off the bridge itself, so they stay true if its line changes */
function makeShots(poi: Poi): Shot[] {
  const B = poi.pylonB;
  return [
    // 0 morning: from the headland, the bridge sweeping across the bay (the reference footage)
    { from: [-262, 70, 160], to: [-236, 71, 146], look: [190, 0, -560], lookTo: [205, 0, -575], fov: 46, tod: 0.12, shift: 0.14 },
    // 1 at the waterline: skimming the bay beside the deck, the towers and the city mirrored in the water
    { from: [672, 7, -330], to: [646, 10, -420], look: [598, 44, -800], lookTo: [598, 56, -800], fov: 36, tod: 0.2, shift: -0.14 },
    // 2 the engineering: a drone climbing beside the tower, the stays fanning overhead
    { from: [628, 20, -652], to: [618, 34, -700], look: [595, 96, -800], lookTo: [595, 142, -800], fov: 52, tod: 0.34, shift: 0.15 },
    // 3 across the bay: over the second tower's tip, out over the water toward the city
    { from: [B.x + 70, 176, B.z + 140], to: [B.x + 10, 158, B.z - 40], look: [-150, 60, -2400], lookTo: [-210, 70, -2420], fov: 38, tod: 0.48, shift: -0.15 },
    // 4 the city: low over the Worli sea face, rising toward the towers in the late light
    { from: [280, 16, -1600], to: [130, 66, -1870], look: [-250, 96, -2420], lookTo: [-300, 128, -2450], fov: 40, tod: 0.66, shift: 0 },
  ];
}

/** the hero loop: sunlight on the water first, then across the bay to the city, all in morning light */
// `exp` is the camera's own exposure at each end of a shot, as a lens would adapt: stopped down against
// the sun, opened up once it is behind, and down again for the pale, sunlit towers.
function makeHeroShots(poi: Poi): Shot[] {
  const B = poi.pylonB;
  return [
    // 0 sunrise: low over the water south of the bridge, the first tower against the rising sun
    { from: [395, 12, -1215], to: [440, 15, -1130], look: [640, 70, -700], lookTo: [636, 76, -700], fov: 44, tod: 0.03, exp: [0.5, 0.52], shift: 0 },
    // 1 the sea link: from the headland, the bridge sweeping across the bay toward the city
    { from: [-262, 70, 160], to: [-236, 71, 146], look: [190, 0, -560], lookTo: [205, 0, -575], fov: 46, tod: 0.06, exp: [1.7, 1.62], shift: 0 },
    // 2 across the water: over the second tower's tip, out over the bay toward the city
    { from: [B.x + 70, 176, B.z + 140], to: [B.x + 10, 158, B.z - 40], look: [-150, 60, -2400], lookTo: [-210, 70, -2420], fov: 38, tod: 0.085, exp: [1.34, 1.16], shift: 0 },
    // 3 the Worli skyline: low over the sea face, rising toward the towers
    { from: [280, 16, -1600], to: [130, 66, -1870], look: [-250, 96, -2420], lookTo: [-300, 128, -2450], fov: 40, tod: 0.11, exp: [0.98, 0.94], shift: 0 },
  ];
}

const DAWN = new THREE.Color(1, 0.8, 0.56);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ramp = (x: number, a: number, b: number) => clamp01((x - a) / (b - a));
const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

export type StoryHandle = {
  setProgress: (p: number) => void;
  setPointer: (x: number, y: number) => void;
  setActive: (on: boolean) => void;
  ready: Promise<void>;
};

export async function initStory(
  canvas: HTMLCanvasElement,
  opts: { mobile: boolean; onReady?: () => void; hero?: { length: number } },
) {
  // pick a tier from the actual GPU, read from a throwaway context before the real one is made
  const gpu = (() => {
    const g = document.createElement('canvas').getContext('webgl');
    const dbg = g?.getExtension('WEBGL_debug_renderer_info');
    const name = String(dbg ? g!.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '');
    g?.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  })();
  const strongGpu = /nvidia|geforce|rtx|quadro|radeon (rx|pro)|apple m[1-9]|apple gpu/i.test(gpu) && !/intel/i.test(gpu);
  const quality: 'high' | 'medium' | 'low' = opts.mobile ? 'low' : strongGpu ? 'high' : 'medium';
  // Integrated graphics and phones draw straight to the screen with the hardware's own edge smoothing
  // (MSAA): measured on Intel UHD, the off-screen high-range buffer and its passes halved the frame
  // rate (58 -> 32 fps) and FXAA softened every edge. Strong GPUs keep the full pipeline.
  const direct = quality !== 'high';
  const aaOff = import.meta.env.DEV && location.search.includes('aa=0'); // dev: compare without MSAA
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: direct && !aaOff, powerPreference: 'high-performance', stencil: false });
  // render at the screen's own resolution (up to 1.5x): the scene is limited by draw work, not pixels,
  // and anything less is upscaled and looks soft
  let pixelRatio = Math.min(window.devicePixelRatio, 1.5);
  const minRatio = Math.min(window.devicePixelRatio, 1);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // r187 folds the soft variant into this one
  // shadows are redrawn only when the light, the framing or the building changes
  renderer.shadowMap.autoUpdate = false;
  let shadowKey = '', shadowAt = 0;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.8, 40000);

  const shared: SharedUniforms = {
    uNight: { value: 0 },
    uDay: { value: 1 },
    uTime: { value: 0 },
    uGrime: { value: grimeTexture(aniso, opts.mobile ? 256 : 512) },
    uConcreteN: { value: new THREE.Texture() },
  };
  await yieldMain();

  const atmo = createAtmosphere(scene, renderer, { shadowSize: quality === 'high' || opts.hero ? 4096 : 2048, mobile: opts.mobile, azOffset: 42, envStep: opts.hero ? 0 : 0.012 }); // sun over the camera's shoulder, front-lighting the skyline as in the footage
  const world = await buildBay(scene, shared, { aniso, mobile: opts.mobile, water: opts.mobile ? 'simple' : 'mirror', mirrorRes: quality === 'high' || opts.hero ? 1024 : 512, mirrorEvery: quality === 'high' || opts.hero ? 1 : 2, lite: quality !== 'high', sunDir: atmo.sunDir });
  const SHOTS = opts.hero ? makeHeroShots(world.poi) : makeShots(world.poi);
  const post = direct ? null : createPost(renderer, scene, camera, quality);
  const draw = (dt: number) => (post ? post.composer.render(dt) : renderer.render(scene, camera));
  await yieldMain();

  /* ---------- camera path ---------- */
  // key points: each shot contributes its start and end, so the path is from0, to0, from1, to1, ...
  const keys = SHOTS.flatMap((s) => [
    { pos: s.from, look: s.look, fov: s.fov, tod: s.tod, shift: s.shift, exp: s.exp?.[0] ?? 1 },
    { pos: s.to, look: s.lookTo ?? s.look, fov: s.fov, tod: s.tod, shift: s.shift, exp: s.exp?.[1] ?? 1 },
  ]);
  const K = keys.length;
  const posCurve = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k.pos)), false, 'centripetal');
  const lookCurve = new THREE.CatmullRomCurve3(keys.map((k) => new THREE.Vector3(...k.look)), false, 'centripetal');
  const N = SHOTS.length;
  const HOLD = 0.2; // share of each chapter-to-chapter span spent on the chapter's own move
  /** story progress -> index along the key points (fractional) */
  const keyIndex = (p: number) => {
    const x = clamp01(p) * N - 0.5; // chapter centres sit on whole numbers
    const i = Math.floor(x);
    const f = x - i;
    let idx: number;
    if (f < HOLD) idx = 2 * i + (f + HOLD) / (2 * HOLD); // second half of chapter i's move
    else if (f > 1 - HOLD) idx = 2 * (i + 1) + (f - (1 - HOLD)) / (2 * HOLD); // first half of the next
    else idx = 2 * i + 1 + smooth(ramp(f, HOLD, 1 - HOLD)); // the glide between shots
    return Math.min(K - 1, Math.max(0, idx));
  };
  /**
   * hero: film time 0..1 -> index along the key points, at an even pace. Long stretches get more of
   * the time and short ones less, joined by a smooth monotone curve, so the camera never parks on a shot.
   */
  const pace = (() => {
    const w = keys.slice(1).map((k, i) => {
      const a = keys[i];
      return Math.hypot(k.pos[0] - a.pos[0], k.pos[1] - a.pos[1], k.pos[2] - a.pos[2]) ** 0.75;
    });
    const sum = w.reduce((a, b) => a + b, 0);
    const q = [0];
    w.forEach((v) => q.push(q[q.length - 1] + v / sum));
    const d = w.map((v) => sum / v); // slope of each stretch; harmonic means at the joins keep it monotone
    const m = q.map((_, i) => (i === 0 ? d[0] : i === K - 1 ? d[K - 2] : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
    return (x: number) => {
      x = clamp01(x);
      let i = 0;
      while (i < K - 2 && x > q[i + 1]) i++;
      const h = q[i + 1] - q[i], t = (x - q[i]) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * i + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * (i + 1) + (t3 - t2) * h * m[i + 1];
    };
  })();
  const lerpKey = (key: 'fov' | 'tod' | 'shift' | 'exp', idx: number) => {
    const i = Math.min(K - 2, Math.floor(idx));
    return keys[i][key] + (keys[i + 1][key] - keys[i][key]) * (idx - i);
  };

  let target = 0, prog = 0, active = true, filmAt = 0;
  const pointer = new THREE.Vector2(), pointerS = new THREE.Vector2();
  const camPos = new THREE.Vector3(), look = new THREE.Vector3(), focus = new THREE.Vector3(), tmpV = new THREE.Vector3();
  const sunColor = new THREE.Color(), ambColor = new THREE.Color();

  /* ---------- story sequencing from progress ---------- */
  const sequence = (_p: number) => {};

  /* ---------- sizing ---------- */
  let width = 0, height = 0;
  const resize = () => {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    post?.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  // compile every shader before the first frame so nothing hitches mid-scroll
  world.update(0, 0);
  atmo.update(0, focus, 0);
  camera.position.set(...SHOTS[0].from);
  camera.lookAt(...SHOTS[0].look);
  try {
    await renderer.compileAsync(scene, camera);
  } catch {
    /* compiles on first render instead */
  }
  await yieldMain();
  sequence(0);

  /* ---------- adaptive quality ---------- */
  let frames = 0, acc = 0, settled = false, warm = 0;
  const adapt = (ms: number) => {
    if (settled) return;
    // ignore the first ~2 s: textures upload and shaders finish compiling then
    if (warm < 2000) {
      warm += ms;
      return;
    }
    frames++;
    acc += ms;
    if (frames < 50) return;
    const avg = acc / frames;
    frames = 0;
    acc = 0;
    if (avg > 21 && pixelRatio > minRatio + 0.01) {
      post?.setAO(false);
      pixelRatio = Math.max(minRatio, pixelRatio - 0.125);
      resize();
    } else settled = true;
  };

  /* ---------- loop ---------- */
  // hero film: seconds -> 0..1 along the journey. It gathers speed from the still opening frame, holds an
  // even pace, and eases as the last frames dissolve back into the first.
  const filmPos = (() => {
    const L = opts.hero?.length ?? 1, n = 2000, table = [0];
    for (let i = 1; i <= n; i++) {
      const t = (i / n) * L;
      table.push(table[i - 1] + (0.04 + 0.96 * smooth(ramp(t, 0, 2.2))) * (1 - 0.6 * smooth(ramp(t, L - 2.4, L))));
    }
    return (t: number) => {
      const x = clamp01(t / L) * n, i = Math.min(n - 1, Math.floor(x));
      return (table[i] + (table[i + 1] - table[i]) * (x - i)) / table[n];
    };
  })();
  const clock = new THREE.Clock();
  let raf = 0, firstFrame = true, last = performance.now();
  const frame = () => {
    if (!opts.hero) raf = requestAnimationFrame(frame); // the film is stepped by hand (renderFilm)
    if (!active) return;
    // dev only: hold a hand-placed camera to frame shots
    if (import.meta.env.DEV && (window as any).__freeze) {
      const fz = (window as any).__freeze;
      camera.position.set(...(fz.pos as V3));
      camera.lookAt(...(fz.look as V3));
      camera.fov = fz.fov ?? 40;
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      const pr = atmo.update(fz.tod ?? 0.3, focus.set(fz.pos[0], 0, fz.pos[2]), clock.getElapsedTime());
      sunColor.set(pr.sun);
      ambColor.copy(atmo.hemi.color).multiplyScalar(atmo.hemi.intensity * 1.4);
      world.setSun(atmo.sunDir, sunColor, atmo.sun.intensity, ambColor);
      world.update(0.016, clock.getElapsedTime());
      if (!fz.steadyShadow) renderer.shadowMap.needsUpdate = true;
      draw(0.016);
      return;
    }
    const now = performance.now();
    const ms = now - last;
    last = now;
    const dt = opts.hero ? 1 / 60 : Math.min(clock.getDelta(), 0.05);
    const time = opts.hero ? 40 + filmAt : clock.elapsedTime;
    shared.uTime.value = time;

    let heroIdx = 0;
    if (opts.hero) {
      heroIdx = pace(filmPos(filmAt));
    } else prog += (target - prog) * (1 - Math.exp(-dt * 3.4));
    const idx = opts.hero ? heroIdx : keyIndex(prog);
    const u = idx / (K - 1);
    posCurve.getPoint(u, camPos);
    lookCurve.getPoint(u, look);
    // keep the shadow map around the part of the scene nearest the lens (from the steady path, not the sway)
    focus.copy(look).sub(camPos).setY(0).normalize().multiplyScalar(Math.min(camPos.distanceTo(look) * 0.35, 220)).add(camPos).setY(0);
    // portrait screens see less sideways: open the lens up a little
    const portrait = width < height;
    camera.fov = lerpKey('fov', idx) * (portrait ? 1.35 : 1);
    // cursor parallax and a very slight handheld float
    pointerS.lerp(pointer, 1 - Math.exp(-dt * 2.5));
    const dist = camPos.distanceTo(look);
    const sway = Math.min(dist * 0.008, 6);
    camPos.x += pointerS.x * sway * 1.6 + Math.sin(time * 0.21) * sway * 0.12;
    camPos.y += -pointerS.y * sway * 0.7 + Math.sin(time * 0.29 + 1.3) * sway * 0.08;
    camera.position.copy(camPos);
    camera.lookAt(look);
    // lens shift: frame the subject away from the chapter text (centred on phones, where text sits below)
    const shift = portrait || width < 900 ? 0 : lerpKey('shift', idx);
    if (width && height) camera.setViewOffset(width, height, -shift * width, 0, width, height);
    camera.updateProjectionMatrix();

    sequence(prog);
    const tod = lerpKey('tod', idx);
    const preset = atmo.update(tod, focus, time);
    // early light: a low golden sun over a dim blue fill, or the pale towers burn out to chalk
    if (opts.hero) {
      atmo.sun.intensity *= 1.05;
      atmo.hemi.intensity *= 0.6;
      scene.environmentIntensity *= 0.55; // less flat sky light, so the sun models the towers
      atmo.sun.color.multiply(DAWN); // golden, against the blue of the sky's own light
    }
    renderer.toneMappingExposure = preset.exposure * lerpKey('exp', Math.floor(idx) + smooth(ramp(idx % 1, 0.2, 0.7))); // eased, and held until the sun has left the frame
    shared.uNight.value = preset.night;
    shared.uDay.value = preset.day;
    world.state.night = preset.night;
    sunColor.set(preset.sun);
    ambColor.copy(atmo.hemi.color).multiplyScalar(atmo.hemi.intensity * 1.4 + scene.environmentIntensity * 0.4);
    world.setSun(atmo.sunDir, sunColor, atmo.sun.intensity, ambColor);
    world.update(dt, time);
    // re-rendering the sun's shadow map is the most expensive thing in a frame: redraw it only when
    // the light or the framed area has really moved, and never more than a few times a second
    const key = [Math.round(tod * 60), Math.round(focus.x / 40), Math.round(focus.z / 40)].join();
    if (opts.hero) renderer.shadowMap.needsUpdate = true;
    else if (key !== shadowKey && (now - shadowAt > 260 || !shadowKey)) {
      shadowKey = key;
      shadowAt = now;
      renderer.shadowMap.needsUpdate = true;
    }

    if (post) {
      post.bloom.strength = preset.bloom;
      post.finish.uniforms.uTime.value = time;
      post.finish.uniforms.uWarm.value = THREE.MathUtils.smoothstep(tod, 0.55, 0.75) * (1 - THREE.MathUtils.smoothstep(tod, 0.82, 0.92));
    }
    draw(dt);
    if (!opts.hero) adapt(ms);
    if (firstFrame) {
      firstFrame = false;
      opts.onReady?.();
    }
  };
  frame();
  if (import.meta.env.DEV) (window as any).__storyDebug = { renderer, scene, camera, post, world, atmo, quality, gpu };

  const handle: StoryHandle = {
    setProgress: (p) => (target = clamp01(p)),
    setPointer: (x, y) => pointer.set(x, y),
    setActive: (on) => {
      if (on && !active) {
        clock.getDelta();
        last = performance.now();
      }
      active = on;
    },
    ready: Promise.resolve(),
  };
  // the hero film, one frame at a time: seconds in (may be negative: the opening, held), a JPEG out
  (handle as any).renderFilm = async (t: number, w: number, h: number) => {
    if (canvas.clientWidth !== w || canvas.clientHeight !== h) canvas.style.cssText = `position:fixed;left:0;top:0;width:${w}px;height:${h}px;max-width:none`;
    if (pixelRatio !== 1 || width !== w || height !== h) { pixelRatio = 1; resize(); }
    filmAt = t;
    frame();
    return new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.97));
  };
  // when the camera reaches each of the four places, in seconds (halfway along each glide)
  (handle as any).filmCuts = () => [1.5, 3.5, 5.5].map((k) => {
    let t = 0;
    while (pace(filmPos(t)) < k) t += 0.02;
    return Math.round(t * 100) / 100;
  });
  // start exactly where the page already is (e.g. after a reload mid-story)
  (handle as any).jump = (p: number) => {
    target = prog = clamp01(p);
  };
  void raf;
  return handle;
}

function yieldMain() {
  return (globalThis as any).scheduler?.yield ? (globalThis as any).scheduler.yield() : new Promise((r) => setTimeout(r, 0));
}
