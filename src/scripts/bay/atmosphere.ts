// Sky, sun, fog and image-based lighting for one day over Mumbai, dawn to night.
// World axes: east = +x, west (the Arabian Sea) = -x, north = -z.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

type Preset = {
  t: number;
  el: number; // sun elevation, degrees
  az: number; // sun azimuth from north, degrees
  turbidity: number;
  rayleigh: number;
  mie: number;
  sun: string;
  sunI: number;
  hemiSky: string;
  hemiGround: string;
  hemiI: number;
  fog: string;
  fogD: number;
  exposure: number;
  env: number;
  night: number;
  day: number;
  bloom: number;
  clouds: number;
};

// keyed to story progress (0..1)
const PRESETS: Preset[] = [
  // the hero film opens here: first light, the lamps still on
  { t: -0.06, el: -1.6, az: 92, turbidity: 5, rayleigh: 3, mie: 0.005, sun: '#ff8a4a', sunI: 2.2, hemiSky: '#9a86a0', hemiGround: '#241f28', hemiI: 0.5, fog: '#8a6f78', fogD: 0.00017, exposure: 0.6, env: 0.9, night: 0.32, day: 0.25, bloom: 0.045, clouds: 0.3 },
  { t: 0.0, el: 4, az: 96, turbidity: 2.6, rayleigh: 1.7, mie: 0.0032, sun: '#ffb47e', sunI: 3.1, hemiSky: '#d9c4bd', hemiGround: '#38302f', hemiI: 0.42, fog: '#a2959b', fogD: 0.00022, exposure: 0.42, env: 0.85, night: 0.24, day: 0.55, bloom: 0.045, clouds: 0.24 },
  { t: 0.16, el: 17, az: 108, turbidity: 2.6, rayleigh: 1.35, mie: 0.003, sun: '#ffe3c4', sunI: 3.9, hemiSky: '#c6d6ef', hemiGround: '#4a4239', hemiI: 0.55, fog: '#b9bcb8', fogD: 0.00028, exposure: 0.34, env: 0.95, night: 0.03, day: 0.97, bloom: 0.050, clouds: 0.22 },
  { t: 0.38, el: 52, az: 165, turbidity: 3.2, rayleigh: 1.0, mie: 0.003, sun: '#fff5ea', sunI: 4.0, hemiSky: '#bcd2f5', hemiGround: '#5a5248', hemiI: 0.7, fog: '#b9bdbb', fogD: 0.0003, exposure: 0.3, env: 1.0, night: 0.0, day: 1.0, bloom: 0.037, clouds: 0.3 },
  { t: 0.58, el: 26, az: 232, turbidity: 3.8, rayleigh: 1.2, mie: 0.004, sun: '#ffe8cc', sunI: 3.7, hemiSky: '#c3d3ee', hemiGround: '#544a40', hemiI: 0.65, fog: '#c0bbb1', fogD: 0.0003, exposure: 0.32, env: 1.0, night: 0.0, day: 1.0, bloom: 0.045, clouds: 0.36 },
  { t: 0.7, el: 5, az: 258, turbidity: 6, rayleigh: 2.0, mie: 0.007, sun: '#ff9a55', sunI: 3.2, hemiSky: '#f0b896', hemiGround: '#3b2f2c', hemiI: 0.5, fog: '#c29b82', fogD: 0.00032, exposure: 0.42, env: 1.0, night: 0.22, day: 0.6, bloom: 0.087, clouds: 0.42 },
  { t: 0.8, el: -2.5, az: 266, turbidity: 8, rayleigh: 2.6, mie: 0.012, sun: '#ff6e48', sunI: 0.9, hemiSky: '#6f6894', hemiGround: '#1d1a26', hemiI: 0.4, fog: '#3d3a56', fogD: 0.00024, exposure: 0.85, env: 0.7, night: 0.72, day: 0.22, bloom: 0.150, clouds: 0.4 },
  { t: 0.9, el: -14, az: 275, turbidity: 10, rayleigh: 1.0, mie: 0.005, sun: '#8ea6ff', sunI: 0.18, hemiSky: '#2f3a5e', hemiGround: '#0c0d14', hemiI: 0.22, fog: '#141a2c', fogD: 0.0002, exposure: 1.05, env: 0.34, night: 1.0, day: 0.0, bloom: 0.200, clouds: 0.3 },
  { t: 1.0, el: -18, az: 280, turbidity: 10, rayleigh: 1.0, mie: 0.005, sun: '#8ea6ff', sunI: 0.08, hemiSky: '#2a345a', hemiGround: '#0b0c12', hemiI: 0.2, fog: '#121727', fogD: 0.00018, exposure: 1.05, env: 0.3, night: 1.0, day: 0.0, bloom: 0.200, clouds: 0.28 },
];

