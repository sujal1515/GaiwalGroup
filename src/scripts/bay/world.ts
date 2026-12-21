// The world of the story: a Mumbai seafront, the old society building, and the Gaiwal tower that replaces it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FACADE, facadeMaterial, type SharedUniforms } from './facade';
import * as TX from './textures';

export const TOWER = {
  podiumH: 22,
  floorH: 3.6,
  floors: 44,
  get top() {
    return this.podiumH + this.floors * this.floorH;
  },
};

type V2 = [number, number];
export const yieldMain = () =>
  (globalThis as any).scheduler?.yield ? (globalThis as any).scheduler.yield() : new Promise((r) => setTimeout(r, 0));

export function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- geometry batching ---------- */
export class FacadeBatch {
  pos: number[] = [];
  nor: number[] = [];
  fac: number[] = [];
  private tri(a: number[], b: number[], c: number[], n: number[], fa: number[], fb: number[], fc: number[]) {
    // keep triangles front-facing along n regardless of input order
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * n[0] + cy * n[1] + cz * n[2] < 0) {
      [b, c] = [c, b];
      [fb, fc] = [fc, fb];
    }
    this.pos.push(...a, ...b, ...c);
    this.nor.push(...n, ...n, ...n);
    this.fac.push(...fa, ...fb, ...fc);
  }
  /** vertical prism walls from a footprint polygon (counter-clockwise seen from above, -z is "up" on the map) */
  prism(poly: V2[], y0: number, y1: number, seed: number) {
    let u = seed * 37.0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const ex = q[0] - p[0], ez = q[1] - p[1];
      const len = Math.hypot(ex, ez);
      const n = [ez / len, 0, -ex / len];
      // u increases to the viewer's right when facing the wall
      const a = [p[0], y0, p[1]], b = [q[0], y0, q[1]], c = [q[0], y1, q[1]], d = [p[0], y1, p[1]];
      const fa = [u + len, y0, seed, 0], fb = [u, y0, seed, 0], fc = [u, y1, seed, 0], fd = [u + len, y1, seed, 0];
      this.tri(a, b, c, n, fa, fb, fc);
      this.tri(a, c, d, n, fa, fc, fd);
      u += len;
    }
  }
  /** flat band between an outer and an inner outline (top of a parapet or cornice) */
  ring(outer: V2[], inner: V2[], y: number, seed: number, down = false) {
    const n = [0, down ? -1 : 1, 0];
    for (let i = 0; i < outer.length; i++) {
      const j = (i + 1) % outer.length;
      const a = [outer[i][0], y, outer[i][1]], b = [outer[j][0], y, outer[j][1]], c = [inner[j][0], y, inner[j][1]], d = [inner[i][0], y, inner[i][1]];
      this.tri(a, b, c, n, [a[0], a[2], seed, 0], [b[0], b[2], seed, 0], [c[0], c[2], seed, 0]);
      this.tri(a, c, d, n, [a[0], a[2], seed, 0], [c[0], c[2], seed, 0], [d[0], d[2], seed, 0]);
    }
  }
  /** a solid moulding: outer face, top, underside and inner face */
  moulding(poly: V2[], y0: number, y1: number, out: number, inset: number, seed: number) {
    const o = offsetPoly(poly, out), i = offsetPoly(poly, -inset);
    this.prism(o, y0, y1, seed);
    this.ring(o, i, y1, seed);
    this.ring(o, poly, y0, seed, true);
    this.prism([...i].reverse(), y0, y1, seed);
  }
  cap(poly: V2[], y: number, seed: number, down = false) {
    const n = [0, down ? -1 : 1, 0];
    for (let i = 1; i < poly.length - 1; i++) {
      const a = [poly[0][0], y, poly[0][1]], b = [poly[i][0], y, poly[i][1]], c = [poly[i + 1][0], y, poly[i + 1][1]];
      this.tri(a, b, c, n, [a[0], a[2], seed, 0], [b[0], b[2], seed, 0], [c[0], c[2], seed, 0]);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aFac', new THREE.Float32BufferAttribute(this.fac, 4));
    const uv: number[] = [];
    for (let i = 0; i < this.fac.length; i += 4) uv.push(this.fac[i] / 5, this.fac[i + 1] / 5);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

export const rect = (cx: number, cz: number, w: number, d: number): V2[] => [
  [cx - w / 2, cz - d / 2],
  [cx + w / 2, cz - d / 2],
  [cx + w / 2, cz + d / 2],
  [cx - w / 2, cz + d / 2],
];
export const chamfer = (w: number, d: number, c: number): V2[] => [
  [-w / 2 + c, -d / 2],
  [w / 2 - c, -d / 2],
  [w / 2, -d / 2 + c],
  [w / 2, d / 2 - c],
  [w / 2 - c, d / 2],
  [-w / 2 + c, d / 2],
  [-w / 2, d / 2 - c],
  [-w / 2, -d / 2 + c],
];
export const offsetPoly = (poly: V2[], o: number): V2[] => {
  // convex polygons only: push every vertex out along its averaged normal
  return poly.map((p, i) => {
    const a = poly[(i + poly.length - 1) % poly.length], b = poly[(i + 1) % poly.length];
    const n1 = [p[1] - a[1], -(p[0] - a[0])], n2 = [b[1] - p[1], -(b[0] - p[0])];
    const l1 = Math.hypot(n1[0], n1[1]), l2 = Math.hypot(n2[0], n2[1]);
    const nx = n1[0] / l1 + n2[0] / l2, nz = n1[1] / l1 + n2[1] / l2;
    const nl = Math.hypot(nx, nz);
    const k = o / Math.max(0.5, (nx / nl) * (n1[0] / l1) + (nz / nl) * (n1[1] / l1));
    return [p[0] + (nx / nl) * k, p[1] + (nz / nl) * k] as V2;
  });
};

/** coastline: land is east of this x for a given z (a shallow bay like Marine Drive) */
export const coastX = (z: number) => -330 + 0.00042 * (z - 120) * (z - 120);

/* ---------- blueprint line material: draws itself on via aDraw ---------- */
function blueprintMaterial(color: string, intensity: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uDraw: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: new THREE.Color(color).multiplyScalar(intensity) }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aDraw;
      varying float vDraw;
      void main() { vDraw = aDraw; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uDraw, uOpacity, uTime;
      uniform vec3 uColor;
      varying float vDraw;
      void main() {
        if (vDraw > uDraw) discard;
        float head = smoothstep(uDraw - 0.04, uDraw, vDraw);
        gl_FragColor = vec4(uColor * (1.0 + head * 3.0), uOpacity);
      }`,
  });
}
function lineGeo(pos: number[], draw: number[]) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDraw', new THREE.Float32BufferAttribute(draw, 1));
  return g;
}

/** a material whose fragments above uCut are discarded (construction sequencing) */
function cutMaterial(params: THREE.MeshStandardMaterialParameters) {
  const m = new THREE.MeshStandardMaterial(params);
  const u = { uCut: { value: 1e6 } };
  m.onBeforeCompile = (s) => {
    s.uniforms.uCut = u.uCut;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vY;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        #ifdef USE_INSTANCING
          vY = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;
        #else
          vY = (modelMatrix * vec4(transformed, 1.0)).y;
        #endif`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vY;\nuniform float uCut;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vY > uCut) discard;');
  };
  m.customProgramCacheKey = () => 'cut';
  return { mat: m, u };
}

