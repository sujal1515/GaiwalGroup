// Two towers of the group's own, going up floor by floor while the hero film looks across at the city
// (client, Dec 2026). They wear the logo's colours: lighter blue at the foot, dark navy at the top.
// Each floor is set down as a bare concrete frame; the glass follows a few floors behind; a crane climbs along.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { logoInk } from '../../data/logo';

type V2 = [number, number];
const HIDDEN = 9; // the lowest floors stand behind the seafront, so the gradient starts above them
const FLOOR = 3.9, BEHIND = 4; // storey height, and how many floors the glass trails the frame
const TOWERS = [
  { at: [-221, -2419] as V2, turn: 0.5, w: 46, d: 33, floors: 56, from: 0, to: 0.96 },
  { at: [-166, -2512] as V2, turn: 0.5, w: 40, d: 32, floors: 47, from: 0.1, to: 1 },
];
const EYE: V2 = [130, -1870]; // where the film ends, looking at them

/** would a building here stand on one of the plots, or tall in front of it as the film ends? */
export function inTheWay(poly: V2[], h: number) {
  const x = poly.reduce((a, p) => a + p[0], 0) / poly.length, z = poly.reduce((a, p) => a + p[1], 0) / poly.length;
  return TOWERS.some(({ at }) => {
    if (Math.hypot(x - at[0], z - at[1]) < 52) return true;
    const dx = at[0] - EYE[0], dz = at[1] - EYE[1], l = Math.hypot(dx, dz);
    const along = ((x - EYE[0]) * dx + (z - EYE[1]) * dz) / l, off = Math.abs((x - EYE[0]) * dz - (z - EYE[1]) * dx) / l;
    return along > 0 && along < l && off < 40 && h > 42;
  });
}

const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return 1 - (1 - t) ** 3; };

/** a plan with rounded corners, raised to a height */
function plate(w: number, d: number, r: number, h: number, seg = 5) {
  const s = new THREE.Shape(), x = w / 2, y = d / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: seg });
  g.rotateX(-Math.PI / 2);
  return g;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z);

/** one bay of glass: a pane, its frame, and a slightly different pane beside it */
function glassTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 128, 64);
  x.fillStyle = '#dfe6f2'; x.fillRect(64, 0, 64, 64);
  x.fillStyle = '#8f9bb8';
  for (const u of [0, 64]) x.fillRect(u, 0, 5, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 3.2, 1);
  t.anisotropy = 8;
  return t;
}

