// The loader's stamp: a turned walnut desk seal with a brass foot, and the Gaiwal G raised in brass on
// navy enamel in its top. Drawn only by scripts/render-stamp.mjs; never shipped to visitors.
// Units are CSS pixels on the page at a 132px wide logo: the paper is z = 0, the camera looks straight
// down, and the frame's centre is the centre of the logo's imprint.
import * as THREE from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';

export const STAGE = 900, HIT = 1.5, LENGTH = 2.35;
const DIST = 1500;

export function makeStamp({ paths, size }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size * 2, false); // colour above, opacity below
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera((2 * Math.atan(STAGE / 2 / DIST) * 180) / Math.PI, 1, 200, 2400);
  camera.position.set(0, 0, DIST);

  /* ---- a photographer's studio, for the reflections: one big soft window, a cool fill, dark corners ---- */
  const studio = new THREE.Scene();
  studio.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.2, 0.21), side: THREE.BackSide })));
  const panel = (w, h, x, y, z, c) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m);
  };
  panel(26, 18, -17, 20, 24, [7.5, 7.1, 6.5]);
  panel(8, 30, 30, -4, 12, [1.9, 2.1, 2.5]);
  panel(34, 8, 0, -32, 8, [0.9, 0.85, 0.8]);
  panel(60, 60, 0, 0, -30, [0.3, 0.295, 0.28]); // light bounced off the paper
  panel(7, 34, 9, 3, 40, [1.5, 1.45, 1.35]); // a strip almost overhead: it slides across the G as the seal turns
  panel(16, 30, -34, -8, 4, [0.03, 0.03, 0.04]);
  panel(18, 10, 14, 34, 12, [0.05, 0.05, 0.06]);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(studio, 0.015).texture;
  scene.environmentIntensity = 0.95;

  /* ---- materials ---- */
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const canvas = (w, h, draw) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t;
  };
  // walnut: long grain running up the handle, dark pores, slow bands of colour
  const grain = (tone) => (x, w, h) => {
    x.fillStyle = tone ? '#5d3a25' : '#808080'; x.fillRect(0, 0, w, h);
    const line = (n, wide, a, dark, light) => {
      for (let i = 0; i < n; i++) {
        const px = rnd() * w, amp = 4 + rnd() * 14, ph = rnd() * 6.28, f = 1 + Math.floor(rnd() * 2);
        x.strokeStyle = rnd() < 0.62 ? dark : light; x.globalAlpha = a * (0.3 + rnd()); x.lineWidth = wide * (0.4 + rnd());
        for (const off of [-w, 0, w]) {
          x.beginPath();
          for (let y = 0; y <= h; y += 16) { const X = px + off + Math.sin((y / h) * 6.283 * f + ph) * amp; y ? x.lineTo(X, y) : x.moveTo(X, y); }
          x.stroke();
        }
      }
    };
    line(60, 34, 0.12, tone ? '#2e190d' : '#555', tone ? '#8d5c3a' : '#aaa');
    line(260, 5, 0.22, tone ? '#2a160b' : '#444', tone ? '#9a6844' : '#aaa');
    x.globalAlpha = 0.5; x.fillStyle = tone ? '#1c0e07' : '#262626';
    for (let i = 0; i < 2600; i++) x.fillRect(rnd() * w, rnd() * h, 1.1, 6 + rnd() * 26);
    x.globalAlpha = 1;
  };
  seed = 7; const woodMap = canvas(2048, 1024, grain(true)); woodMap.colorSpace = THREE.SRGBColorSpace;
  seed = 7; const woodBump = canvas(2048, 1024, grain(false));
  const walnut = new THREE.MeshPhysicalMaterial({ map: woodMap, bumpMap: woodBump, bumpScale: 0.8, roughness: 0.46, clearcoat: 0.55, clearcoatRoughness: 0.24 });
  // satin brass, with the fine rings a lathe leaves
  const turned = canvas(8, 1024, (x, w, h) => { for (let y = 0; y < h; y++) { const v = 128 + (rnd() - 0.5) * 70; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, y, w, 1); } });
  // the top is very slightly domed, as enamel and struck metal are, so light rolls over it
  const domed = (m, k) => {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDome;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvDome=normalMatrix*vec3(position.xy*${k.toFixed(5)},0.);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vDome;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(normal+vDome);').replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n#ifdef USE_CLEARCOAT\nclearcoatNormal=normalize(clearcoatNormal+vDome);\n#endif');
    };
    // a program per amount of doming
    m.customProgramCacheKey = () => 'domed' + k;
    return m;
  };
  const brass = new THREE.MeshPhysicalMaterial({ color: 0xb68b55, metalness: 1, roughness: 0.32, bumpMap: turned, bumpScale: 0.25 });
  const letter = domed(new THREE.MeshPhysicalMaterial({ color: 0xd0a56c, metalness: 1, roughness: 0.3 }), 0.0042);
  const enamel = domed(new THREE.MeshPhysicalMaterial({ color: 0x050b2c, roughness: 0.5, specularIntensity: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.16 }), 0.0036);

  /* ---- the seal ---- */
  const seal = new THREE.Group();
  const add = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; seal.add(m); return m; };
  const turn = (pts, mat, soft) => {
    const p = pts.map(([r, z]) => new THREE.Vector2(r, z));
    const g = new THREE.LatheGeometry(soft ? new THREE.SplineCurve(p).getPoints(160) : p, 200);
    g.rotateX(Math.PI / 2);
    return add(g, mat);
  };
  // a profile with small rounded corners: [radius, height, how round]
  const rounded = (pts) => {
    const out = [];
    pts.forEach(([r, z, k = 0], i) => {
      const a = pts[i - 1], b = pts[i + 1];
      if (!k || !a || !b) return out.push([r, z]);
      const to = (q) => { const l = Math.hypot(q[0] - r, q[1] - z), t = Math.min(0.5, k / l); return [r + (q[0] - r) * t, z + (q[1] - z) * t]; };
      const s = to(a), e = to(b);
      for (let n = 0; n <= 6; n++) { const u = n / 6, v = 1 - u; out.push([v * v * s[0] + 2 * u * v * r + u * u * e[0], v * v * s[1] + 2 * u * v * z + u * u * e[1]]); }
    });
    return out;
  };
  turn(rounded([[0, 0.5], [115, 0.5, 2], [117, 4, 2], [117, 14, 3], [111, 19, 2], [104, 19, 1], [103, 17, 1], [99, 17, 1], [98, 20, 2], [94, 24, 2], [60, 24]]), brass);
  turn([[93, 22], [95, 27], [92, 34], [80, 43], [64, 54], [53, 67], [48, 82], [48, 96]], walnut, true);
  turn(rounded([[44, 92], [50, 92, 2], [54, 95, 2], [54, 101, 2], [50, 104, 2], [44, 104]]), brass);
  turn([[47, 101], [50, 112], [60, 126], [74, 139], [86, 152], [92, 166], [91, 179], [85, 188], [78, 191]], walnut, true);
  turn(rounded([[80, 186], [80, 193, 2], [77, 195.5, 2], [71, 195.5, 2], [69, 190, 1], [69, 186]]), brass);
  const plate = add(new THREE.CircleGeometry(70, 160), enamel); plate.position.z = 189.6;
  // the G itself, cut from the official paths
  const g = [];
  const shapes = (d) => new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg"><path d="${d}" fill-rule="evenodd"/></svg>`).paths.flatMap((p) => SVGLoader.createShapes(p));
  for (const s of [...shapes(paths.arc), ...shapes(paths.body + ' ' + paths.eye)]) g.push(new THREE.ExtrudeGeometry(s, { depth: 7, bevelThickness: 2.2, bevelSize: 1.3, bevelOffset: -0.9, bevelSegments: 5, curveSegments: 24 }));
  for (const geo of g) {
    geo.translate(-248, -312, 0); geo.scale(0.365, -0.365, 0.5);
    // the flip turns the faces inside out: put them right
    const ix = geo.index; const at = geo.attributes;
    if (ix) { for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 2)); ix.setX(i + 2, a); } }
    else for (const n of Object.keys(at)) { const A = at[n], k = A.itemSize; for (let i = 0; i < A.count; i += 3) for (let q = 0; q < k; q++) { const o = i * k + q, w = (i + 2) * k + q, v = A.array[o]; A.array[o] = A.array[w]; A.array[w] = v; } }
    geo.computeVertexNormals();
    const m = add(geo, letter); m.position.z = 189.8;
  }
  scene.add(seal);

  const paper = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShadowMaterial({ color: 0x0c1434, opacity: 0.62 }));
  paper.receiveShadow = true;
  scene.add(paper);

  const key = new THREE.DirectionalLight(0xfff3e2, 2.1);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -620, right: 620, top: 620, bottom: -620, near: 100, far: 2600 });
  key.shadow.radius = 5;
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.6;
  scene.add(key, key.target);

  /* ---- the performance ---- */
  // [time, x, y, z, tilt, turn, spin] in degrees; tilt brings its side into view
  const KEYS = [
    [0.0, 95, 660, 420, -70, 24, -46],
    [0.5, 40, 190, 372, -54, 17, -27],
    [0.9, 6, 12, 322, -27, 8, -9],
    [1.18, 0, 0, 318, -4, 1, -0.5],
    [1.27, 0, 0, 322, 0, 0, 0],
  ];
  const ease = (a, b, t) => { const u = Math.min(1, Math.max(0, (t - a) / (b - a))); return u; };
  function place(t) {
    let v;
    if (t < 1.27) {
      let k = 0; while (k < KEYS.length - 2 && KEYS[k + 1][0] < t) k++;
      const p1 = KEYS[k], p2 = KEYS[k + 1], h = p2[0] - p1[0], u = Math.max(0, (t - p1[0]) / h), u2 = u * u, u3 = u2 * u;
      const slope = (i, c) => { const a = KEYS[Math.max(0, i - 1)], b = KEYS[Math.min(KEYS.length - 1, i + 1)]; return i === KEYS.length - 1 ? 0 : (b[c] - a[c]) / (b[0] - a[0]); };
      v = [1, 2, 3, 4, 5, 6].map((c) => (2 * u3 - 3 * u2 + 1) * p1[c] + (u3 - 2 * u2 + u) * h * slope(k, c) + (3 * u2 - 2 * u3) * p2[c] + (u3 - u2) * h * slope(k + 1, c));
    } else if (t < HIT) v = [0, 0, 322 * (1 - ease(1.27, HIT, t) ** 2.6), 0, 0, 0]; // down
    else {
      const u = ease(HIT + 0.17, LENGTH, t), a = u ** 2.3, b = u ** 1.5; // it rocks off one edge, then goes
      v = [-120 * a, 700 * a, 470 * u ** 1.7, -46 * b, -12 * b, 16 * a];
    }
    seal.position.set(v[0], v[1], v[2]);
    const r = Math.PI / 180;
    seal.quaternion.setFromEuler(new THREE.Euler(v[3] * r, v[4] * r, 0, 'XYZ')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), v[5] * r));
    // tilted about its foot, it would dip into the paper: carry it up by as much as it leans
    if (t > HIT) seal.position.z += 117 * Math.sin(Math.min(1.2, Math.acos(Math.min(1, new THREE.Vector3(0, 0, 1).applyQuaternion(seal.quaternion).z))));
  }

  /* ---- many samples a frame: soft shadows, clean edges, motion blur ---- */
  const target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, samples: 4 });
  const sum = new THREE.WebGLRenderTarget(size, size, { type: THREE.FloatType });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), qs = new THREE.Scene(); quad.frustumCulled = false; qs.add(quad);
  const vert = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const addUp = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: 'uniform sampler2D a;uniform float k;varying vec2 u;void main(){gl_FragColor=texture2D(a,u)*k;}', uniforms: { a: { value: target.texture }, k: { value: 1 } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false });
  const show = new THREE.ShaderMaterial({
    vertexShader: vert, depthTest: false, depthWrite: false, uniforms: { a: { value: sum.texture } },
    fragmentShader: `uniform sampler2D a;varying vec2 u;
      vec3 film(vec3 x){x*=.92;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec2 p=vec2(u.x,fract(u.y*2.));vec4 c=texture2D(a,p);
        // the frame has no visible sides: the shadow thins out before it reaches them
        float e=smoothstep(0.,.13,p.x)*smoothstep(0.,.13,1.-p.x)*smoothstep(0.,.13,p.y);float al=clamp(c.a,0.,1.)*e;
        vec3 k=pow(film(c.rgb/max(c.a,1e-4)),vec3(1./2.2))*al;
        gl_FragColor=vec4(u.y>.5?k:vec3(al),1.);}`,
  });
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  return {
    draw(t, N = 96) {
      renderer.setRenderTarget(sum); renderer.clear();
      for (let i = 0; i < N; i++) {
        place(Math.min(LENGTH, Math.max(0, t + ((i + 0.5) / N - 0.5) / 120)));
        // most of the light comes from the window; a third from all around, for the contact shadow
        const a = halton(i + 1, 2) * 6.283, r = Math.sqrt(halton(i + 1, 3)), high = Math.min(1, seal.position.z / 130), wide = i % 3 === 2 && high < 1;
        key.intensity = wide ? 0 : high < 1 ? 3.15 : 2.1; // the all-round samples only shade the paper: lit, each would leave a speck in the enamel
        const dir = wide ? new THREE.Vector3(Math.cos(a) * r * 0.95 * (1 - high * 0.7), Math.sin(a) * r * 0.95 * (1 - high * 0.7), 0.75) : new THREE.Vector3(-0.42 + Math.cos(a) * r * 0.15, 0.5 + Math.sin(a) * r * 0.15, 1);
        paper.material.opacity = 0.56 - 0.26 * Math.min(1, seal.position.z / 330); // fainter as it rises: the room's light gets under it
        key.target.position.set(seal.position.x * 0.8, seal.position.y * 0.8, 0);
        key.position.copy(dir.normalize().multiplyScalar(1300)).add(key.target.position);
        camera.setViewOffset(size, size, halton(i + 1, 5) - 0.5, halton(i + 1, 7) - 0.5, size, size);
        renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera);
        quad.material = addUp; addUp.uniforms.k.value = 1 / N;
        renderer.setRenderTarget(sum); renderer.autoClear = false; renderer.render(qs, flat); renderer.autoClear = true;
      }
      quad.material = show; renderer.setRenderTarget(null); renderer.render(qs, flat);
      return renderer.domElement.toDataURL('image/png').split(',')[1];
    },
  };
}
