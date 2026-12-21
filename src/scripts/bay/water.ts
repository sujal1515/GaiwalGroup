// Fragment shader for the bay, replacing three's stock Water shading (its mirror render is kept).
// Physically motivated: Schlick Fresnel between a true reflection and a turbid, lit water body;
// four octaves of drifting wave normals that calm with distance (no shimmer on the far water);
// shadow from the deck; tight sun glitter plus a broad sheen.
export const WATER_FRAG = /* glsl */ `
uniform sampler2D mirrorSampler;
uniform float alpha;
uniform float time;
uniform float size;
uniform float distortionScale;
uniform sampler2D normalSampler;
uniform vec3 sunColor;
uniform vec3 sunDirection;
uniform vec3 eye;
uniform vec3 waterColor;
uniform vec3 uAmb;

varying vec4 mirrorCoord;
varying vec4 worldPosition;

#include <common>
#include <packing>
#include <bsdfs>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>

vec2 nrm(vec2 uv) { return texture2D(normalSampler, uv).rg * 2.0 - 1.0; }

void main() {
  #include <logdepthbuf_fragment>
  vec3 toEye = eye - worldPosition.xyz;
  float dist = length(toEye);
  vec3 V = toEye / dist;
  vec2 p = worldPosition.xz * size;
  float t = time;

  // swell, wind waves, chop and ripples, each drifting its own way; small ones fade with distance
  float mid = 1.0 - smoothstep(500.0, 2600.0, dist);
  float fine = 1.0 - smoothstep(90.0, 700.0, dist);
  vec2 s = nrm(p / 290.0 + vec2(t * 0.0032, t * 0.0019)) * 0.5
         + nrm(p / 91.0 + vec2(-t * 0.0075, t * 0.0052)) * 0.42
         + nrm(p / 29.0 + vec2(t * 0.014, -t * 0.011)) * 0.34 * mid
         + nrm(p / 8.3 + vec2(-t * 0.026, -t * 0.021)) * 0.24 * fine;
  s *= mix(1.0, 0.45, smoothstep(300.0, 3800.0, dist));
  vec3 N = normalize(vec3(s.x * 0.32, 1.0, s.y * 0.32));

  float NdV = clamp(dot(N, V), 0.0, 1.0);
  float F = 0.02 + 0.98 * pow(1.0 - NdV, 5.0);

  // reflections smear vertically on moving water; a few taps soften the mirror like real ripples do
  vec2 dis = vec2(s.x * 0.7, s.y * 1.8) * distortionScale * (0.003 + 2.6 / (dist + 50.0));
  vec2 mc = mirrorCoord.xy / mirrorCoord.w;
  vec2 smear = vec2(0.0, 0.004 + 0.009 * (1.0 - NdV));
  vec3 refl = (texture2D(mirrorSampler, mc + dis).rgb * 2.0
             + texture2D(mirrorSampler, mc + dis + smear).rgb
             + texture2D(mirrorSampler, mc + dis - smear * 0.6).rgb
             + texture2D(mirrorSampler, mc + dis * 1.8).rgb) / 5.0;
  // suspended silt dulls the mirror slightly toward warm grey
  float lum = dot(refl, vec3(0.2126, 0.7152, 0.0722));
  refl = mix(refl, vec3(lum) * vec3(1.02, 1.0, 0.95), 0.16);

  float shadow = getShadowMask();
  float NdL = max(dot(N, sunDirection), 0.0);
  // the water body: olive silt lit by the sun and the sky dome
  vec3 body = waterColor * (sunColor * (0.35 + 0.65 * NdL) * mix(0.35, 1.0, shadow) + uAmb);
  // crests turned to the light let a little green through
  float crest = max(dot(s, normalize(sunDirection.xz + 1e-4)), 0.0);
  body += waterColor * vec3(0.3, 0.45, 0.28) * sunColor * crest * 0.35 * shadow;

  vec3 H = normalize(sunDirection + V);
  float NdH = max(dot(N, H), 0.0);
  float glint = pow(NdH, 1800.0) * 70.0 + pow(NdH, 160.0) * 0.9;
  vec3 col = mix(body, refl, F) + sunColor * glint * shadow * (0.05 + F) * step(0.0, sunDirection.y);

  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;
