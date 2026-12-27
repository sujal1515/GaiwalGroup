// Physically based facade material.
// Each facade vertex carries aFac = (u metres along the face, v metres up, building seed, unused).
// The fragment shader draws mullions, spandrels, punched windows, sills, grilles, AC units and
// weathering, and "interior-maps" a real room behind every pane: the view ray is traced into a
// box per window, so walls, floor, ceiling, blinds and lights shift with parallax like real rooms.
import * as THREE from 'three';

export const FACADE = {
  CURTAIN: 0, // unitised glass curtain wall (flagship, modern towers)
  RESI: 1, // painted concrete with punched windows and chajjas (typical Mumbai housing)
  OFFICE: 2, // ribbon glazing with stone bands
  OLD: 3, // weathered 1970s society block with grilles
  SHOP: 4, // double-height shopfronts at podium level
} as const;

export type SharedUniforms = {
  uNight: { value: number }; // 0 day -> 1 night: how many rooms are lit, how bright
  uDay: { value: number }; // daylight reaching interiors
  uTime: { value: number };
  uGrime: { value: THREE.Texture };
  uConcreteN: { value: THREE.Texture };
};

const common = /* glsl */ `
varying vec3 vWPos;
varying vec3 vWNrm;
varying vec4 vFac;
uniform float uNight;
uniform float uDay;
uniform float uTime;
uniform float uCut;
uniform float uDissolve;
uniform float uLitBias;
uniform sampler2D uGrime;
uniform sampler2D uConcreteN;

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h11(float x) { return fract(sin(x * 91.3458) * 47453.5453); }
float aaStep(float e, float x) { float w = fwidth(x) * 0.75; return smoothstep(e - w, e + w, x); }
float band(float lo, float hi, float x) { return aaStep(lo, x) * (1.0 - aaStep(hi, x)); }

vec3 roomAvg(float office) {
  float litFrac = clamp(uNight * (0.44 + uLitBias) - 0.12, 0.0, 1.0);
  vec3 lc = office > 0.5 ? vec3(0.95, 0.98, 1.0) : vec3(1.0, 0.8, 0.56);
  return lc * litFrac * 0.3 + vec3(0.62, 0.6, 0.56) * uDay * 0.1;
}
// how much a window grid has shrunk below a few pixels (0 = crisp, 1 = average it)
float gridFade(vec2 g) {
  float px = 1.0 / max(max(fwidth(g.x), fwidth(g.y)), 1e-5);
  return smoothstep(7.0, 2.0, px);
}
// ray-traced room behind a pane. wf: position inside the pane (0..1), dims: room size in metres
vec3 room(vec2 wf, vec2 rid, vec3 V, vec3 N, vec3 dims, float office, out float lit) {
  vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N));
  vec3 rd = vec3(dot(V, T), V.y, -dot(V, N));
  rd /= dims * 0.5;
  rd += vec3(1e-5);
  vec3 ro = vec3(wf * 2.0 - 1.0, -1.0);
  vec3 tt = (sign(rd) - ro) / rd;
  float t = min(min(tt.x, tt.y), tt.z);
  vec3 p = ro + rd * t;

  float r1 = h21(rid), r2 = h21(rid + 17.1), r3 = h21(rid + 41.7), r4 = h21(rid * 1.7 + 3.3);
  // lit rooms: more as night falls, clustered by floor like real occupancy
  float floorBias = h11(rid.y * 3.1 + vFac.z) * 0.35;
  lit = step(r1 + floorBias * 0.6, uNight * (0.44 + uLitBias));

  vec3 wallA = mix(vec3(0.82, 0.78, 0.72), vec3(0.72, 0.66, 0.58), r2);
  vec3 wallB = mix(wallA, vec3(0.55, 0.6, 0.64), step(0.8, r3));
  vec3 floorC = mix(vec3(0.34, 0.22, 0.14), vec3(0.62, 0.6, 0.56), step(0.55, r3));
  vec3 ceilC = vec3(0.88);
  if (office > 0.5) { wallB = vec3(0.74, 0.76, 0.78); floorC = vec3(0.32, 0.34, 0.36); }

  vec3 c;
  float ao = 1.0;
  if (t == tt.z) {
    c = wallB;
    // furniture silhouettes against the back wall: sofa / desks / shelves
    float fx = p.x * 0.5 + 0.5;
    if (p.y < -0.45 && abs(fx - (0.3 + r4 * 0.4)) < 0.22) c *= 0.35;
    if (office < 0.5 && p.y > -0.1 && p.y < 0.35 && abs(fx - (0.75 - r2 * 0.5)) < 0.12) c = mix(c, vec3(0.2, 0.25, 0.3), 0.8); // artwork
    ao = 0.8;
  } else if (t == tt.y) {
    c = p.y < 0.0 ? floorC : ceilC;
    if (p.y > 0.0) {
      // ceiling light fixture
      float d = length(p.xz - vec2(0.0, 0.2));
      c += lit * vec3(6.0, 5.2, 4.0) * smoothstep(0.32, 0.0, d);
    }
  } else {
    c = wallA * 0.9;
  }
  // depth falloff and corner occlusion
  float depth = p.z * 0.5 + 0.5;
  ao *= 1.0 - 0.25 * pow(max(abs(p.x), abs(p.y)), 6.0);
  vec3 lightCol = office > 0.5 ? vec3(0.95, 0.98, 1.0) : (r2 > 0.78 ? vec3(0.92, 0.95, 1.0) : mix(vec3(1.0, 0.72, 0.45), vec3(1.0, 0.84, 0.62), r4));
  float lightAmt = lit * (office > 0.5 ? 1.5 : 1.25) * mix(1.0, 0.55, depth);
  vec3 dayAmt = vec3(uDay * 0.22 * mix(1.0, 0.45, depth));
  c *= (lightCol * lightAmt + dayAmt) * ao;

  // blinds / curtains, partially drawn
  float blind = r3 > 0.45 ? mix(0.35, 1.05, r2) : 1.2;
  if (wf.y > blind) {
    vec3 fab = office > 0.5 ? vec3(0.82, 0.83, 0.8) : mix(vec3(0.86, 0.8, 0.7), vec3(0.62, 0.5, 0.42), r4);
    float pleat = 0.85 + 0.15 * sin(wf.x * 90.0);
    c = fab * pleat * (lightCol * lit * 0.9 + uDay * 0.35);
  }
  return c;
}
`;