const nightDomeShader = {
  uniforms: { uNight: { value: 0 }, uTime: { value: 0 } },
  vertexShader: /* glsl */ `
    varying vec3 vDir;
    void main() {
      vDir = normalize((modelMatrix * vec4(position, 0.0)).xyz);
      vec4 p = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
      gl_Position = p.xyww;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uNight;
    uniform float uTime;
    varying vec3 vDir;
    float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    void main() {
      vec3 d = normalize(vDir);
      float h = max(d.y, 0.0);
      vec3 zenith = vec3(0.004, 0.008, 0.024);
      vec3 mid = vec3(0.02, 0.03, 0.07);
      // sodium-and-LED glow over the city (east), cooler over the sea (west)
      vec3 glowCity = vec3(0.32, 0.16, 0.09);
      vec3 glowSea = vec3(0.06, 0.07, 0.14);
      vec3 glow = mix(glowSea, glowCity, smoothstep(-0.4, 0.6, d.x));
      vec3 col = mix(mix(glow, mid, smoothstep(0.0, 0.18, h)), zenith, smoothstep(0.15, 0.7, h));
      // stars
      vec3 sp = floor(d * 420.0);
      float s = hash(sp);
      float star = step(0.9965, s) * smoothstep(0.05, 0.3, h) * (0.6 + 0.4 * sin(uTime * 2.0 + s * 80.0));
      col += vec3(star) * 1.6;
      gl_FragColor = vec4(col, uNight);
    }`,
};

