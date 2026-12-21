// Vegetation that reads as leaves, not shapes: alpha-cut leaf cards painted from hundreds of
// individual leaves, grass tufts of single blades, pinnate palm fronds, all swaying in a light
// sea breeze. Crowns use spherical normals so each tree shades as one soft volume, the way
// foliage does in film rendering.
import * as THREE from 'three';

const rand = (seed: number) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

function canvasTex(c: HTMLCanvasElement, aniso: number) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** a clump of overlapping leaves on transparent ground: older, darker leaves under fresh light ones */
export function leafClusterTexture(aniso: number, size = 512, seed = 11) {
  const r = rand(seed);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  const n = Math.round(size * size * 0.0062);
  for (let i = 0; i < n; i++) {
    const depth = i / n; // later leaves sit on top and catch more light
    const a = r() * Math.PI * 2, rr = Math.pow(r(), 0.62) * size * 0.45;
    const cx = size / 2 + Math.cos(a) * rr, cy = size / 2 + Math.sin(a) * rr * 0.92;
    const L = size * (0.028 + r() * 0.03), W = L * (0.34 + r() * 0.12);
    const ang = a + (r() - 0.5) * 1.6;
    const old = r() < 0.12;
    // the deep, slightly cool green of mango and rain trees; a few older yellowing leaves
    const h = old ? 54 + r() * 12 : 90 + r() * 32;
    const s = old ? 32 + r() * 16 : 24 + r() * 22;
    const l = (old ? 30 : 13) + depth * 20 + r() * 10;
    x.save();
    x.translate(cx, cy);
    x.rotate(ang);
    const g = x.createLinearGradient(0, -W, 0, W);
    g.addColorStop(0, `hsl(${h},${s}%,${l + 7}%)`);
    g.addColorStop(1, `hsl(${h},${s}%,${Math.max(6, l - 6)}%)`);
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(-L / 2, 0);
    x.quadraticCurveTo(0, -W, L / 2, 0);
    x.quadraticCurveTo(0, W, -L / 2, 0);
    x.fill();
    x.strokeStyle = `hsla(${h},${s}%,${l + 16}%,0.55)`;
    x.lineWidth = Math.max(0.6, size / 900);
    x.beginPath();
    x.moveTo(-L / 2, 0);
    x.lineTo(L / 2, 0);
    x.stroke();
    x.restore();
  }
  // a few twigs showing through
  x.strokeStyle = 'rgba(60,45,32,0.8)';
  for (let i = 0; i < 9; i++) {
    x.lineWidth = 1 + r() * 2;
    x.beginPath();
    x.moveTo(size / 2, size / 2);
    const a = r() * Math.PI * 2;
    x.lineTo(size / 2 + Math.cos(a) * size * 0.3, size / 2 + Math.sin(a) * size * 0.3);
    x.stroke();
  }
  return canvasTex(c, aniso);
}

/** single grass blades rising from the bottom edge, mixed green and pre-monsoon straw */
export function grassTexture(aniso: number, size = 256, seed = 5) {
  const r = rand(seed);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  for (let i = 0; i < 110; i++) {
    const bx = size * (0.04 + r() * 0.92), h = size * (0.4 + r() * 0.58), lean = (r() - 0.5) * size * 0.5, w = size * (0.012 + r() * 0.016);
    const dry = r() < 0.35;
    const hue = dry ? 44 + r() * 12 : 70 + r() * 28, sat = dry ? 30 + r() * 16 : 30 + r() * 26, lit = dry ? 40 + r() * 14 : 22 + r() * 18;
    const g = x.createLinearGradient(0, size, 0, size - h);
    g.addColorStop(0, `hsl(${hue},${sat}%,${lit * 0.45}%)`);
    g.addColorStop(1, `hsl(${hue},${sat}%,${lit + 8}%)`);
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(bx - w, size);
    x.quadraticCurveTo(bx - w * 0.5 + lean * 0.3, size - h * 0.6, bx + lean, size - h);
    x.quadraticCurveTo(bx + w * 0.5 + lean * 0.3, size - h * 0.6, bx + w, size);
    x.fill();
  }
  return canvasTex(c, aniso);
}

