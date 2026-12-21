// Hero: a skyline of original buildings that glides past without stopping. Right of the render line
// the buildings are drawings (ink on paper); as they cross it they become real, skinned with
// photo-scanned materials and lit by a real sky. The camera keeps changing its angle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BUILDINGS, Kit, tree, palm, type MatKey } from './buildings';

type Opts = { mobile: boolean; split: number; onReady?: () => void; onSplit?: (px: number) => void };

const INK = '#1b2346'; // navy drafting ink
const PAPER = '#f4f5f0';

// metres per texture tile; colour; roughness; metalness
const SKINS: Partial<Record<MatKey, { tex?: string; scale?: number; color?: string; rough?: number; metal?: number; normal?: number }>> = {
  stucco: { tex: 'white_stucco', scale: 3, color: '#f4f1ea', rough: 0.88, normal: 0.6 },
  paint: { tex: 'white_stucco', scale: 3, rough: 0.85, normal: 0.6 },
  paint2: { tex: 'white_stucco', scale: 3, rough: 0.85, normal: 0.6 },
  cladding: { tex: 'exterior_wall_cladding', scale: 3.2, color: '#e9e6e0', rough: 0.7, normal: 0.8 },
  sandstone: { tex: 'white_sandstone_blocks_02', scale: 3.5, rough: 0.8, normal: 0.9 },
  tiles: { tex: 'rectangular_facade_tiles', scale: 2.4, rough: 0.55, normal: 0.8 },
  brick: { tex: 'red_brick_03', scale: 2.2, rough: 0.9, normal: 1 },
  cedar: { tex: 'japanese_cedar_planks', scale: 2.2, color: '#9c8a78', rough: 0.7, normal: 0.6 },
  concrete: { tex: 'concrete_wall_008', scale: 3.5, color: '#c9cacb', rough: 0.9, normal: 0.8 },
  marble: { tex: 'marble_01', scale: 2.5, rough: 0.22, normal: 0.3 },
  planter: { tex: 'concrete_wall_008', scale: 2, color: '#8d8a84', rough: 0.9 },
  glass: { color: '#8a9aa3', rough: 0.04, metal: 1 },
  glassDark: { color: '#33424c', rough: 0.06, metal: 1 },
  bronze: { color: '#5b4c3e', rough: 0.42, metal: 0.85 },
  metal: { color: '#3a3d40', rough: 0.4, metal: 0.85 },
  leaf: { color: '#55703a', rough: 0.85 },
  trunk: { color: '#6a5a4a', rough: 0.9 },
};

