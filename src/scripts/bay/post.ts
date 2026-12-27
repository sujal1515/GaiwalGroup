// Post-processing: AO -> bloom -> tone mapping -> SMAA/FXAA -> finish (light sharpening, vignette).
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js';

const FinishShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignette: { value: 0.16 },
    uGrain: { value: 0.0 },
    uSharpen: { value: 0.35 },
    uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
    uFringe: { value: 0.0 },
    uWarm: { value: 0 },
    uClear: { value: 0 }, // the film's clear air: deeper darks, a little more colour
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uFringe, uWarm, uSharpen, uClear;
    uniform vec2 uTexel;
    varying vec2 vUv;
    float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 7.13) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c);
      vec2 off = c * r2 * uFringe * 40.0;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv - off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv + off).b;
      // light unsharp mask: gives back the edge crispness that anti-aliasing softens
      vec3 nb = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb
              + texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
      col = max(col + (col - nb * 0.25) * uSharpen, 0.0);
      // gentle split-tone: cool shadows, warm highlights
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, col * vec3(0.96, 1.0, 1.05), (1.0 - l) * 0.25);
      col = mix(col, col * vec3(1.05, 1.0, 0.94), l * (0.15 + uWarm * 0.2));
      vec3 deep = clamp(mix(vec3(l), col, 1.14), 0.0, 1.0);
      col = mix(col, mix(deep, deep * deep * (3.0 - 2.0 * deep), 0.42), uClear);
      col *= 1.0 - uVignette * smoothstep(0.08, 0.55, r2 * 1.4);
      col += (rnd(vUv * 1000.0) - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function createPost(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  quality: 'high' | 'medium' | 'low',
) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 0 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));

  let gtao: GTAOPass | null = null;
  if (quality === 'high') {
    gtao = new GTAOPass(scene, camera, size.x, size.y);
    gtao.updateGtaoMaterial({ radius: 6, distanceExponent: 2, thickness: 4, scale: 1, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    gtao.blendIntensity = 0.85;
    composer.addPass(gtao);
  }

  // bloom is only a faint lift on the night lights: weaker GPUs skip it and keep their frame rate
  const bloom: { strength: number } = quality === 'high' ? new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.3, 0.42, 1.8) : { strength: 0 };
  if (bloom instanceof UnrealBloomPass) composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // SMAA is three passes; integrated graphics and phones get single-pass FXAA instead
  composer.addPass(quality === 'high' ? new SMAAPass() : new FXAAPass());
  const finish = new ShaderPass(FinishShader);
  composer.addPass(finish);

  const setSize = (w: number, h: number) => {
    composer.setSize(w, h);
    const pr = renderer.getPixelRatio();
    finish.uniforms.uTexel.value.set(1 / (w * pr), 1 / (h * pr));
  };
  const setAO = (on: boolean) => {
    if (gtao) gtao.enabled = on;
  };
  return { composer, bloom, finish, setSize, setAO };
}