const vertexDecl = /* glsl */ `
attribute vec4 aFac;
varying vec3 vWPos;
varying vec3 vWNrm;
varying vec4 vFac;
`;

const vertexMain = /* glsl */ `
#include <worldpos_vertex>
{
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  #endif
  vWPos = wp.xyz;
  vWNrm = normalize(mat3(modelMatrix) * objectNormal);
  vFac = aFac;
}
`;

// computed once, then written into the standard material's slots
const fragCompute = /* glsl */ `
#include <metalnessmap_fragment>
float fRough = roughnessFactor;
float fMetal = metalnessFactor;
vec3 fEmit = vec3(0.0);
vec3 fNTan = vec3(0.0, 0.0, 1.0);
{
  if (vWPos.y > uCut) discard;
  vec3 N = normalize(vWNrm);
  vec3 V = normalize(vWPos - cameraPosition);
  float NoV = clamp(dot(-V, N), 0.0, 1.0);
  float F = 0.04 + 0.96 * pow(1.0 - NoV, 5.0);
  vec2 uvm = vFac.xy;
  float seed = vFac.z;
  vec4 grime = texture2D(uGrime, uvm / 24.0 + seed * 0.37);
  bool vertical = abs(N.y) < 0.5;

  if (uDissolve > 0.0) {
    float dn = texture2D(uGrime, uvm / 9.0).b * 0.6 + grime.r * 0.4;
    float edge = (dn - uDissolve);
    if (edge < 0.0) discard;
    fEmit += vec3(0.25, 0.55, 1.6) * 6.0 * (1.0 - smoothstep(0.0, 0.035, edge));
  }

  if (!vertical) {
    // roofs / soffits of facade meshes: plain weathered concrete
    diffuseColor.rgb = vec3(0.42, 0.42, 0.41) * (0.75 + 0.35 * grime.r);
    fRough = 0.92; fMetal = 0.0;
  } else {
#if FSTYLE == 0 || FSTYLE == 4
  #if FSTYLE == 0
    vec2 cell = vec2(1.5, 3.6);       // panel width, floor-to-floor
    float spandrel = 0.95;            // opaque band at the slab
  #else
    vec2 cell = vec2(3.0, 5.4);
    float spandrel = 0.6;
  #endif
    vec2 g = uvm / cell;
    vec2 id = floor(g);
    vec2 f = fract(g);
    // mullions (aluminium, slightly proud), transoms at the slab
    float mw = 0.06 / cell.x, mh = 0.07 / cell.y;
    float mull = 1.0 - band(mw, 1.0 - mw, f.x) * band(mh, 1.0 - mh, f.y);
    float span = (1.0 - mull) * (1.0 - aaStep(spandrel / cell.y, f.y));
    float glass = (1.0 - mull) * (1.0 - span);

    vec3 frameC = vec3(0.16, 0.15, 0.14);
    vec3 spanC = vec3(0.07, 0.08, 0.09);
    vec3 glassC = vec3(0.12, 0.16, 0.19);
    diffuseColor.rgb = frameC * mull + spanC * span + glassC * glass;
    fRough = mull * 0.38 + span * 0.22 + glass * 0.035;
    fMetal = mull * 0.9 + span * 0.35 + glass * 0.55;

    // slightly misaligned panels break reflections like a real curtain wall
    vec2 tilt = vec2(h21(id + seed) - 0.5, h21(id.yx + seed * 3.0) - 0.5);
    fNTan = normalize(vec3(tilt * 0.035 * (glass + span), 1.0));

    float lit;
    vec2 wf = vec2(f.x, (f.y - spandrel / cell.y) / (1.0 - spandrel / cell.y));
    vec3 inside = room(clamp(wf, 0.0, 1.0), id + seed * 13.0, V, N, vec3(cell.x, cell.y - spandrel * 0.4, 7.0), FSTYLE == 4 ? 1.0 : 0.0, lit);
  #if FSTYLE == 4
    inside = mix(inside, vec3(1.0, 0.82, 0.6) * (0.9 + uNight * 2.2), 0.35);
  #endif
    float gf = gridFade(g);
    inside = mix(inside, roomAvg(FSTYLE == 4 ? 1.0 : 0.0), gf);
    fEmit += mix(glass, 0.78, gf) * inside * (1.0 - F) * 0.62;
    // dimmed reflections where a lit room sits behind the pane at night
    fMetal = mix(fMetal, fMetal * 0.6, glass * lit * uNight);

#elif FSTYLE == 1 || FSTYLE == 3
  #if FSTYLE == 1
    vec2 cell = vec2(3.2, 3.0);
    vec2 win = vec2(1.7, 1.45);
  #else
    vec2 cell = vec2(3.0, 2.9);
    vec2 win = vec2(1.25, 1.3);
  #endif
    vec2 g = uvm / cell;
    vec2 id = floor(g);
    vec2 f = fract(g);
    // windows stagger per building so blocks don't look stamped
    float off = (h11(seed) - 0.5) * 0.3;
    vec2 wlo = vec2(0.5 - win.x / cell.x * 0.5 + off, 0.34);
    vec2 whi = wlo + win / cell;
    float inWin = band(wlo.x, whi.x, f.x) * band(wlo.y, whi.y, f.y);
    vec2 wf = (f - wlo) / (whi - wlo);
    float fr = 0.07;
    float frame = inWin * (1.0 - band(fr, 1.0 - fr, wf.x) * band(fr, 1.0 - fr, wf.y));
    float pane = inWin - frame;
    float chajja = band(whi.y + 0.02, whi.y + 0.07, f.y) * band(wlo.x - 0.06, whi.x + 0.06, f.x);
    float sill = band(wlo.y - 0.035, wlo.y, f.y) * band(wlo.x - 0.03, whi.x + 0.03, f.x);
    float shadowUnder = band(whi.y - 0.12, whi.y, f.y) * inWin;

    // paint colour per building (Mumbai palette), faded by sun and monsoon
    float pc = h11(seed * 7.0);
    vec3 paint = pc < 0.2 ? vec3(0.80, 0.78, 0.73) : pc < 0.38 ? vec3(0.80, 0.72, 0.58) : pc < 0.52 ? vec3(0.76, 0.60, 0.52)
               : pc < 0.68 ? vec3(0.64, 0.65, 0.66) : pc < 0.82 ? vec3(0.82, 0.74, 0.52) : vec3(0.52, 0.62, 0.60);
  #if FSTYLE == 3
    paint = mix(paint, vec3(0.55, 0.53, 0.48), 0.45);
    float grimeAmt = 0.75;
  #else
    float grimeAmt = 0.4;
  #endif
    // rain streaks run down from sills and chajjas
    float underWin = band(wlo.x - 0.02, whi.x + 0.02, f.x) * (1.0 - aaStep(wlo.y, f.y));
    float streak = grime.g * (0.35 + underWin * 0.9);
    vec3 wall = paint * mix(1.0, 0.62, grime.r * grimeAmt) * (1.0 - streak * grimeAmt * 0.55);
    wall *= 0.93 + grime.b * 0.12;

    // split AC units beside some windows
    float ac = step(h21(id + seed * 5.0), 0.16) * band(whi.x + 0.05, whi.x + 0.05 + 0.85 / cell.x, f.x) * band(wlo.y, wlo.y + 0.55 / cell.y, f.y);
    float acGrille = ac * step(0.5, fract(f.y * cell.y * 14.0));

    vec3 frameC = vec3(0.72, 0.72, 0.7);
    vec3 glassC = vec3(0.10, 0.12, 0.13);
    diffuseColor.rgb = wall * (1.0 - inWin) + frameC * frame + glassC * pane;
    diffuseColor.rgb = mix(diffuseColor.rgb, paint * 1.08, chajja + sill);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.86, 0.83) * (1.0 - acGrille * 0.5), ac);
    diffuseColor.rgb *= 1.0 - shadowUnder * 0.35;
    fRough = mix(0.9, 0.08, pane) * (1.0 - frame) + frame * 0.5;
    fMetal = pane * 0.3 + frame * 0.6;

  #if FSTYLE == 3
    // steel window grilles
    vec2 gr = fract(wf * vec2(5.0, 4.0));
    float grille = pane * (1.0 - band(0.09, 0.91, gr.x) * band(0.09, 0.91, gr.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.08, 0.08), grille);
    pane *= 1.0 - grille;
    fRough = mix(fRough, 0.6, grille);
  #endif

    float lit;
    vec3 inside = room(clamp(wf, 0.0, 1.0), id + seed * 13.0, V, N, vec3(cell.x * 1.1, cell.y, 4.5), 0.0, lit);
    float gf = gridFade(g);
    inside = mix(inside, roomAvg(0.0), gf);
    fEmit += mix(pane, 0.24, gf) * inside * (1.0 - F) * 0.75;
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(wall, glassC, 0.5) * mix(1.0, 0.55, uNight), gf * 0.85);
    // wall micro-relief
    vec3 cn = texture2D(uConcreteN, uvm / 4.0).xyz * 2.0 - 1.0;
    fNTan = normalize(mix(vec3(0.0, 0.0, 1.0), cn, (1.0 - inWin) * 0.6));

#elif FSTYLE == 2
    vec2 cell = vec2(2.4, 3.9);
    vec2 g = uvm / cell;
    vec2 id = floor(g);
    vec2 f = fract(g);
    float ribbon = band(0.28, 0.93, f.y);
    float mw = 0.05 / cell.x;
    float mull = ribbon * (1.0 - band(mw, 1.0 - mw, f.x));
    float pane = ribbon - mull;
    vec3 stone = vec3(0.70, 0.67, 0.62) * (0.85 + grime.r * 0.25) * (1.0 - grime.g * 0.12);
    diffuseColor.rgb = stone * (1.0 - ribbon) + vec3(0.2, 0.2, 0.21) * mull + vec3(0.1, 0.13, 0.15) * pane;
    fRough = mix(0.75, 0.05, pane) * (1.0 - mull) + mull * 0.35;
    fMetal = pane * 0.5 + mull * 0.8;
    vec2 tilt = vec2(h21(id + seed) - 0.5, h21(id.yx - seed) - 0.5);
    fNTan = normalize(vec3(tilt * 0.03 * pane, 1.0));
    float lit;
    vec3 inside = room(clamp(vec2(f.x, (f.y - 0.28) / 0.65), 0.002, 0.998), id + seed * 13.0, V, N, vec3(cell.x, cell.y, 10.0), 1.0, lit);
    float gf = gridFade(g);
    inside = mix(inside, roomAvg(1.0), gf);
    fEmit += mix(pane, 0.6, gf) * inside * (1.0 - F) * 0.6;
#endif
  }
}
`;