export async function initSkyline(canvas: HTMLCanvasElement, opts: Opts) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
  // integrated graphics get the same picture at a lower resolution and lighter shadows
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '');
  const strong = /nvidia|geforce|rtx|quadro|radeon (rx|pro)|apple m[1-9]|apple gpu/i.test(gpu) && !/intel/i.test(gpu);
  const dpr = Math.min(window.devicePixelRatio, opts.mobile ? 1.25 : strong ? 1.75 : 1);
  renderer.setPixelRatio(dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // filmic response: deeper shadows and soft highlights, the way a camera sees a city
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(PAPER);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 4000);
  scene.fog = new THREE.Fog('#ccd7e0', 520, 2200);

  /* ---------- the render line (screen space, device pixels) ---------- */
  const split = { value: 0 };
  const clip = (mat: THREE.Material, side: 1 | -1) => {
    // side 1: keep pixels left of the line (built); side -1: keep pixels right of it (drawn)
    mat.onBeforeCompile = (s) => {
      s.uniforms.uSplit = split;
      s.fragmentShader = 'uniform float uSplit;\n' + s.fragmentShader.replace('void main() {', `void main() {\n  if ((gl_FragCoord.x - uSplit) * ${side.toFixed(1)} > 0.0) discard;`);
    };
    mat.customProgramCacheKey = () => 'clip' + side;
    return mat;
  };

  /* ---------- environment: studio light at once, the real sky when it arrives ---------- */
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  if (!opts.mobile)
    new HDRLoader().load('/tex/sky_1k.hdr', (hdr) => {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = pmrem.fromEquirectangular(hdr).texture;
      scene.environmentIntensity = 0.85;
      hdr.dispose();
    });

  const sun = new THREE.DirectionalLight('#fff1de', 3.0);
  sun.position.set(-230, 170, 210);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(strong ? 4096 : 2048);
  if (!strong) renderer.shadowMap.type = THREE.PCFShadowMap;
  Object.assign(sun.shadow.camera, { left: -260, right: 260, top: 200, bottom: -60, near: 10, far: 900 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight('#dfe9f5', '#b9ab95', 0.55));


  /* ---------- materials ---------- */
  const loader = new THREE.TextureLoader();
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const texCache = new Map<string, THREE.Texture>();
  const tex = (name: string, srgb: boolean) => {
    if (texCache.has(name)) return texCache.get(name)!;
    const t = loader.load(`/tex/${name}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(name, t);
    return t;
  };
  const matCache = new Map<string, THREE.Material>();
  const realMat = (key: MatKey, tint?: string) => {
    const id = key + (tint || '');
    if (matCache.has(id)) return matCache.get(id)!;
    const s = SKINS[key] || {};
    let m: THREE.Material;
    if (key === 'railing') {
      m = new THREE.MeshStandardMaterial({ color: '#cfe2ea', roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
    } else {
      const p: THREE.MeshStandardMaterialParameters = { color: tint || s.color || '#ffffff', roughness: s.rough ?? 0.7, metalness: s.metal ?? 0 };
      if (s.tex) {
        p.map = tex(`${s.tex}_diff`, true);
        p.normalMap = tex(`${s.tex}_nor`, false);
        p.normalScale = new THREE.Vector2(s.normal ?? 1, s.normal ?? 1);
      }
      if (key === 'glass' || key === 'glassDark') p.envMapIntensity = 1.6;
      m = new THREE.MeshStandardMaterial(p);
    }
    groundShade(m, key === 'glass' || key === 'glassDark');
    matCache.set(id, m);
    return m;
  };
  /** built side only, plus the soft darkening every real facade has near the street */
  function groundShade(m: THREE.Material, glass = false) {
    m.onBeforeCompile = (s) => {
      s.uniforms.uSplit = split;
      s.vertexShader = 'varying vec3 vWP;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      let f =
        'uniform float uSplit;\nvarying vec3 vWP;\nfloat paneHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\n' +
        s.fragmentShader
          .replace('void main() {', 'void main() {\n  if (gl_FragCoord.x > uSplit) discard;')
          .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(0.2, 9.0, vWP.y));');
      if (glass)
        // each 1.5 m x 3.4 m pane is set very slightly differently, so reflections break up pane by pane;
        // a thin dark joint frames every pane
        f = f.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
  vec2 pc = vec2((vWP.x + vWP.z) / 1.5, vWP.y / 3.4);
  float ph = paneHash(floor(pc));
  roughnessFactor = clamp(roughnessFactor + (ph - 0.5) * 0.07, 0.02, 0.2);
  diffuseColor.rgb *= 0.82 + 0.36 * ph;
  vec2 jf = abs(fract(pc) - 0.5);
  float joint = smoothstep(0.47, 0.49, max(jf.x * 1.0, jf.y));
  diffuseColor.rgb *= 1.0 - joint * 0.55;`,
        );
      s.fragmentShader = f;
    };
    m.customProgramCacheKey = () => (glass ? 'realGlass' : 'real');
  }
  const paperMat = clip(new THREE.MeshBasicMaterial({ color: PAPER, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), -1);
  const inkMat = clip(new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.82, fog: false, toneMapped: false }), -1);
  const inkSoft = clip(new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.35, fog: false, toneMapped: false }), -1);

  /** world-scale box-projected UVs so every texture keeps its real size */
  const boxUV = (g: THREE.BufferGeometry, s: number) => {
    const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      let u: number, w: number;
      if (ay >= ax && ay >= az) (u = p.getX(i)), (w = p.getZ(i));
      else if (ax >= az) (u = p.getZ(i)), (w = p.getY(i));
      else (u = p.getX(i)), (w = p.getY(i));
      uv[i * 2] = u / s;
      uv[i * 2 + 1] = w / s;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  };

  /* ---------- drawing annotations: what makes the drawn side a real set of drawings ---------- */
  const inkDash = clip(new THREE.LineDashedMaterial({ color: INK, dashSize: 3.2, gapSize: 1.1, transparent: true, opacity: 0.5, fog: false, toneMapped: false }), -1);
  const labelMat = (canvas: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = aniso;
    return clip(new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, toneMapped: false }), -1);
  };
  const MONO = '"Manrope", "Helvetica Neue", Arial, sans-serif';
  /** a text tag in metres; anchor 0 = left, 0.5 = centre, 1 = right */
  const tag = (text: string, h: number, anchor = 0, bubble = false) => {
    const c = document.createElement('canvas');
    const x = c.getContext('2d')!;
    const px = 64;
    x.font = `400 ${px * 0.62}px ${MONO}`;
    const w = Math.ceil(bubble ? px : x.measureText(text).width + 8);
    c.width = w;
    c.height = px;
    x.font = `400 ${px * 0.62}px ${MONO}`;
    x.fillStyle = INK;
    x.strokeStyle = INK;
    x.textBaseline = 'middle';
    if (bubble) {
      x.lineWidth = 2.5;
      x.beginPath();
      x.arc(px / 2, px / 2, px / 2 - 3, 0, Math.PI * 2);
      x.stroke();
      x.font = `400 ${px * 0.4}px ${MONO}`;
      x.textAlign = 'center';
      x.fillText(text, px / 2, px / 2 + 1);
    } else x.fillText(text, 4, px / 2 + 2);
    const g = new THREE.PlaneGeometry((h * w) / px, h);
    g.translate(((0.5 - anchor) * h * w) / px, 0, 0);
    return new THREE.Mesh(g, labelMat(c));
  };
  const annotate = (b: THREE.Box3, code: string) => {
    const a = new THREE.Group();
    const H = b.max.y, z = b.max.z + 0.6, cx = (b.min.x + b.max.x) / 2, dx = b.min.x - 5;
    const p: number[] = [];
    const L = (x1: number, y1: number, x2: number, y2: number) => p.push(x1, y1, z, x2, y2, z);
    // vertical dimension with extension lines, slash terminators and a tick every three floors
    L(dx, 0, dx, H);
    L(dx - 1.6, 0, b.min.x - 0.8, 0);
    L(dx - 1.6, H, b.min.x - 0.8, H);
    [0, H].forEach((y) => L(dx - 0.9, y - 0.9, dx + 0.9, y + 0.9));
    for (let y = 9.9; y < H - 2; y += 9.9) L(dx - 0.6, y, dx + 0.6, y);
    // construction lines that run past the corners, as a hand drawing does
    L(b.min.x, -2.4, b.min.x, H + 4.5);
    L(b.max.x, -2.4, b.max.x, H + 4.5);
    L(b.min.x - 3.2, H, b.max.x + 3.2, H);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    a.add(new THREE.LineSegments(g, inkSoft));
    // centre line (chain-dashed) up to the grid bubble
    const cg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(cx, -3, z), new THREE.Vector3(cx, H + 9.5, z)]);
    const cl = new THREE.Line(cg, inkDash);
    cl.computeLineDistances();
    a.add(cl);
    const bub = tag(code, 4.6, 0.5, true);
    bub.position.set(cx, H + 12, z);
    const lvl = tag(`+${H.toFixed(2)}`, 2.3, 1);
    lvl.position.set(dx - 1.2, H + 1.8, z);
    const zero = tag('±0.00', 2.3, 1);
    zero.position.set(dx - 1.2, 1.6, z);
    a.add(bub, lvl, zero);
    a.userData.annot = true;
    return a;
  };

  /* soft contact shadow under every building: the cue that makes a model sit on the ground */
  const contactTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d')!;
    x.shadowColor = 'rgba(0,0,0,1)';
    x.shadowBlur = 22;
    x.shadowOffsetX = 400;
    x.fillRect(28 - 400, 28, 72, 72);
    return new THREE.CanvasTexture(c);
  })();
  const contactMat = clip(new THREE.MeshBasicMaterial({ map: contactTex, color: '#000', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 1);
  const contact = (b: THREE.Box3) => {
    const w = b.max.x - b.min.x, d = b.max.z - b.min.z;
    const g = new THREE.PlaneGeometry(w * 1.45 + 6, d * 1.45 + 6);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, contactMat);
    m.position.set((b.min.x + b.max.x) / 2, 0.16, (b.min.z + b.max.z) / 2);
    m.renderOrder = 1;
    return m;
  };

  /* ---------- build the row ---------- */
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  type Slot = { group: THREE.Group; width: number };
  const slots: Slot[] = [];
  const row = new THREE.Group();
  scene.add(row);
  const order = opts.mobile ? [0, 1, 3, 4, 8, 9, 6] : BUILDINGS.map((_, i) => i);
  for (const i of order) {
    const def = BUILDINGS[i];
    const k = new Kit();
    def.build(k, rnd);
    // street trees and palms in the gap after each building
    const gap = 9;
    const tx = def.width / 2 + gap / 2;
    if (i % 3 === 1) palm(k, tx, 9, 9 + rnd() * 3);
    else tree(k, tx, 8 + rnd() * 3, 6 + rnd() * 2.5, 0, rnd);
    if (i % 2 === 0) tree(k, -def.width / 2 + 2, 12, 5 + rnd() * 2, 0, rnd);
    const group = new THREE.Group();
    const all: THREE.BufferGeometry[] = [];
    k.parts.forEach((geos, key) => {
      const merged = mergeGeometries(geos, false);
      if (!merged) return;
      const s = SKINS[key];
      boxUV(merged, s?.scale ?? 3);
      const mesh = new THREE.Mesh(merged, realMat(key, k.tint?.[key]));
      mesh.castShadow = key !== 'railing';
      mesh.receiveShadow = true;
      group.add(mesh);
      if (key !== 'railing') all.push(merged);
    });
    const allGeo = mergeGeometries(
      all.map((g) => {
        const c = new THREE.BufferGeometry();
        c.setAttribute('position', g.attributes.position);
        c.setAttribute('normal', g.attributes.normal);
        return c;
      }),
      false,
    )!;
    group.add(new THREE.Mesh(allGeo, paperMat));
    group.add(new THREE.LineSegments(new THREE.EdgesGeometry(allGeo, 28), inkMat));
    // the main mass (trees left out) for the dimensions and the contact shadow
    const mass = new THREE.Box3();
    k.parts.forEach((geos, key) => {
      if (key === 'leaf' || key === 'trunk') return;
      geos.forEach((g) => {
        g.computeBoundingBox();
        mass.union(g.boundingBox!);
      });
    });
    group.add(contact(mass));
    const code = `A${String(slots.length + 1).padStart(2, '0')}`;
    group.add(annotate(mass, code));
    group.userData.mass = mass;
    slots.push({ group, width: def.width + gap });
    row.add(group);
    await yieldMain();
  }
  // a second pass of the same buildings, turned round and in a new order, so the loop never shows;
  // their drawings are redone for the mirrored mass so the dimensions stay on the front, readable
  if (!opts.mobile) {
    const again = [3, 7, 0, 5, 9, 2, 8, 1, 6, 4].filter((i) => i < slots.length).map((i) => slots[i]);
    again.forEach((s, n) => {
      const g = s.group.clone();
      g.rotation.y = Math.PI;
      g.children.filter((c) => c.userData.annot).forEach((c) => g.remove(c));
      const m = s.group.userData.mass as THREE.Box3;
      const mirrored = new THREE.Box3(new THREE.Vector3(-m.max.x, m.min.y, -m.max.z), new THREE.Vector3(-m.min.x, m.max.y, -m.min.z));
      const an = annotate(mirrored, `B${String(n + 1).padStart(2, '0')}`);
      an.rotation.y = Math.PI;
      g.add(an);
      row.add(g);
      slots.push({ group: g, width: s.width });
    });
  }
  const total = slots.reduce((s, b) => s + b.width, 0);
  let acc = -total / 2;
  slots.forEach((s) => {
    s.group.position.x = acc + s.width / 2;
    acc += s.width;
  });

  /* ---------- ground: paving when built, a drawn plan when not ---------- */
  // strips that run with the buildings: pale stone pavement, an asphalt road with lane marks, pavement again
  const moving: { t: THREE.Texture; tile: number }[] = [];
  const strip = (z0: number, z1: number, name: string, tint: string, tile: number, rough: number, y = 0) => {
    const map = tex(`${name}_diff`, true).clone(), nor = tex(`${name}_nor`, false).clone();
    [map, nor].forEach((t) => {
      t.repeat.set(3000 / tile, (z1 - z0) / tile);
      t.needsUpdate = true;
      moving.push({ t, tile });
    });
    const g = new THREE.PlaneGeometry(3000, z1 - z0);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, clip(new THREE.MeshStandardMaterial({ map, normalMap: nor, normalScale: new THREE.Vector2(0.6, 0.6), color: tint, roughness: rough }), 1));
    m.position.set(0, y, (z0 + z1) / 2);
    m.receiveShadow = true;
    scene.add(m);
  };
  strip(-70, 17, 'white_sandstone_blocks_02', '#d6d6d4', 5, 0.85, 0.12);
  strip(17, 35, 'concrete_wall_008', '#6b6d70', 6, 0.92);
  strip(35, 47, 'white_sandstone_blocks_02', '#d3d2cf', 5, 0.88, 0.12);

  /* ---------- the seafront: sea wall, lamp posts and the Arabian Sea ---------- */
  const waterNor = (() => {
    // a tileable ripple normal map, made here rather than downloaded
    const N = 256, c = document.createElement('canvas');
    c.width = c.height = N;
    const x = c.getContext('2d')!, img = x.createImageData(N, N);
    const waves = [[3, 1, 0.9], [-2, 5, 0.6], [7, -3, 0.35], [1, 9, 0.25], [11, 4, 0.18], [-13, 7, 0.12]];
    const h = (u: number, v: number) => waves.reduce((s, [a, b, k]) => s + k * Math.sin(((a * u + b * v) / N) * Math.PI * 2 + a * 1.7), 0);
    for (let v = 0; v < N; v++)
      for (let u = 0; u < N; u++) {
        const dx = h(u + 1, v) - h(u - 1, v), dy = h(u, v + 1) - h(u, v - 1);
        const nx = -dx * 2.2, ny = -dy * 2.2, l = Math.hypot(nx, ny, 1), i = (v * N + u) * 4;
        img.data[i] = ((nx / l) * 0.5 + 0.5) * 255;
        img.data[i + 1] = ((ny / l) * 0.5 + 0.5) * 255;
        img.data[i + 2] = (1 / l) * 0.5 * 255 + 127;
        img.data[i + 3] = 255;
      }
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3000 / 70, 1500 / 70);
    return t;
  })();
  {
    const seaG = new THREE.PlaneGeometry(3000, 1500);
    seaG.rotateX(-Math.PI / 2);
    const sea = new THREE.Mesh(
      seaG,
      clip(new THREE.MeshStandardMaterial({ color: '#1f2f38', roughness: 0.17, metalness: 0.3, normalMap: waterNor, normalScale: new THREE.Vector2(0.09, 0.09), envMapIntensity: 1.35 }), 1),
    );
    sea.position.set(0, -1.3, 47 + 750);
    sea.receiveShadow = true;
    scene.add(sea);
    moving.push({ t: waterNor, tile: 70 * 1.6 }); // the sea drifts slower than the street: it is far away
    const wall = new THREE.Mesh(new THREE.BoxGeometry(3000, 1.55, 0.7), clip(new THREE.MeshStandardMaterial({ color: '#b9b6ae', roughness: 0.9 }), 1));
    wall.position.set(0, -0.55, 47.2);
    scene.add(wall);
    // Marine Drive style lamp posts every 24 m along the promenade, drawn and real
    const posts: THREE.BufferGeometry[] = [];
    for (let px = -1500; px <= 1500; px += 24) {
      const pole = new THREE.CylinderGeometry(0.09, 0.13, 7.2, 8);
      pole.translate(px, 3.72, 45.4);
      const arm = new THREE.BoxGeometry(1.4, 0.1, 0.12);
      arm.translate(px - 0.6, 7.25, 45.4);
      const head = new THREE.BoxGeometry(0.7, 0.16, 0.34);
      head.translate(px - 1.25, 7.15, 45.4);
      posts.push(...[pole, arm, head].map((g) => (g.index ? g.toNonIndexed() : g)).map((g) => {
        Object.keys(g.attributes).forEach((k) => k !== 'position' && k !== 'normal' && g.deleteAttribute(k));
        return g;
      }));
    }
    const postG = mergeGeometries(posts)!;
    const lamps = new THREE.Group();
    const real = new THREE.Mesh(postG, clip(new THREE.MeshStandardMaterial({ color: '#2a2e33', roughness: 0.45, metalness: 0.7 }), 1));
    real.castShadow = true;
    lamps.add(real, new THREE.LineSegments(new THREE.EdgesGeometry(postG, 30), inkMat));
    scene.add(lamps);
    // on paper the sea is a set of dashed wave lines
    const wl: THREE.Line[] = [];
    [53, 62, 75, 93, 118, 152, 200, 268, 360].forEach((z, i) => {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1500, 0.04, z), new THREE.Vector3(1500, 0.04, z)]);
      const m = clip(new THREE.LineDashedMaterial({ color: INK, dashSize: 5 + i * 2, gapSize: 3 + i * 2.5, transparent: true, opacity: 0.32 - i * 0.025, fog: false, toneMapped: false }), -1);
      const l = new THREE.Line(g, m);
      l.computeLineDistances();
      scene.add(l);
      wl.push(l);
    });
    (scene as any).__sea = { lamps, wl };
  }
  {
    // kerb faces and dashed lane marks
    const kerb = new THREE.MeshStandardMaterial({ color: '#d8d4cc', roughness: 0.8 });
    clip(kerb, 1);
    [17, 35].forEach((z) => {
      const k = new THREE.Mesh(new THREE.BoxGeometry(3000, 0.14, 0.3), kerb);
      k.position.set(0, 0.07, z);
      k.receiveShadow = true;
      scene.add(k);
    });
    const dashes: THREE.BufferGeometry[] = [];
    for (let x = -1500; x < 1500; x += 12) {
      const d = new THREE.PlaneGeometry(4.5, 0.18);
      d.rotateX(-Math.PI / 2);
      d.translate(x, 0.02, 26);
      dashes.push(d);
    }
    const lane = new THREE.Mesh(mergeGeometries(dashes)!, clip(new THREE.MeshStandardMaterial({ color: '#e9e6df', roughness: 0.6 }), 1));
    scene.add(lane);
    (scene as any).__lane = lane;
  }
  /* ---------- traffic: cars in both lanes, drawn on one side of the line and real on the other ---------- */
  type Car = { obj: THREE.Group; v: number };
  const cars: Car[] = [];
  {
    const bodyG = new THREE.BoxGeometry(4.5, 0.72, 1.86);
    bodyG.translate(0, 0.62, 0);
    const prof = new THREE.Shape([new THREE.Vector2(-1.75, 0), new THREE.Vector2(1.35, 0), new THREE.Vector2(0.75, 0.64), new THREE.Vector2(-1.15, 0.66)]);
    const cabG = new THREE.ExtrudeGeometry(prof, { depth: 1.64, bevelEnabled: false });
    cabG.translate(0, 0.98, -0.82);
    const wheels: THREE.BufferGeometry[] = [];
    [-1.45, 1.45].forEach((x) =>
      [-0.84, 0.84].forEach((z) => {
        const w = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14);
        w.rotateX(Math.PI / 2);
        w.translate(x, 0.36, z);
        wheels.push(w);
      }),
    );
    const wheelG = mergeGeometries(wheels)!;
    const strip = (g: THREE.BufferGeometry) => {
      const c = g.index ? g.toNonIndexed() : g.clone();
      Object.keys(c.attributes).forEach((k) => k !== 'position' && k !== 'normal' && c.deleteAttribute(k));
      return c;
    };
    const shell = mergeGeometries([strip(bodyG), strip(cabG), strip(wheelG)])!;
    const shellEdges = new THREE.EdgesGeometry(shell, 30);
    const cabMat = clip(new THREE.MeshStandardMaterial({ color: '#1c2329', roughness: 0.08, metalness: 0.9 }), 1);
    const tyreMat = clip(new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.9 }), 1);
    const paints = ['#ecebe7', '#1d2126', '#8b9097', '#24344d', '#6f2228', '#d8d2c4', '#ecebe7', '#3d4248'].map((c) =>
      clip(new THREE.MeshStandardMaterial({ color: c, roughness: 0.28, metalness: 0.55 }), 1),
    );
    const n = opts.mobile ? 8 : 16;
    for (let i = 0; i < n; i++) {
      const car = new THREE.Group();
      const body = new THREE.Mesh(bodyG, paints[i % paints.length]);
      const cab = new THREE.Mesh(cabG, cabMat);
      const wh = new THREE.Mesh(wheelG, tyreMat);
      [body, cab, wh].forEach((m) => (m.castShadow = m.receiveShadow = true));
      car.add(body, cab, wh, new THREE.Mesh(shell, paperMat), new THREE.LineSegments(shellEdges, inkMat));
      const left = i % 2 === 0;
      car.position.set(-500 + rnd() * 1000, 0, left ? 22.2 : 29.8);
      if (left) car.rotation.y = Math.PI; // the windscreen faces the way it drives
      car.scale.setScalar(0.96 + rnd() * 0.12);
      scene.add(car);
      cars.push({ obj: car, v: left ? -(9 + rnd() * 4) : 8 + rnd() * 4 });
    }
  }

  const groundGeo = new THREE.PlaneGeometry(3000, 1660);
  groundGeo.rotateX(-Math.PI / 2);
  const paperGround = new THREE.Mesh(groundGeo, clip(new THREE.MeshBasicMaterial({ color: PAPER, fog: false, toneMapped: false }), -1));
  paperGround.position.set(0, -0.02, 300);
  scene.add(paperGround);
  // drawn ground lines: kerb, building line and a dimension rule
  {
    const pts: number[] = [];
    [17, 35, 47].forEach((z) => pts.push(-1500, 0.05, z, 1500, 0.05, z));
    for (let x = -1500; x <= 1500; x += 12) pts.push(x, 0.05, 26, x + 4.5, 0.05, 26);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const lines = new THREE.LineSegments(g, inkSoft);
    scene.add(lines);
    (scene as any).__groundLines = lines;
  }

  /* ---------- sky (built side) and drafting paper (drawn side), drawn behind everything ---------- */
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: { uSplit: split, uRes: { value: new THREE.Vector2(1, 1) }, uHorizon: { value: 0.3 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.999, 1.0); }',
      fragmentShader: `
        uniform float uSplit; uniform vec2 uRes; uniform float uHorizon; varying vec2 vUv;
        void main(){
          vec2 px = gl_FragCoord.xy;
          float y = vUv.y;
          // built: a clear, slightly hazy Mumbai morning
          vec3 top = vec3(0.30, 0.48, 0.72), mid = vec3(0.58, 0.72, 0.87), hor = vec3(0.83, 0.87, 0.90); // clear sky, pale coastal haze at the horizon
          float t = clamp((y - uHorizon) / (1.0 - uHorizon), 0.0, 1.0);
          vec3 sky = mix(hor, mid, smoothstep(0.0, 0.3, t));
          sky = mix(sky, top, smoothstep(0.25, 1.0, t));
          // a soft brightening toward the sun, up and to the left
          sky += vec3(0.10, 0.08, 0.05) * smoothstep(0.9, 0.0, length((px / uRes) - vec2(0.05, 1.0)));
          // drawn: plain drafting paper
          vec3 paper = vec3(0.957, 0.961, 0.941);
          vec3 col = px.x < uSplit ? sky : paper;
          // the render line itself
          col = mix(col, vec3(0.106, 0.137, 0.275), (1.0 - smoothstep(0.0, 1.2, abs(px.x - uSplit))) * 0.6);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  back.frustumCulled = false;
  back.renderOrder = -10;
  scene.add(back);

  /* ---------- camera: a slow cycle of cinematic set-ups ---------- */
  type Shot = { pos: [number, number, number]; look: [number, number, number]; fov: number };
  const SHOTS: Shot[] = [
    { pos: [0, 18, 330], look: [0, 44, 0], fov: 30 }, // elevation, eye level
    { pos: [-46, 3, 215], look: [8, 62, 0], fov: 36 }, // low, looking up the towers
    { pos: [80, 120, 360], look: [0, 26, 0], fov: 29 }, // elevated three-quarter
    { pos: [0, 36, 760], look: [0, 46, 0], fov: 14 }, // long lens, a stacked skyline
    { pos: [-36, 24, 270], look: [10, 46, 0], fov: 30 }, // gentle push in
  ];
  const SEG = 10; // seconds per move
  const ease = (x: number) => x * x * (3 - 2 * x);
  const cp = new THREE.Vector3(), cl = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const pointer = new THREE.Vector2(), ps = new THREE.Vector2();
  let scrollK = 0;

  let width = 0, height = 0;
  const resize = () => {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    (back.material as THREE.ShaderMaterial).uniforms.uRes.value.set(width * dpr, height * dpr);
    split.value = width * opts.split * dpr;
    opts.onSplit?.(width * opts.split);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const SPEED = opts.mobile ? 3.2 : 4.2; // metres per second
  let last = performance.now();
  const tick = () => {
    const now = performance.now(), d = (now - last) / 1000;
    last = now;
    return d;
  };
  let active = true, first = true, t0 = 0;
  const frame = () => {
    requestAnimationFrame(frame);
    if (!active) return;
    const dt = Math.min(tick(), 0.05);
    t0 += dt;
    // the row glides left, buildings wrap round to the right edge
    slots.forEach((s) => {
      s.group.position.x -= SPEED * dt;
      if (s.group.position.x + s.width / 2 < -total / 2) s.group.position.x += total;
    });
    moving.forEach((m) => (m.t.offset.x += (SPEED * dt) / m.tile));
    cars.forEach((c) => {
      c.obj.position.x += (c.v - SPEED) * dt;
      if (c.obj.position.x < -520) c.obj.position.x += 1040;
      else if (c.obj.position.x > 520) c.obj.position.x -= 1040;
    });
    const sea = (scene as any).__sea as { lamps: THREE.Group; wl: THREE.Line[] };
    sea.lamps.position.x = (sea.lamps.position.x - SPEED * dt) % 24;
    sea.wl.forEach((l, i) => (l.position.x = (l.position.x - (SPEED * dt) / (1 + i * 0.25)) % 60));
    const lane = (scene as any).__lane as THREE.Mesh;
    lane.position.x = (lane.position.x - SPEED * dt) % 12;
    const gl = (scene as any).__groundLines as THREE.LineSegments;
    gl.position.x = (gl.position.x - SPEED * dt) % 12;

    // camera between set-ups
    const x = t0 / SEG;
    const i = Math.floor(x) % SHOTS.length, j = (i + 1) % SHOTS.length;
    const f = ease(x - Math.floor(x));
    const A = SHOTS[i], B = SHOTS[j];
    cp.copy(a.set(...A.pos)).lerp(b.set(...B.pos), f);
    cl.copy(a.set(...A.look)).lerp(b.set(...B.look), f);
    const fov = A.fov + (B.fov - A.fov) * f;
    ps.lerp(pointer, 1 - Math.exp(-dt * 2));
    const dist = cp.distanceTo(cl);
    cp.x += ps.x * dist * 0.05;
    cp.y += -ps.y * dist * 0.025 + scrollK * 30;
    cl.y += scrollK * 12;
    camera.position.copy(cp);
    camera.lookAt(cl);
    camera.fov = opts.mobile ? fov * 1.15 : fov;
    // keep the skyline in the lower part of the frame, under the headline
    camera.setViewOffset(width, height, 0, -height * (opts.mobile ? 0.04 : 0.19), width, height);
    camera.updateProjectionMatrix();
    // horizon height on screen for the sky gradient
    a.set(cp.x, cp.y, cp.z - 3000).project(camera);
    (back.material as THREE.ShaderMaterial).uniforms.uHorizon.value = THREE.MathUtils.clamp(a.y * 0.5 + 0.5, 0, 0.9);
    sun.target.position.set(cp.x, 0, 0);
    sun.position.set(cp.x - 230, 170, 210);

    renderer.render(scene, camera);
    if (first) {
      first = false;
      opts.onReady?.();
    }
  };
  try {
    await renderer.compileAsync(scene, camera);
  } catch {
    /* compiles on first frame */
  }
  frame();
  if (import.meta.env.DEV) (window as any).__skyDebug = { renderer, scene, camera, gpu, dpr };

  return {
    setActive: (on: boolean) => {
      if (on && !active) tick();
      active = on;
    },
    setPointer: (x: number, y: number) => pointer.set(x, y),
    setScroll: (k: number) => (scrollK = k),
    setSplit: (fr: number) => {
      opts.split = fr;
      resize();
    },
  };
}

function yieldMain() {
  return (globalThis as any).scheduler?.yield ? (globalThis as any).scheduler.yield() : new Promise((r) => setTimeout(r, 0));
}