export type World = Awaited<ReturnType<typeof buildWorld>>;

export async function buildWorld(scene: THREE.Scene, shared: SharedUniforms, o: { aniso: number; mobile: boolean; water: 'mirror' | 'simple'; sunDir: THREE.Vector3 }) {
  const r = rng(20260519);
  const texSize = o.mobile ? 256 : 512;
  const concrete = TX.concreteTextures(o.aniso, texSize);
  await yieldMain();
  const stone = TX.stoneTextures(o.aniso, texSize);
  await yieldMain();
  const asphalt = TX.asphaltTextures(o.aniso, texSize);
  await yieldMain();
  const foliage = TX.foliageTextures(o.aniso, 256);
  const glow = TX.glowSprite();
  shared.uConcreteN.value = concrete.normal;
  await yieldMain();

  /* ===================== ground, roads, sea ===================== */
  const landShape = new THREE.Shape();
  const zs: number[] = [];
  for (let z = -2600; z <= 2600; z += 40) zs.push(z);
  landShape.moveTo(coastX(zs[0]), -zs[0]);
  zs.forEach((z) => landShape.lineTo(coastX(z), -z));
  landShape.lineTo(4000, -zs[zs.length - 1]);
  landShape.lineTo(4000, -zs[0]);
  const landGeo = new THREE.ShapeGeometry(landShape, 1);
  landGeo.rotateX(-Math.PI / 2);
  // world-space UVs for paving texture
  {
    const p = landGeo.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      uv[i * 2] = p.getX(i) / 9;
      uv[i * 2 + 1] = p.getZ(i) / 9;
    }
    landGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  const pavingMap = concrete.map.clone();
  pavingMap.needsUpdate = true;
  const land = new THREE.Mesh(
    landGeo,
    new THREE.MeshStandardMaterial({ color: '#8d8a84', map: pavingMap, normalMap: concrete.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.95 }),
  );
  land.receiveShadow = true;
  scene.add(land);

  // sea wall
  {
    const pos: number[] = [];
    for (let i = 0; i < zs.length - 1; i++) {
      const z0 = zs[i], z1 = zs[i + 1];
      const x0 = coastX(z0), x1 = coastX(z1);
      pos.push(x0, -3, z0, x1, -3, z1, x1, 0.6, z1, x0, -3, z0, x1, 0.6, z1, x0, 0.6, z0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const wall = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#6f6a62', roughness: 0.95, side: THREE.DoubleSide }));
    wall.receiveShadow = true;
    scene.add(wall);
  }

  // tetrapods along the waterline
  {
    const tg = new THREE.TetrahedronGeometry(1.6, 0);
    const count = o.mobile ? 500 : 1400;
    const tm = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ color: '#7d786e', roughness: 1 }), count);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const z = -1400 + r() * 2800;
      p.set(coastX(z) - 2 - r() * 9, -1.2 + r() * 1.2, z);
      q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6));
      s.setScalar(0.8 + r() * 0.6);
      tm.setMatrixAt(i, m4.compose(p, q, s));
    }
    tm.castShadow = tm.receiveShadow = !o.mobile;
    scene.add(tm);
  }

  // sea
  let water: any = null;
  const waterGeo = new THREE.PlaneGeometry(12000, 12000);
  if (o.water === 'mirror') {
    const { Water } = await import('three/examples/jsm/objects/Water.js');
    water = new Water(waterGeo, {
      textureWidth: 1024,
      textureHeight: 1024,
      waterNormals: TX.waterNormals(o.aniso),
      sunDirection: o.sunDir.clone(),
      sunColor: 0xffffff,
      waterColor: 0x0a2a38,
      distortionScale: 2.6,
      fog: true,
    });
    water.material.uniforms.size.value = 2.2;
  } else {
    const wn = TX.waterNormals(o.aniso, 128);
    wn.repeat.set(220, 220);
    water = new THREE.Mesh(waterGeo, new THREE.MeshStandardMaterial({ color: '#0c2733', roughness: 0.08, metalness: 0.2, normalMap: wn, normalScale: new THREE.Vector2(0.35, 0.35) }));
  }
  water.rotation.x = -Math.PI / 2;
  water.position.set(1500 - 6000, -1.0, 0);
  scene.add(water);
  await yieldMain();

  /* ---------- roads: asphalt with lane markings baked in ---------- */
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 256;
  roadCanvas.height = 512;
  {
    const ctx = roadCanvas.getContext('2d')!;
    ctx.drawImage(asphalt.map.image as HTMLCanvasElement, 0, 0, 256, 512);
    ctx.fillStyle = 'rgba(235,232,220,0.85)';
    ctx.fillRect(8, 0, 4, 512);
    ctx.fillRect(244, 0, 4, 512);
    for (let y = 0; y < 512; y += 128) ctx.fillRect(126, y, 5, 64);
    // tyre polish
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(50, 0, 26, 512);
    ctx.fillRect(180, 0, 26, 512);
  }
  const roadTex = new THREE.CanvasTexture(roadCanvas);
  roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
  roadTex.colorSpace = THREE.SRGBColorSpace;
  roadTex.anisotropy = o.aniso;
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, normalMap: asphalt.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -2 });

  const roadPos: number[] = [], roadUv: number[] = [];
  const roadStrip = (pts: THREE.Vector3[], width: number, y = 0.04) => {
    let along = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      dir.normalize();
      const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(width / 2);
      const a1 = a.clone().add(side), a2 = a.clone().sub(side), b1 = b.clone().add(side), b2 = b.clone().sub(side);
      const v0 = along / 12, v1 = (along + len) / 12;
      roadPos.push(a1.x, y, a1.z, b1.x, y, b1.z, b2.x, y, b2.z, a1.x, y, a1.z, b2.x, y, b2.z, a2.x, y, a2.z);
      roadUv.push(1, v0, 1, v1, 0, v1, 1, v0, 0, v1, 0, v0);
      along += len;
    }
  };

  // Marine Drive: the promenade road follows the bay
  const promenade: THREE.Vector3[] = [];
  for (let z = -1500; z <= 1500; z += 30) promenade.push(new THREE.Vector3(coastX(z) + 24, 0, z));
  roadStrip(promenade, 22);

  // city grid
  const pitch = 78, roadW = 14;
  const gridX0 = -250, gridX1 = 1300, gridZ0 = -1100, gridZ1 = 1100;
  const avenueZ: number[] = [], streetX: number[] = [];
  for (let z = gridZ0; z <= gridZ1; z += pitch) avenueZ.push(z);
  for (let x = gridX0; x <= gridX1; x += pitch) streetX.push(x);
  // the tower plot interrupts the roads that would cross it
  const PLOT = { x0: -56, x1: 56, z0: -44, z1: 50 };
  avenueZ.forEach((z) => {
    const xs = coastX(z) + 36;
    if (z > PLOT.z0 && z < PLOT.z1) {
      roadStrip([new THREE.Vector3(xs, 0, z), new THREE.Vector3(PLOT.x0, 0, z)], roadW);
      roadStrip([new THREE.Vector3(PLOT.x1, 0, z), new THREE.Vector3(gridX1, 0, z)], roadW);
    } else roadStrip([new THREE.Vector3(xs, 0, z), new THREE.Vector3(gridX1, 0, z)], roadW);
  });
  streetX.forEach((x) => {
    // only where the street is on land: (z-120)^2 < (x - 60 + 330) / 0.00042
    const room = x - 60 + 330;
    if (room <= 0) return;
    const sp = Math.sqrt(room / 0.00042);
    const za = Math.max(gridZ0, 120 - sp), zb = Math.min(gridZ1, 120 + sp);
    if (zb <= za) return;
    if (x > PLOT.x0 && x < PLOT.x1) {
      if (za < PLOT.z0) roadStrip([new THREE.Vector3(x, 0, za), new THREE.Vector3(x, 0, PLOT.z0)], roadW, 0.05);
      if (zb > PLOT.z1) roadStrip([new THREE.Vector3(x, 0, PLOT.z1), new THREE.Vector3(x, 0, zb)], roadW, 0.05);
    } else roadStrip([new THREE.Vector3(x, 0, za), new THREE.Vector3(x, 0, zb)], roadW, 0.05);
  });
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(roadUv, 2));
    g.computeVertexNormals();
    const roads = new THREE.Mesh(g, roadMat);
    roads.receiveShadow = true;
    scene.add(roads);
  }
  await yieldMain();

  /* ===================== city ===================== */
  const batches: Record<number, FacadeBatch> = { 0: new FacadeBatch(), 1: new FacadeBatch(), 2: new FacadeBatch(), 3: new FacadeBatch() };
  const roofs = new FacadeBatch();
  const trim = new FacadeBatch(); // parapets, cornices, plinths: the crisp horizontal lines of each block
  const tanks: THREE.Vector3[] = [];
  const treeSpots: THREE.Vector3[] = [];
  const palmSpots: THREE.Vector3[] = [];
  let seed = 1;

  const addBuilding = (poly: V2[], h: number, style: number, podium = 0) => {
    const s = seed++;
    if (podium > 0) {
      batches[FACADE.OFFICE].prism(offsetPoly(poly, 4), 0, podium, s + 0.5);
      roofs.cap(offsetPoly(poly, 4), podium, s);
      trim.moulding(offsetPoly(poly, 4), podium - 0.7, podium + 0.5, 0.35, 0.3, s);
      trim.moulding(offsetPoly(poly, 4), 0, 0.9, 0.18, 0.05, s);
    } else trim.moulding(poly, 0, 0.9, 0.18, 0.05, s);
    batches[style].prism(poly, podium, h, s);
    roofs.cap(poly, h, s);
    // parapet with a coping that throws a clean shadow line
    trim.moulding(poly, h - 0.35, h + 1.2, 0.3, 0.25, s);
    if (style === FACADE.CURTAIN && h > 60) trim.moulding(poly, h + 1.2, h + 4.5, -1.2, 0.2, s); // plant-screen setback
    if (style === FACADE.RESI || style === FACADE.OLD) {
      const n = 1 + Math.floor(r() * 3);
      const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cz = poly.reduce((a, p) => a + p[1], 0) / poly.length;
      for (let k = 0; k < n; k++) tanks.push(new THREE.Vector3(cx + (r() - 0.5) * 8, h, cz + (r() - 0.5) * 8));
    }
  };

  // seafront row facing the bay (art-deco height, painted)
  for (let z = -1300; z <= 1300; z += 34 + r() * 10) {
    if (Math.abs(z) < 70) continue;
    const x = coastX(z) + 62 + r() * 6;
    const h = 18 + Math.floor(r() * 6) * 3;
    const w = 22 + r() * 8, d = 18 + r() * 6;
    addBuilding(rect(x, z, d, w), h, r() < 0.35 ? FACADE.OLD : FACADE.RESI);
    if (r() < 0.75) palmSpots.push(new THREE.Vector3(coastX(z) + 8, 0, z + (r() - 0.5) * 20));
  }
  for (let z = -1500; z <= 1500; z += 26) palmSpots.push(new THREE.Vector3(coastX(z) + 9 + r() * 2, 0, z + r() * 6));

  // inland blocks; heights rise toward the east like Mumbai's business districts
  for (let bx = 0; bx < streetX.length - 1; bx++) {
    for (let bz = 0; bz < avenueZ.length - 1; bz++) {
      const x0 = streetX[bx] + roadW / 2 + 3, x1 = streetX[bx + 1] - roadW / 2 - 3;
      const z0 = avenueZ[bz] + roadW / 2 + 3, z1 = avenueZ[bz + 1] - roadW / 2 - 3;
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      if (x0 < coastX(cz) + 100) continue;
      if (Math.abs(cx) < 70 && Math.abs(cz) < 60) {
        // the tower's own blocks: open forecourt, avenue trees only on the outer edges
        const ex = cx < 0 ? x0 + 2 : x1 - 2, ez = cz < 0 ? z0 + 2 : z1 - 2;
        for (let x = x0 + 4; x < x1 - 2; x += 10) treeSpots.push(new THREE.Vector3(x + (r() - 0.5) * 2, 0, ez));
        for (let z = z0 + 6; z < z1 - 4; z += 10) treeSpots.push(new THREE.Vector3(ex, 0, z + (r() - 0.5) * 2));
        continue;
      }
      const dist = Math.hypot(cx, cz);
      if (r() < 0.08) {
        // maidan / park
        for (let k = 0; k < 14; k++) treeSpots.push(new THREE.Vector3(x0 + r() * (x1 - x0), 0, z0 + r() * (z1 - z0)));
        continue;
      }
      const east = THREE.MathUtils.clamp((cx + 100) / 1200, 0, 1);
      const split = r() < 0.55;
      const lots = split ? 2 : 1;
      for (let l = 0; l < lots; l++) {
        const lx0 = split ? (l === 0 ? x0 : (x0 + x1) / 2 + 2) : x0;
        const lx1 = split ? (l === 0 ? (x0 + x1) / 2 - 2 : x1) : x1;
        const w = (lx1 - lx0) * (0.7 + r() * 0.25), d = (z1 - z0) * (0.6 + r() * 0.35);
        const px = (lx0 + lx1) / 2 + (r() - 0.5) * 4, pz = cz + (r() - 0.5) * 6;
        const tall = r() < 0.12 + east * 0.35;
        let h: number, style: number, podium = 0;
        if (tall) {
          h = 70 + r() * (110 + east * 120);
          style = r() < 0.6 ? FACADE.CURTAIN : r() < 0.5 ? FACADE.OFFICE : FACADE.RESI;
          podium = r() < 0.6 ? 12 + Math.floor(r() * 3) * 5 : 0;
          const tw = Math.min(w, 34), td = Math.min(d, 30);
          const poly = r() < 0.4 ? chamfer(tw, td, 4).map(([x, z]) => [x + px, z + pz] as V2) : rect(px, pz, tw, td);
          addBuilding(poly, h, style, podium);
        } else {
          h = 12 + r() * 30 + (dist < 400 ? 6 : 0);
          style = r() < 0.55 ? FACADE.RESI : r() < 0.5 ? FACADE.OLD : FACADE.OFFICE;
          addBuilding(rect(px, pz, w, d), h, style);
        }
      }
      if (r() < 0.4) for (let k = 0; k < 3; k++) treeSpots.push(new THREE.Vector3(x0 + r() * (x1 - x0), 0, z0 - 1.5));
    }
    if (bx % 3 === 2) await yieldMain();
  }

  const facadeMats = [0, 1, 2, 3].map((s) => facadeMaterial(s, shared));
  [0, 1, 2, 3].forEach((s) => {
    if (!batches[s].pos.length) return;
    const m = new THREE.Mesh(batches[s].geometry(), facadeMats[s].mat);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  });
  {
    const trimMesh = new THREE.Mesh(trim.geometry(), new THREE.MeshStandardMaterial({ color: '#d6d0c5', map: concrete.map, normalMap: concrete.normal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.82 }));
    trimMesh.castShadow = trimMesh.receiveShadow = true;
    scene.add(trimMesh);
  }
  const roofGeo = roofs.geometry();
  {
    // roofs: weathered concrete, waterproofing patches
    const p = roofGeo.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      uv[i * 2] = p.getX(i) / 7;
      uv[i * 2 + 1] = p.getZ(i) / 7;
    }
    roofGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const roofsMesh = new THREE.Mesh(roofGeo, new THREE.MeshStandardMaterial({ color: '#7b7873', map: concrete.map, normalMap: concrete.normal, roughness: 0.95 }));
    roofsMesh.castShadow = roofsMesh.receiveShadow = true;
    scene.add(roofsMesh);
  }
  // black rooftop water tanks
  {
    const g = new THREE.CylinderGeometry(1.1, 1.1, 2.2, 14);
    g.translate(0, 1.1, 0);
    const tm = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.55 }), tanks.length);
    const m4 = new THREE.Matrix4();
    tanks.forEach((p, i) => tm.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z)));
    tm.castShadow = true;
    scene.add(tm);
  }
  await yieldMain();

  /* ===================== trees ===================== */
  const canopyGeo = (() => {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = 0.78 + 0.32 * Math.sin(v.x * 5.1 + v.y * 3.7) * Math.cos(v.z * 4.3 - v.y * 2.1);
      v.multiplyScalar(n);
      v.y *= 0.72;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      uv[i * 2] = p.getX(i) * 0.5 + p.getZ(i) * 0.25;
      uv[i * 2 + 1] = p.getY(i) * 0.5;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  })();
  const leafMat = new THREE.MeshStandardMaterial({ color: '#ffffff', map: foliage.map, normalMap: foliage.normal, normalScale: new THREE.Vector2(0.9, 0.9), roughness: 0.82 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3b2e', roughness: 0.95 });
  {
    const n = treeSpots.length;
    const canopy = new THREE.InstancedMesh(canopyGeo, leafMat, n * 2);
    const trunkG = new THREE.CylinderGeometry(0.25, 0.4, 1, 6);
    trunkG.translate(0, 0.5, 0);
    const trunks = new THREE.InstancedMesh(trunkG, trunkMat, n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const col = new THREE.Color();
    treeSpots.forEach((t, i) => {
      const size = 4 + r() * 4.5;
      const th = size * 0.9;
      trunks.setMatrixAt(i, m4.compose(t, q.identity(), s.set(1, th, 1)));
      // three overlapping lumps per crown read as foliage, not as a ball
      col.setHSL(0.22 + r() * 0.08, 0.32 + r() * 0.22, 0.2 + r() * 0.1);
      for (let k = 0; k < 2; k++) {
        const sc = k === 0 ? size * 0.85 : size * (0.5 + r() * 0.2);
        const ox = k === 0 ? 0 : (r() - 0.5) * size * 1.1, oz = k === 0 ? 0 : (r() - 0.5) * size * 1.1;
        canopy.setMatrixAt(i * 2 + k, m4.compose(p.set(t.x + ox, th + size * (k === 0 ? 0.5 : 0.25 + r() * 0.35), t.z + oz), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6), s.set(sc, sc * (0.8 + r() * 0.3), sc)));
        canopy.setColorAt(i * 2 + k, col.clone().offsetHSL(0, 0, (r() - 0.5) * 0.05));
      }
    });
    canopy.castShadow = trunks.castShadow = true;
    scene.add(canopy, trunks);
  }
  // coconut palms on the promenade
  {
    const leaf = new THREE.PlaneGeometry(0.9, 5.5, 1, 6);
    leaf.translate(0, 2.75, 0);
    const lp = leaf.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < lp.count; i++) {
      const y = lp.getY(i);
      lp.setZ(i, -0.07 * y * y);
      lp.setX(i, lp.getX(i) * (1 - y / 6.5));
    }
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 9; k++) {
      const g = leaf.clone();
      g.rotateX(-0.5 - (k % 2) * 0.35);
      g.rotateY((k / 9) * Math.PI * 2);
      parts.push(g);
    }
    const crown = mergeGeometries(parts)!;
    crown.computeVertexNormals();
    const trunkG = new THREE.CylinderGeometry(0.18, 0.28, 1, 6);
    trunkG.translate(0, 0.5, 0);
    const n = palmSpots.length;
    const crowns = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ color: '#4c6a2a', roughness: 0.8, side: THREE.DoubleSide }), n);
    const trunks = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: '#6b5a48', roughness: 0.9 }), n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    palmSpots.forEach((t, i) => {
      const h = 9 + r() * 5;
      const lean = (r() - 0.5) * 0.18;
      q.setFromEuler(e.set(lean, r() * 6, lean * 0.6));
      trunks.setMatrixAt(i, m4.compose(t, q, s.set(1, h, 1)));
      const top = new THREE.Vector3(0, h, 0).applyQuaternion(q).add(t);
      crowns.setMatrixAt(i, m4.compose(top, q.setFromEuler(e.set(0, r() * 6, 0)), s.setScalar(0.9 + r() * 0.3)));
    });
    crowns.castShadow = trunks.castShadow = true;
    scene.add(crowns, trunks);
  }
  await yieldMain();

  /* ===================== street lights: the Queen's Necklace ===================== */
  const lampSpots: THREE.Vector3[] = [];
  for (let z = -1500; z <= 1500; z += 22) lampSpots.push(new THREE.Vector3(coastX(z) + 12, 0, z));
  for (let z = -1500; z <= 1500; z += 30) lampSpots.push(new THREE.Vector3(coastX(z) + 36, 0, z));
  avenueZ.forEach((z) => {
    for (let x = coastX(z) + 60; x < gridX1; x += 36) lampSpots.push(new THREE.Vector3(x, 0, z + roadW / 2 + 1));
  });
  const poleG = new THREE.CylinderGeometry(0.09, 0.14, 9, 6);
  poleG.translate(0, 4.5, 0);
  const poles = new THREE.InstancedMesh(poleG, new THREE.MeshStandardMaterial({ color: '#3a3d40', roughness: 0.5, metalness: 0.7 }), lampSpots.length);
  const m4 = new THREE.Matrix4();
  lampSpots.forEach((p, i) => poles.setMatrixAt(i, m4.makeTranslation(p.x, 0, p.z)));
  scene.add(poles);
  const lampGlow = new THREE.PointsMaterial({ map: glow, color: new THREE.Color('#ffc978').multiplyScalar(4), size: 5, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  void lampGlow;
  const lampPts = new THREE.Points(new THREE.BufferGeometry().setFromPoints(lampSpots.map((p) => new THREE.Vector3(p.x, 9.1, p.z))), lampGlow);
  lampPts.visible = false; // no halos: the light shows where it lands
  // pools of light on the ground
  const poolG = new THREE.CircleGeometry(7, 20);
  poolG.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ map: glow, color: '#ffb15c', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const pools = new THREE.InstancedMesh(poolG, poolMat, lampSpots.length);
  lampSpots.forEach((p, i) => pools.setMatrixAt(i, m4.makeTranslation(p.x, 0.08, p.z)));
  scene.add(pools);

  /* ===================== traffic ===================== */
  type Car = { path: THREE.Vector3[]; seg: number; t: number; speed: number; lane: number; len: number };
  const cars: Car[] = [];
  const paths: THREE.Vector3[][] = [promenade, ...avenueZ.filter((z, i) => i % 2 === 0 && (z < PLOT.z0 || z > PLOT.z1)).map((z) => [new THREE.Vector3(coastX(z) + 36, 0, z), new THREE.Vector3(gridX1, 0, z)])];
  const carCount = o.mobile ? 90 : 240;
  for (let i = 0; i < carCount; i++) {
    const path = i < carCount * 0.45 ? paths[0] : paths[1 + Math.floor(r() * (paths.length - 1))];
    cars.push({ path, seg: Math.floor(r() * (path.length - 1)), t: r(), speed: 11 + r() * 6, lane: r() < 0.5 ? -1 : 1, len: 0 });
  }
  const carBody = (() => {
    const a = new THREE.BoxGeometry(1.8, 0.7, 4.3);
    a.translate(0, 0.55, 0);
    const b = new THREE.BoxGeometry(1.6, 0.55, 2.2);
    b.translate(0, 1.15, -0.2);
    return mergeGeometries([a, b])!;
  })();
  const carMesh = new THREE.InstancedMesh(carBody, new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.6 }), cars.length);
  const palette = ['#e9e9e6', '#1d1f22', '#8a8d91', '#f2c230', '#b8b9bb', '#2c3e66', '#7a1f1f', '#f4f4f2'];
  cars.forEach((_, i) => carMesh.setColorAt(i, new THREE.Color(palette[Math.floor(r() * palette.length)])));
  carMesh.castShadow = true;
  scene.add(carMesh);
  const headPos = new Float32Array(cars.length * 3), tailPos = new Float32Array(cars.length * 3);
  const headG = new THREE.BufferGeometry();
  headG.setAttribute('position', new THREE.BufferAttribute(headPos, 3));
  const tailG = new THREE.BufferGeometry();
  tailG.setAttribute('position', new THREE.BufferAttribute(tailPos, 3));
  const headMat = new THREE.PointsMaterial({ map: glow, color: new THREE.Color('#fff2d8').multiplyScalar(1.3), size: 1.1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const tailMat = new THREE.PointsMaterial({ map: glow, color: new THREE.Color('#ff2a1a').multiplyScalar(1.2), size: 0.8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const heads = new THREE.Points(headG, headMat), tails = new THREE.Points(tailG, tailMat);
  heads.frustumCulled = tails.frustumCulled = false;
  scene.add(heads, tails);
  const cp = new THREE.Vector3(), cd = new THREE.Vector3(), cs = new THREE.Vector3(), cq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), cm = new THREE.Matrix4();
  const updateCars = (dt: number) => {
    cars.forEach((c, i) => {
      const a = c.path[c.seg], b = c.path[c.seg + 1];
      cd.subVectors(b, a);
      const segLen = cd.length();
      c.t += ((c.speed * dt) / segLen) * c.lane;
      if (c.t > 1) { c.seg++; c.t = 0; }
      if (c.t < 0) { c.seg--; c.t = 1; }
      if (c.seg >= c.path.length - 1) c.seg = 0;
      if (c.seg < 0) c.seg = c.path.length - 2;
      const a2 = c.path[c.seg], b2 = c.path[c.seg + 1];
      cd.subVectors(b2, a2).normalize().multiplyScalar(c.lane);
      cs.set(-cd.z, 0, cd.x).multiplyScalar(2.9);
      cp.lerpVectors(a2, b2, c.t).add(cs);
      cq.setFromUnitVectors(new THREE.Vector3(0, 0, 1), cd);
      carMesh.setMatrixAt(i, cm.compose(cp, cq, cs.set(1, 1, 1)));
      headPos.set([cp.x + cd.x * 2.2, 0.75, cp.z + cd.z * 2.2], i * 3);
      tailPos.set([cp.x - cd.x * 2.2, 0.8, cp.z - cd.z * 2.2], i * 3);
    });
    carMesh.instanceMatrix.needsUpdate = true;
    headG.attributes.position.needsUpdate = true;
    tailG.attributes.position.needsUpdate = true;
  };
  updateCars(0);
  await yieldMain();

  /* ===================== the old society building ===================== */
  const oldMat = facadeMaterial(FACADE.OLD, shared, { litBias: 0.2 });
  const oldB = new FacadeBatch();
  const oldFoot = rect(0, 0, 44, 16);
  oldB.prism(oldFoot, 0, 15.6, 977);
  oldB.prism(rect(0, 0, 10, 8), 15.6, 18.6, 978); // stair / lift room
  oldB.cap(oldFoot, 15.6, 977);
  oldB.cap(rect(0, 0, 10, 8), 18.6, 978);
  const oldBuilding = new THREE.Mesh(oldB.geometry(), oldMat.mat);
  oldBuilding.castShadow = oldBuilding.receiveShadow = true;
  scene.add(oldBuilding);

  /* ===================== the Gaiwal tower ===================== */
  const T = TOWER;
  const foot = chamfer(38, 26, 5.5);
  const podiumFoot = rect(0, 2, 66, 48);
  const tower = new THREE.Group();
  scene.add(tower);

  // podium: double-height shopfronts + stone-banded offices
  const shopMat = facadeMaterial(FACADE.SHOP, shared, { litBias: 0.4 });
  const podOffice = facadeMaterial(FACADE.OFFICE, shared, { litBias: 0.2 });
  const skinMat = facadeMaterial(FACADE.CURTAIN, shared, { litBias: 0.1 });
  {
    const b1 = new FacadeBatch();
    b1.prism(podiumFoot, 0, 6, 501);
    const m1 = new THREE.Mesh(b1.geometry(), shopMat.mat);
    const b2 = new FacadeBatch();
    b2.prism(podiumFoot, 6, T.podiumH, 502);
    const m2 = new THREE.Mesh(b2.geometry(), podOffice.mat);
    const b3 = new FacadeBatch();
    b3.prism(foot, T.podiumH, T.top, 503);
    const m3 = new THREE.Mesh(b3.geometry(), skinMat.mat);
    [m1, m2, m3].forEach((m) => {
      m.castShadow = m.receiveShadow = true;
      tower.add(m);
    });
  }
  // stone-clad podium roof deck + planters
  const stoneMat = new THREE.MeshStandardMaterial({ map: stone.map, normalMap: stone.normal, roughness: 0.55, color: '#ffffff' });
  stone.map.repeat.set(0.25, 0.25);
  stone.normal.repeat.set(0.25, 0.25);
  const deckGeo = new THREE.ShapeGeometry(new THREE.Shape(podiumFoot.map(([x, z]) => new THREE.Vector2(x, -z))));
  deckGeo.rotateX(-Math.PI / 2);
  deckGeo.translate(0, T.podiumH + 0.02, 0);
  {
    const p = deckGeo.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      uv[i * 2] = p.getX(i);
      uv[i * 2 + 1] = p.getZ(i);
    }
    deckGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  const { mat: deckMat, u: deckCut } = cutMaterial({ map: stone.map, normalMap: stone.normal, roughness: 0.5 });
  const deck = new THREE.Mesh(deckGeo, deckMat);
  deck.receiveShadow = true;
  tower.add(deck);
  // entrance canopy
  const { mat: canopyMat, u: canopyCut } = cutMaterial({ color: '#2b2a28', roughness: 0.35, metalness: 0.8 });
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(24, 0.6, 7), canopyMat);
  canopy.position.set(-14, 6.6, 27.5);
  canopy.castShadow = true;
  tower.add(canopy);

  // structure: core, columns, slabs (visible as the frame rises)
  const { mat: concMat, u: frameCut } = cutMaterial({ color: '#b9b5ad', map: concrete.map, normalMap: concrete.normal, roughness: 0.9 });
  const core = new THREE.Mesh(new THREE.BoxGeometry(12, T.top, 9), concMat);
  core.position.y = T.top / 2;
  core.castShadow = core.receiveShadow = true;
  tower.add(core);

  const slabShape = new THREE.Shape(offsetPoly(foot, 0.4).map(([x, z]) => new THREE.Vector2(x, -z)));
  const slabG = new THREE.ExtrudeGeometry(slabShape, { depth: 0.32, bevelEnabled: false });
  slabG.rotateX(-Math.PI / 2);
  const slabs = new THREE.InstancedMesh(slabG, concMat, T.floors + 1);
  for (let f = 0; f <= T.floors; f++) slabs.setMatrixAt(f, m4.makeTranslation(0, T.podiumH + f * T.floorH - 0.32, 0));
  slabs.castShadow = slabs.receiveShadow = true;
  tower.add(slabs);

  const colSpots: V2[] = [];
  const inner = offsetPoly(foot, -1.4);
  inner.forEach((p, i) => {
    const q = inner[(i + 1) % inner.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.max(1, Math.round(len / 7.5));
    for (let k = 0; k < n; k++) colSpots.push([p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  });
  const colG = new THREE.BoxGeometry(0.9, T.floorH, 0.9);
  colG.translate(0, T.floorH / 2, 0);
  const cols = new THREE.InstancedMesh(colG, concMat, colSpots.length * T.floors);
  let ci = 0;
  for (let f = 0; f < T.floors; f++) colSpots.forEach(([x, z]) => cols.setMatrixAt(ci++, m4.makeTranslation(x, T.podiumH + f * T.floorH, z)));
  cols.castShadow = true;
  tower.add(cols);

  // finished-building details: slab-edge bands and bronze fins, revealed with the skin
  const { mat: bandMat, u: bandCut } = cutMaterial({ color: '#d9d6cf', roughness: 0.5, metalness: 0.25 });
  {
    const b = new FacadeBatch();
    const ring = offsetPoly(foot, 0.32);
    for (let f = 1; f <= T.floors; f++) {
      const y = T.podiumH + f * T.floorH;
      b.prism(ring, y - 0.45, y, 0);
      b.cap(ring, y, 0);
      b.cap(ring, y - 0.45, 0, true);
    }
    const bands = new THREE.Mesh(b.geometry(), bandMat);
    bands.castShadow = true;
    tower.add(bands);
  }
  const { mat: finMat, u: finCut } = cutMaterial({ color: '#6b5236', roughness: 0.32, metalness: 0.9 });
  {
    const finG = new THREE.BoxGeometry(1, T.top - T.podiumH, 1);
    finG.translate(0, (T.top - T.podiumH) / 2 + T.podiumH, 0);
    const spots: { x: number; z: number; sx: number; sz: number }[] = [];
    // deep bronze fins on the sun-facing east/west faces, slimmer ones on the long faces
    for (let z = -7.5; z <= 7.5; z += 1.5) {
      spots.push({ x: 19.55, z, sx: 1.1, sz: 0.2 });
      spots.push({ x: -19.55, z, sx: 1.1, sz: 0.2 });
    }
    for (let x = -12; x <= 12; x += 3) {
      spots.push({ x, z: 13.35, sx: 0.18, sz: 0.7 });
      spots.push({ x, z: -13.35, sx: 0.18, sz: 0.7 });
    }
    const fins = new THREE.InstancedMesh(finG, finMat, spots.length);
    spots.forEach((s, i) => fins.setMatrixAt(i, m4.makeScale(s.sx, 1, s.sz).setPosition(s.x, 0, s.z)));
    fins.castShadow = true;
    tower.add(fins);
  }

  // stone: chamfer piers, a podium cornice and an entrance colonnade
  const { mat: pierMat, u: pierCut } = cutMaterial({ color: '#e3dccf', map: stone.map, normalMap: stone.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.5 });
  {
    const b = new FacadeBatch();
    foot.forEach((p, i) => {
      const q = foot[(i + 1) % foot.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (len > 9) return;
      const nx = (q[1] - p[1]) / len, nz = -(q[0] - p[0]) / len;
      const tx = (q[0] - p[0]) / len, tz = (q[1] - p[1]) / len;
      const w = len / 2 + 0.35, d0 = -0.1, d1 = 0.75;
      const cx = (p[0] + q[0]) / 2, cz = (p[1] + q[1]) / 2;
      const P = (s: number, d: number): V2 => [cx + tx * s + nx * d, cz + tz * s + nz * d];
      const pier: V2[] = [P(-w, d0), P(w, d0), P(w, d1), P(-w, d1)];
      // keep winding counter-clockwise like the footprints
      const area = pier.reduce((a, v, k) => a + v[0] * pier[(k + 1) % 4][1] - pier[(k + 1) % 4][0] * v[1], 0);
      const poly = area > 0 ? pier : [...pier].reverse();
      b.prism(poly, T.podiumH, T.top + 1.2, 0);
      b.cap(poly, T.top + 1.2, 0);
    });
    b.moulding(podiumFoot, T.podiumH - 1.1, T.podiumH + 0.25, 0.6, 0.2, 0);
    b.moulding(podiumFoot, 5.6, 6.4, 0.35, 0.1, 0);
    b.moulding(podiumFoot, 0, 0.7, 0.25, 0.05, 0);
    const m = new THREE.Mesh(b.geometry(), pierMat);
    m.castShadow = m.receiveShadow = true;
    tower.add(m);
    // colonnade along the entrance (south) and sea (west) fronts
    const colG = new THREE.CylinderGeometry(0.42, 0.48, 5.6, 20);
    colG.translate(0, 2.8, 0);
    const spots: V2[] = [];
    for (let x = -30; x <= 30; x += 4) spots.push([x, 27.4]);
    for (let z = -18; z <= 22; z += 4) spots.push([-33.9, z]);
    const colonnade = new THREE.InstancedMesh(colG, pierMat, spots.length);
    spots.forEach(([x, z], i) => colonnade.setMatrixAt(i, m4.makeTranslation(x, 0, z)));
    colonnade.castShadow = true;
    tower.add(colonnade);
  }

  // crown: setback glass lantern in a bronze frame, carrying the group's name
  const crown = new THREE.Group();
  {
    const frame = offsetPoly(foot, -2.5);
    const b = new FacadeBatch();
    b.prism(frame, T.top, T.top + 9, 504);
    const lantern = new THREE.Mesh(b.geometry(), skinMat.mat);
    crown.add(lantern);
    const postG = new THREE.BoxGeometry(0.7, 16, 0.7);
    foot.forEach(([x, z]) => {
      const p = new THREE.Mesh(postG, finMat);
      p.position.set(x * 0.98, T.top + 8, z * 0.98);
      crown.add(p);
    });
    const fb = new FacadeBatch();
    fb.moulding(foot, T.top + 15.2, T.top + 16.4, 0.45, 0.6, 0);
    fb.moulding(foot, T.top + 8.6, T.top + 9.4, 0.1, 0.5, 0);
    const crownFrame = new THREE.Mesh(fb.geometry(), finMat);
    crownFrame.castShadow = true;
    crown.add(crownFrame);

    const sign = document.createElement('canvas');
    sign.width = 1024;
    sign.height = 160;
    const sctx = sign.getContext('2d')!;
    sctx.fillStyle = '#fff';
    sctx.font = '700 108px "Manrope", "Helvetica Neue", Arial, sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    (sctx as any).letterSpacing = '22px';
    sctx.fillText('GAIWAL', 512, 84);
    const signTex = new THREE.CanvasTexture(sign);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, transparent: true, color: new THREE.Color('#fff1d6'), opacity: 0.0, depthWrite: false });
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(22, 3.4), signMat);
    signMesh.position.set(0, T.top + 4.5, 13 - 2.5 + 0.05);
    crown.add(signMesh);
    const signW = signMesh.clone();
    signW.rotation.y = -Math.PI / 2;
    signW.position.set(-19 + 2.5 - 0.05, T.top + 4.5, 0);
    signW.scale.set(0.9, 0.9, 1);
    crown.add(signW);
    (crown as any).signMat = signMat;
  }
  tower.add(crown);

  // site hoarding
  const hoardMat = new THREE.MeshStandardMaterial({ color: '#e9ecef', roughness: 0.7 });
  const hoard = new THREE.Mesh(
    (() => {
      const b = new FacadeBatch();
      b.prism(rect(0, 2, 84, 62), 0, 2.6, 0);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      return g;
    })(),
    hoardMat,
  );
  hoard.castShadow = true;
  scene.add(hoard);

  // tower crane
  const lattice = TX.latticeTexture(o.aniso);
  const craneMat = new THREE.MeshStandardMaterial({ color: '#f2b21b', alphaMap: lattice, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, metalness: 0.3 });
  const crane = new THREE.Group();
  const mastG = new THREE.BoxGeometry(2.2, 1, 2.2);
  mastG.translate(0, 0.5, 0);
  {
    const uv = mastG.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 1);
  }
  const mastMat = craneMat.clone();
  mastMat.alphaMap = lattice.clone();
  mastMat.alphaMap.wrapS = mastMat.alphaMap.wrapT = THREE.RepeatWrapping;
  const mast = new THREE.Mesh(mastG, mastMat);
  crane.add(mast);
  const jibPivot = new THREE.Group();
  const jibG = new THREE.BoxGeometry(62, 2, 1.8);
  jibG.translate(14, 0, 0);
  const jibUv = jibG.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < jibUv.count; i++) jibUv.setX(i, jibUv.getX(i) * 30);
  const jib = new THREE.Mesh(jibG, craneMat);
  const counter = new THREE.Mesh(new THREE.BoxGeometry(5, 2.6, 3), new THREE.MeshStandardMaterial({ color: '#6f6f6f', roughness: 0.8 }));
  counter.position.set(-14, -0.6, 0);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 2.6), new THREE.MeshStandardMaterial({ color: '#f5f5f0', roughness: 0.4 }));
  cab.position.set(2.2, -1.6, 0);
  const hookLine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 4), new THREE.MeshStandardMaterial({ color: '#222' }));
  hookLine.geometry.translate(0, -0.5, 0);
  hookLine.position.set(30, -1, 0);
  jibPivot.add(jib, counter, cab, hookLine);
  crane.add(jibPivot);
  crane.position.set(25, 0, -19);
  crane.traverse((m) => ((m as THREE.Mesh).castShadow = true));
  scene.add(crane);
  await yieldMain();

  /* ===================== blueprint line work ===================== */
  // site plan + Vastu compass, drawn on the ground
  const planPos: number[] = [], planDraw: number[] = [];
  const seg = (a: number[], b: number[], d0: number, d1: number) => {
    planPos.push(...a, ...b);
    planDraw.push(d0, d1);
  };
  const y0 = 0.3;
  // survey grid
  for (let i = -6; i <= 6; i++) {
    const d = 0.05 + ((i + 6) / 12) * 0.2;
    seg([i * 10, y0, -60], [i * 10, y0, 64], d, d + 0.12);
    seg([-70, y0, i * 10], [70, y0, i * 10], d + 0.05, d + 0.17);
  }
  // plot, podium and tower outlines
  const outline = (poly: V2[], d0: number, d1: number) => {
    const per = poly.reduce((s, p, i) => s + Math.hypot(poly[(i + 1) % poly.length][0] - p[0], poly[(i + 1) % poly.length][1] - p[1]), 0);
    let acc = 0;
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
      seg([p[0], y0 + 0.02, p[1]], [q[0], y0 + 0.02, q[1]], d0 + (acc / per) * (d1 - d0), d0 + ((acc + len) / per) * (d1 - d0));
      acc += len;
    });
  };
  outline(rect(0, 2, 84, 62), 0.3, 0.5);
  outline(podiumFoot, 0.45, 0.62);
  outline(foot, 0.6, 0.75);
  // compass rose (Vastu: the cardinal axes)
  const R = 48;
  for (let k = 0; k < 96; k++) {
    const a0 = (k / 96) * Math.PI * 2, a1 = ((k + 1) / 96) * Math.PI * 2;
    seg([Math.cos(a0) * R, y0 + 0.04, Math.sin(a0) * R], [Math.cos(a1) * R, y0 + 0.04, Math.sin(a1) * R], 0.7 + (k / 96) * 0.15, 0.7 + ((k + 1) / 96) * 0.15);
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const len = k % 2 === 0 ? R + 14 : R * 0.6;
    seg([0, y0 + 0.05, 0], [Math.cos(a) * len, y0 + 0.05, Math.sin(a) * len], 0.82, 0.98);
  }
  const planMat = blueprintMaterial('#9cc4e8', 0.9);
  const plan = new THREE.LineSegments(lineGeo(planPos, planDraw), planMat);
  plan.renderOrder = 5;
  scene.add(plan);

  // tower wireframe: floor outlines and corner verticals, drawn bottom to top
  const wirePos: number[] = [], wireDraw: number[] = [];
  const H = T.top + 16;
  for (let f = 0; f <= T.floors; f++) {
    const y = T.podiumH + f * T.floorH;
    foot.forEach((p, i) => {
      const q = foot[(i + 1) % foot.length];
      wirePos.push(p[0], y, p[1], q[0], y, q[1]);
      wireDraw.push(y / H, y / H);
    });
  }
  foot.forEach((p) => {
    wirePos.push(p[0], T.podiumH, p[1], p[0], H, p[1]);
    wireDraw.push(T.podiumH / H, 1);
  });
  [0, 6, T.podiumH].forEach((y) =>
    podiumFoot.forEach((p, i) => {
      const q = podiumFoot[(i + 1) % podiumFoot.length];
      wirePos.push(p[0], y, p[1], q[0], y, q[1]);
      wireDraw.push(y / H, y / H);
    }),
  );
  podiumFoot.forEach((p) => {
    wirePos.push(p[0], 0, p[1], p[0], T.podiumH, p[1]);
    wireDraw.push(0, T.podiumH / H);
  });
  const wireMat = blueprintMaterial('#a8cdee', 0.85);
  const wire = new THREE.LineSegments(lineGeo(wirePos, wireDraw), wireMat);
  wire.renderOrder = 6;
  scene.add(wire);

  /* ===================== per-frame state ===================== */
  const state = {
    plan: 0,
    planOpacity: 0,
    dissolve: 0,
    wire: 0,
    wireOpacity: 0,
    frame: 0, // 0..1 structure height
    skin: 0, // 0..1 facade height
    crane: 0,
    hoarding: 0,
    night: 0,
  };

  let craneYaw = 0.8;
  const update = (dt: number, time: number) => {
    planMat.uniforms.uDraw.value = state.plan * 1.02;
    planMat.uniforms.uOpacity.value = state.planOpacity;
    plan.visible = state.planOpacity > 0.001;
    wireMat.uniforms.uDraw.value = state.wire * 1.02;
    wireMat.uniforms.uOpacity.value = state.wireOpacity;
    wire.visible = state.wireOpacity > 0.001;

    oldMat.uniforms.uDissolve.value = state.dissolve;
    oldBuilding.visible = state.dissolve < 0.999;

    const frameH = state.frame <= 0 ? -1 : T.podiumH + state.frame * (T.top - T.podiumH) + (state.frame > 0.999 ? 20 : 0);
    const podiumFrame = state.frame <= 0 ? -1 : Math.min(T.podiumH, state.frame * 6 * T.podiumH);
    frameCut.uCut.value = Math.max(podiumFrame, frameH);
    core.visible = slabs.visible = cols.visible = state.frame > 0;
    const skinH = state.skin <= 0 ? -1 : state.skin * (T.top + 18);
    [shopMat, podOffice, skinMat].forEach((m) => (m.uniforms.uCut.value = skinH));
    bandCut.uCut.value = pierCut.uCut.value = finCut.uCut.value = deckCut.uCut.value = canopyCut.uCut.value = skinH;
    tower.visible = state.frame > 0 || state.skin > 0;
    crown.visible = state.skin > 0.97;
    // the concrete frame hides behind the finished skin; keep it from poking through the glass
    if (state.skin > 0.999) core.visible = cols.visible = false;

    crane.visible = state.crane > 0.01;
    if (crane.visible) {
      const h = Math.max(40, frameH + 22);
      mast.scale.y = h;
      mastMat.alphaMap!.repeat.set(1, h / 2.2);
      jibPivot.position.y = h;
      craneYaw += dt * 0.12;
      jibPivot.rotation.y = craneYaw;
      hookLine.scale.y = Math.max(4, h * 0.45);
      crane.position.y = (state.crane - 1) * 6; // sinks away when dismantled
    }
    hoard.visible = state.hoarding > 0.01;

    // night: lamps, car lights, crown
    const n = state.night;
    lampGlow.opacity = THREE.MathUtils.smoothstep(n, 0.25, 0.8);
    poolMat.opacity = 0.12 * THREE.MathUtils.smoothstep(n, 0.35, 0.9);
    headMat.opacity = tailMat.opacity = THREE.MathUtils.smoothstep(n, 0.2, 0.7);
    // the name reads as cast bronze by day and is softly backlit at night
    (crown as any).signMat.opacity = 0.9;
    (crown as any).signMat.color.set(n > 0.5 ? '#f3e6cc' : '#b89a6e').multiplyScalar(0.55 + 0.75 * THREE.MathUtils.smoothstep(n, 0.4, 0.9));

    updateCars(dt);
    if (water?.material?.uniforms?.time) water.material.uniforms.time.value += dt * 0.6;
    planMat.uniforms.uTime.value = wireMat.uniforms.uTime.value = time;
  };

  const setSun = (dir: THREE.Vector3, color: THREE.Color) => {
    if (water?.material?.uniforms?.sunDirection) {
      water.material.uniforms.sunDirection.value.copy(dir);
      water.material.uniforms.sunColor.value.copy(color);
    }
  };

  return { state, update, setSun, water };
}
