// The hero film's sky (client, Dec 2026: "natural and realistic"): a clear Mumbai morning after the rains.
// Deep blue overhead paling into sea haze, small fair-weather cumulus with sunlit tops and soft grey bases,
// and a trace of high cirrus. The clouds are real volumes, lit through by marching towards the sun; that is
// far too slow to do every frame, so the whole sky is worked out once into a picture and then only looked up.
import * as THREE from 'three';

const W = 12288, H = 1536;
/** the sea haze meets the sky in this colour, so far things fade into it */
export const HAZE = new THREE.Color(0.93, 1.27, 1.62);

const COMMON = /* glsl */ `
  float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float vn(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  const mat3 R = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
  float fbm(vec3 p, int oct) { float s = 0.0, a = 0.5, n = 0.0; for (int i = 0; i < 6; i++) { if (i >= oct) break; s += a * vn(p); n += a; p = R * p * 2.03; a *= 0.5; } return s / n; }`;

const BAKE = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform vec3 uSun, uHaze;
  uniform vec2 uSeed;
  ${COMMON}
  const float BASE = 1050.0, DEPTH = 1250.0;
  float density(vec3 p, float alt, int oct) {
    float h = (alt - BASE) / DEPTH;
    if (h < 0.0 || h > 1.0) return 0.0;
    vec3 q = p + vec3(uSeed.x, 0.0, uSeed.y);
    float cov = smoothstep(0.52, 0.74, fbm(vec3(q.xz / 5200.0, 3.7).xzy, 3));
    if (cov <= 0.0) return 0.0;
    float top = mix(0.12, 0.85, cov);
    float body = smoothstep(0.0, 0.06, h) * (1.0 - smoothstep(top * 0.45, top, h));
    float n = fbm(q / vec3(620.0, 500.0, 620.0), oct); // billows
    float m = clamp((n + 0.42 * cov - 0.62) * 4.2, 0.0, 1.0) * body;
    if (m <= 0.0 || oct < 5) return m;
    // finer curls eat into the edges, wispier at the base and crisper at the top
    float e = fbm(q / 95.0 + 7.0, 4);
    return clamp((m - e * 0.42 * (1.0 - m)) * 1.5, 0.0, 1.0);
  }
  void main() {
    float y = vUv.y * vUv.y, a = (vUv.x - 0.5) * 6.28318530718, c = sqrt(max(0.0, 1.0 - y * y));
    vec3 d = vec3(cos(a) * c, y, sin(a) * c);
    float mu = dot(d, uSun);
    // clear air: more of it, and more haze, towards the horizon
    vec3 zenith = vec3(0.13, 0.36, 0.98), mid = vec3(0.34, 0.76, 1.5);
    vec3 col = mix(mid, zenith, 1.0 - exp(-y * 3.1));
    col = mix(col, uHaze, exp(-y * 9.5));
    col *= 1.0 + 0.16 * mu;                       // brighter on the sun's side
    vec3 clear = col;
    vec3 sunCol = vec3(1.0, 0.94, 0.85) * 3.1;
    // cirrus, combed out by the wind
    if (y > 0.02) {
      vec2 q = d.xz / y * 8.0;
      float w = fbm(vec3(q.x * 0.05 + q.y * 0.02, q.y * 0.16, 1.0) + 0.6 * fbm(vec3(q * 0.06, 5.0), 3), 5);
      col = mix(col, vec3(1.75, 1.85, 1.95), smoothstep(0.55, 0.85, w) * 0.2 * smoothstep(0.03, 0.2, y));
    }
    // cumulus
    if (y > 0.012) {
      float t0 = BASE / y, t1 = (BASE + DEPTH) / y;
      t1 = min(t1, t0 + 9000.0);
      if (t0 < 60000.0) {
        const int N = 200;
        float dt = (t1 - t0) / float(N), t = t0 + dt * 0.5, T = 1.0;
        vec3 L = vec3(0.0);
        float g1 = 0.5, g2 = -0.25;
        float ph = 0.6 * (1.0 - g1 * g1) / pow(1.0 + g1 * g1 - 2.0 * g1 * mu, 1.5) + 0.4 * (1.0 - g2 * g2) / pow(1.0 + g2 * g2 - 2.0 * g2 * mu, 1.5);
        for (int i = 0; i < N; i++) {
          vec3 p = d * t;
          float rho = density(p, p.y, 6);
          if (rho > 0.002) {
            float od = 0.0, s = 45.0;
            vec3 lp = p;
            for (int k = 0; k < 6; k++) { lp += uSun * s; od += density(lp, lp.y, 4) * s; s *= 1.55; }
            float sig = 0.011;
            float beer = max(exp(-od * sig), 0.42 * exp(-od * sig * 0.22)); // light scattered many times reaches deeper
            float hh = clamp((p.y - BASE) / DEPTH, 0.0, 1.0);
            vec3 amb = mix(vec3(0.62, 0.76, 0.98), vec3(1.02, 1.22, 1.5), smoothstep(0.0, 0.6, hh));
            vec3 lit = sunCol * beer * (0.55 + 0.45 * ph) + amb * 0.72;
            float k2 = exp(-rho * sig * dt);
            L += T * (1.0 - k2) * lit;
            T *= k2;
            if (T < 0.01) break;
          }
          t += dt;
        }
        float far = 1.0 - exp(-pow(t0 / 24000.0, 1.3)); // the far ones sink into the haze
        vec3 cloud = L / max(1e-4, 1.0 - T);
        col = mix(col, mix(cloud, clear, far), (1.0 - T) * (1.0 - 0.5 * far));
      }
    }
    gl_FragColor = vec4(col, 1.0);
  }`;

/** works the sky out for a sun direction; returns the material for the sky's box */
export function bakeSky(renderer: THREE.WebGLRenderer, sun: THREE.Vector3, seed: [number, number] = [0, 0]) {
  const w = Math.min(W, renderer.capabilities.maxTextureSize);
  const rt = new THREE.WebGLRenderTarget(w, H, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: sun.clone().normalize() }, uHaze: { value: new THREE.Vector3(HAZE.r, HAZE.g, HAZE.b) }, uSeed: { value: new THREE.Vector2(...seed) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: BAKE, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), cam = new THREE.Camera(), scene = new THREE.Scene();
  quad.frustumCulled = false;
  scene.add(quad);
  // in tiles, so no single draw keeps the graphics card busy for long
  rt.scissorTest = true;
  const auto = renderer.autoClear;
  renderer.autoClear = false;
  for (let x = 0; x < w; x += 512) for (let y = 0; y < H; y += 256) {
    rt.scissor.set(x, y, 512, 256);
    renderer.setRenderTarget(rt);
    renderer.render(scene, cam);
    renderer.getContext().finish();
  }
  renderer.setRenderTarget(null);
  renderer.autoClear = auto;
  mat.dispose();
  return new THREE.ShaderMaterial({
    name: 'ClearSky',
    uniforms: { tSky: { value: rt.texture }, uDrift: { value: 0 }, uSoft: { value: 0 } },
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vDir = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tSky; uniform float uDrift, uSoft; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec2 at = vec2(atan(d.z, d.x) / 6.28318530718 + 0.5 + uDrift, sqrt(max(d.y, 0.0)));
        // read at a fixed sharpness, so the wrap round the compass leaves no seam; in the water's mirror the
        // clouds are spread out, as thousands of small waves do
        vec3 c = textureLod(tSky, at, uSoft * 5.6).rgb;
        if (uSoft > 0.0) for (float k = 1.0; k < 4.0; k++) c += textureLod(tSky, at + vec2(0.0, k * 0.022), 5.6).rgb + textureLod(tSky, vec2(at.x, max(0.0, at.y - k * 0.022)), 5.6).rgb;
        gl_FragColor = vec4(uSoft > 0.0 ? c / 7.0 : c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