const fragNormal = /* glsl */ `
#include <normal_fragment_maps>
{
  vec3 Nw = normalize(vWNrm);
  if (abs(Nw.y) < 0.5) {
    vec3 Tw = normalize(cross(vec3(0.0, 1.0, 0.0), Nw));
    vec3 Bw = vec3(0.0, 1.0, 0.0);
    vec3 nw = normalize(Tw * fNTan.x + Bw * fNTan.y + Nw * fNTan.z);
    normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);
  }
}
`;

export function facadeMaterial(style: number, shared: SharedUniforms, extra: { cut?: number; litBias?: number } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0 });
  const own = {
    uCut: { value: extra.cut ?? 1e6 },
    uDissolve: { value: 0 },
    uLitBias: { value: extra.litBias ?? 0 },
  };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, own);
    s.defines = { ...(s.defines || {}), FSTYLE: style };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + vertexDecl)
      .replace('#include <worldpos_vertex>', vertexMain);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + common)
      .replace('#include <metalnessmap_fragment>', fragCompute + '\nroughnessFactor = fRough;\nmetalnessFactor = fMetal;')
      .replace('#include <normal_fragment_maps>', fragNormal)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += clamp(fEmit, vec3(0.0), vec3(8.0));');
  };
  mat.customProgramCacheKey = () => 'facade' + style;
  return { mat, uniforms: own };
}