/** a pinnate palm frond, rib along u, leaflets swept toward the tip */
export function frondTexture(aniso: number) {
  const r = rand(21);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.lineCap = 'round';
  for (let t = 0.02; t < 0.99; t += 0.011) {
    const px = t * 512, len = 6 + 56 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.7);
    for (const side of [-1, 1]) {
      const droop = (r() - 0.5) * 0.25;
      const ang = side * (0.75 + droop) + 0.35; // swept forward
      x.strokeStyle = `hsl(${78 + r() * 22},${34 + r() * 18}%,${16 + r() * 14}%)`;
      x.lineWidth = 3.2 - t * 1.8;
      x.beginPath();
      x.moveTo(px, 64);
      x.quadraticCurveTo(px + Math.cos(ang) * len * 0.5, 64 + Math.sin(ang) * len * 0.5 + 4, px + Math.cos(ang) * len, 64 + Math.sin(ang) * len + 9);
      x.stroke();
    }
  }
  x.strokeStyle = 'hsl(52,28%,34%)';
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(0, 64);
  x.lineTo(512, 64);
  x.stroke();
  return canvasTex(c, aniso);
}

/** a crown of crossing leaf cards inside a unit sphere, with normals pointing out of the volume */
export function crownGeometry(cards: number, seed: number, flatten = 0.82) {
  const r = rand(seed);
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < cards; i++) {
    const c = new THREE.Vector3((r() - 0.5) * 1.1, (r() - 0.4) * 0.9, (r() - 0.5) * 1.1);
    if (c.length() > 0.6) c.setLength(0.6);
    const s = 0.75 + r() * 0.45;
    q.setFromEuler(e.set(r() * Math.PI, r() * Math.PI, r() * Math.PI));
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
    for (const [a, b] of corners) {
      v.set(a * s * 0.5, b * s * 0.5, 0).applyQuaternion(q).add(c);
      v.y *= flatten;
      pos.push(v.x, v.y, v.z);
      n.copy(v).multiplyScalar(0.9).add(new THREE.Vector3(0, 0.45, 0)).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push((a + 1) / 2, (b + 1) / 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeBoundingSphere();
  return g;
}

/** three crossed blades-cards, base at y = 0; normals face up so the tuft shades with the ground */
export function tuftGeometry() {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const dx = Math.cos(a) * 0.5, dz = Math.sin(a) * 0.5;
    const quad = [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]];
    for (const [s, h] of quad) {
      pos.push(dx * s, h, dz * s);
      nor.push(0, 1, 0);
      uv.push((s + 1) / 2, h);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** a frond: a strip that arches and droops, uv.x along the rib */
export function frondGeometry(length = 5, width = 1.5) {
  const g = new THREE.PlaneGeometry(length, width, 8, 1);
  g.translate(length / 2, 0, 0);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) / length;
    p.setY(i, 0.9 * t - 1.9 * t * t);
  }
  g.computeVertexNormals();
  return g;
}

/** leaf material with a breeze: canopy tops move most, grass tips sway, all phase-shifted by position */
export function swayMaterial(map: THREE.Texture, time: { value: number }, amp: number, opts: { alphaTest?: number; roughness?: number; translucency?: number } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', map, alphaTest: opts.alphaTest ?? 0.5, side: THREE.DoubleSide, roughness: opts.roughness ?? 0.82 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 ip = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
        #else
          vec2 ip = vec2(0.0);
        #endif
        float ph = ip.x * 0.071 + ip.y * 0.053;
        float gust = 0.6 + 0.4 * sin(uTime * 0.31 + ip.x * 0.004);
        float w = max(position.y, 0.0) * ${amp.toFixed(3)} * gust;
        transformed.x += (sin(uTime * 1.7 + ph) * 0.7 + sin(uTime * 3.1 + ph * 1.7) * 0.3) * w;
        transformed.z += cos(uTime * 1.3 + ph * 1.3) * 0.5 * w;`,
      );
    // light coming through the leaves: back-lit foliage glows a little
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * ${(opts.translucency ?? 0.06).toFixed(3)};`,
    );
  };
  m.customProgramCacheKey = () => `sway${amp}`;
  return m;
}