export function createAtmosphere(scene: THREE.Scene, renderer: THREE.WebGLRenderer, opts: { shadowSize: number; mobile: boolean; azOffset?: number; envStep?: number }) {
  const sky = new Sky();
  sky.scale.setScalar(20000);
  const su = sky.material.uniforms;
  // broad, soft fair-weather cloud thinning into the haze, as over the Arabian Sea on a clear morning
  su.cloudScale.value = 0.00017;
  su.cloudSpeed.value = 0.00003;
  su.cloudDensity.value = 0.3;
  su.cloudElevation.value = 0.62;
  // first light over the sea link, graded to the client's photo: a dusty rose haze on the water, peach above
  // it, then mauve into slate blue. It is blended in the logarithm, or the far brighter sun would wash it out
  su.uDawn = { value: 0 };
  su.uGain = { value: 1 };
  sky.material.fragmentShader = sky.material.fragmentShader
    .replace('uniform float time;', 'uniform float time;\n\t\tuniform float uDawn;\n\t\tuniform float uGain;')
    .replace('gl_FragColor = vec4( texColor, 1.0 );', `
      if (uDawn > 0.001) {
        float h = max(direction.y, 0.0), near = max(cosTheta, 0.0);
        vec3 c = mix(vec3(0.36, 0.17, 0.14), vec3(0.66, 0.30, 0.16), smoothstep(0.0, 0.05, h));
        c = mix(c, vec3(0.52, 0.29, 0.22), smoothstep(0.04, 0.14, h));
        c = mix(c, vec3(0.19, 0.17, 0.25), smoothstep(0.10, 0.34, h));
        c = mix(c, vec3(0.05, 0.08, 0.18), smoothstep(0.26, 0.62, h));
        c += vec3(0.80, 0.46, 0.18) * (pow(near, 60.0) * 0.45 + pow(near, 700.0) * 0.6);
        texColor = exp(mix(log(max(texColor, 1e-5)), log(c * uGain), uDawn));
      }
      gl_FragColor = vec4( texColor, 1.0 );`);
  scene.add(sky);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(19000, 48, 24),
    new THREE.ShaderMaterial({ ...nightDomeShader, uniforms: THREE.UniformsUtils.clone(nightDomeShader.uniforms), side: THREE.BackSide, transparent: true, depthWrite: false }),
  );
  dome.renderOrder = -1;
  scene.add(dome);

  // the env-map scene shares the sky's uniforms so reflections always match the visible sky, but leaves
  // out the sun's disc: it is smaller than a texel of the map, so it would be caught in one refresh and
  // missed in the next, and the whole city would flicker (the sun is lit by its own light anyway)
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(sky.geometry, sky.material.clone());
  envSky.material.uniforms = { ...su, showSunDisc: { value: 0 } };
  envSky.scale.setScalar(20000);
  const envDome = new THREE.Mesh(dome.geometry, dome.material);
  envScene.add(envSky, envDome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT: THREE.WebGLRenderTarget | null = null;

  const sun = new THREE.DirectionalLight('#ffffff', 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(opts.shadowSize, opts.shadowSize);
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.6;
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  Object.assign(sc, { left: -260, right: 260, top: 260, bottom: -260, near: 50, far: 2200 });
  sc.updateProjectionMatrix();
  scene.add(sun, sun.target);

  const hemi = new THREE.HemisphereLight('#ffffff', '#333333', 0.6);
  scene.add(hemi);

  scene.fog = new THREE.FogExp2('#c9d3dd', 0.0003);

  const cur = {} as Preset;
  const sunDir = new THREE.Vector3();
  const moonDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - 38), THREE.MathUtils.degToRad(140));
  const ca = new THREE.Color(), cb = new THREE.Color();
  let lastEnvT = -1, lastEnvAt = 0;

  const lerpPreset = (t: number) => {
    let i = 0;
    while (i < PRESETS.length - 2 && t > PRESETS[i + 1].t) i++;
    const a = PRESETS[i], b = PRESETS[i + 1];
    const k = THREE.MathUtils.smoothstep(t, a.t, b.t);
    for (const key of Object.keys(a) as (keyof Preset)[]) {
      const va = a[key], vb = b[key];
      if (typeof va === 'number') (cur as any)[key] = va + ((vb as number) - va) * k;
      else (cur as any)[key] = '#' + ca.set(va as string).lerp(cb.set(vb as string), k).getHexString();
    }
    return cur;
  };

  /** apply time of day; `focus` keeps the shadow frustum around what the camera looks at */
  const update = (t: number, focus: THREE.Vector3, time: number, sunAt?: number) => {
    const p = lerpPreset(THREE.MathUtils.clamp(t, -0.06, 1));
    if (sunAt !== undefined) p.el = sunAt; // the film moves the sun itself, so it rises without a pause
    const el = THREE.MathUtils.degToRad(p.el), az = THREE.MathUtils.degToRad(p.az + (opts.azOffset ?? 0));
    sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    // the sky model goes black the moment the sun sets, so in the film its light waits just above the sea
    const skyEl = sunAt === undefined ? el : THREE.MathUtils.degToRad(0.35 + Math.log(1 + Math.exp((p.el - 0.35) * 2)) / 2);
    su.sunPosition.value.set(Math.sin(az) * Math.cos(skyEl), Math.sin(skyEl), -Math.cos(az) * Math.cos(skyEl));
    su.turbidity.value = p.turbidity;
    su.rayleigh.value = p.rayleigh;
    su.mieCoefficient.value = p.mie;
    su.mieDirectionalG.value = 0.82;
    su.cloudCoverage.value = p.clouds;
    su.time.value = time;
    const dm = (dome.material as THREE.ShaderMaterial).uniforms;
    dm.uNight.value = THREE.MathUtils.smoothstep(p.night, 0.3, 1.0);
    dm.uTime.value = time;
    dome.visible = dm.uNight.value > 0.001;

    const lightDir = p.el > 0 ? sunDir : moonDir;
    sun.position.copy(focus).addScaledVector(lightDir, 1000);
    sun.target.position.copy(focus);
    sun.color.set(p.sun);
    // sun above the horizon, moon below; both fade through the horizon so the switch is invisible
    sun.intensity = p.el > 0 ? p.sunI * THREE.MathUtils.smoothstep(p.el, 0, 3) : p.sunI * THREE.MathUtils.smoothstep(-p.el, 0, 6);
    hemi.color.set(p.hemiSky);
    hemi.groundColor.set(p.hemiGround);
    hemi.intensity = p.hemiI;
    (scene.fog as THREE.FogExp2).color.set(p.fog);
    (scene.fog as THREE.FogExp2).density = p.fogD;
    renderer.toneMappingExposure = p.exposure;
    scene.environmentIntensity = p.env;

    // refresh image-based lighting when the light has moved enough
    const now = performance.now();
    if (Math.abs(t - lastEnvT) > (opts.envStep ?? 0.012) && (opts.envStep === 0 || now - lastEnvAt > 140)) {
      lastEnvT = t;
      lastEnvAt = now;
      const prev = envRT;
      envRT = pmrem.fromScene(envScene, 0, 1, 40000);
      scene.environment = envRT.texture;
      prev?.dispose();
    }
    return p;
  };

  /** the film's first light: how much of it (0..1), and how bright it must be drawn to survive the exposure */
  const setDawn = (amount: number, gain: number) => {
    su.showSunDisc.value = 0; // the film has its own sun
    su.uDawn.value = amount;
    su.uGain.value = gain;
  };
  return { sky, sun, hemi, update, setDawn, sunDir, preset: cur };
}