export function risingTowers(scene: THREE.Scene, metal: THREE.Material) {
  const glassMat = new THREE.MeshStandardMaterial({ map: glassTexture(), roughness: 0.3, metalness: 0.15 });
  const slabMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const rawMat = new THREE.MeshStandardMaterial({ color: '#bdb8ae', roughness: 0.95 });
  const ink = logoInk.stops.map(([at, c]) => ({ at, c: new THREE.Color(c) }));
  /** the logo's own gradient, k 0 at the foot, 1 at the top */
  const shade = (k: number) => {
    const y = 1 - k, i = y < ink[1].at ? 0 : 1, a = ink[i], b = ink[i + 1];
    return a.c.clone().lerp(b.c, (y - a.at) / (b.at - a.at));
  };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), none = new THREE.Matrix4().makeScale(0, 0, 0);

  const all = TOWERS.map((t) => {
    const group = new THREE.Group();
    group.position.set(t.at[0], 1.2, t.at[1]);
    group.rotation.y = t.turn;
    scene.add(group);
    const glass = new THREE.InstancedMesh(plate(t.w, t.d, 6, FLOOR - 0.7), glassMat, t.floors);
    const slab = new THREE.InstancedMesh(plate(t.w + 1.8, t.d + 1.8, 6.9, 0.7), slabMat, t.floors + 1);
    const cols: THREE.BufferGeometry[] = [box(t.w * 0.34, FLOOR, t.d * 0.36, 0, FLOOR / 2, 0)]; // the core
    for (const x of [-0.42, -0.14, 0.14, 0.42]) for (const z of [-0.4, 0.4]) cols.push(box(1, FLOOR, 1, x * t.w, FLOOR / 2, z * t.d));
    const raw = new THREE.InstancedMesh(mergeGeometries(cols)!, rawMat, t.floors);
    const pale = new THREE.Color('#dfe7f5');
    for (let i = 0; i <= t.floors; i++) {
      const c = shade(Math.max(0, (i - HIDDEN) / (t.floors - HIDDEN))).multiplyScalar(0.72); // daylight lifts it back to the logo's own blues
      if (i < t.floors) glass.setColorAt(i, c);
      slab.setColorAt(i, c.clone().lerp(pale, 0.3));
    }
    for (const im of [glass, slab, raw]) { im.frustumCulled = false; group.add(im); }

    // the crane: a mast beside the tower, a jib that swings slowly as it works
    const mast = new THREE.Mesh(box(2, 1, 2, 0, 0.5, 0), metal), arm = new THREE.Group();
    mast.position.set(t.w / 2 + 3.2, 0, 0);
    arm.add(new THREE.Mesh(mergeGeometries([box(46, 1.5, 1.4, 17, 0, 0), box(6, 4, 3, -8, -1.6, 0), box(1.2, 9, 1.2, 0, 4.5, 0), box(0.35, 16, 0.35, 32, -8, 0), box(5, 1, 2.4, 32, -16, 0)])!, metal));
    arm.position.copy(mast.position);
    group.add(mast, arm);
    // the finished crown: a glass screen around the roof
    const crown = new THREE.Mesh(plate(t.w - 3, t.d - 3, 4.6, 7), new THREE.MeshStandardMaterial({ color: shade(1).multiplyScalar(0.72), roughness: 0.3, metalness: 0.15 }));
    crown.position.y = t.floors * FLOOR + 0.7;
    group.add(crown);
    return { ...t, group, glass, slab, raw, mast, arm, crown };
  });

  let last = -1;
  /** k: 0 bare ground, 1 both finished */
  return (k: number) => {
    if (k === last) return;
    last = k;
    for (const t of all) {
      const at = Math.min(1, Math.max(0, (k - t.from) / (t.to - t.from))) * (t.floors + BEHIND + 3); // floors laid so far
      t.group.visible = at > 0;
      const taper = (i: number) => 1 - 0.14 * (i / t.floors) ** 2.4; // drawing in gently towards the top
      const put = (im: THREE.InstancedMesh, i: number, y: number, w: number, h: number) => im.setMatrixAt(i, w > 0 && h > 0.01 ? m.compose(p.set(0, y, 0), q, s.set(w, h, w)) : none);
      for (let i = 0; i <= t.floors; i++) {
        const a = ease(at - i), g = ease((at - i - BEHIND) / 1.6), drop = (1 - a) * 9, w = taper(i); // each slab is lowered into place
        put(t.slab, i, i * FLOOR + drop, a > 0 ? w : 0, 1);
        if (i === t.floors) break;
        put(t.raw, i, i * FLOOR, a > 0.6 ? w * 0.97 : 0, ease((at - i - 0.4) / 0.6));
        put(t.glass, i, i * FLOOR + 0.7, w, g);
      }
      for (const im of [t.slab, t.raw, t.glass]) im.instanceMatrix.needsUpdate = true;
      const top = Math.min(t.floors, at) * FLOOR;
      t.mast.scale.y = top + 20;
      t.arm.position.y = top + 20;
      t.arm.rotation.y = 0.6 + k * 2.2 * (t.from ? -1 : 1);
      t.crown.scale.y = Math.max(0.001, ease((at - t.floors - BEHIND) / 3));
      t.crown.visible = at > t.floors + BEHIND;
    }
  };
}
