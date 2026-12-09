import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { smooth } from "./noise";

export type Quality = "low" | "med" | "high";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: number[], b: number[], t: number): [number, number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ---------------------------------------------------------------- materials
export function makeTerrainMaterial(atlas: THREE.Texture): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true, alphaTest: 0.45 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float blockLight;\nvarying float vBL;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBL = blockLight;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vBL;")
      .replace(
        "#include <opaque_fragment>",
        `
        vec3 blTint = vBL > 9.0 ? vec3(0.95, 0.7, 1.0) : vec3(1.0, 0.62, 0.27);
        float blAmt = vBL > 9.0 ? vBL - 10.0 : vBL;
        outgoingLight += sampledDiffuseColor.rgb * blTint * blAmt * 1.25;
        #include <opaque_fragment>`
      );
  };
  return m;
}

export function makeWaterMaterial(): THREE.ShaderMaterial {
  const uniforms = THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunColor: { value: new THREE.Color(1, 1, 1) },
      uSky: { value: new THREE.Color(0.2, 0.4, 0.8) },
      uHorizon: { value: new THREE.Color(0.6, 0.75, 0.95) },
      uDeep: { value: new THREE.Color(0.02, 0.1, 0.2) },
    },
  ]);
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    fog: true,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorld;
      varying vec3 vCol;
      #include <fog_pars_vertex>
      void main() {
        vec3 p = position;
        float top = step(0.5, fract(p.y + 0.1));
        p.y += (sin(p.x * 0.9 + uTime * 1.6) * 0.035 + sin(p.z * 1.1 + uTime * 1.3) * 0.035) * top;
        vWorld = p;
        vCol = color;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSky;
      uniform vec3 uHorizon;
      uniform vec3 uDeep;
      varying vec3 vWorld;
      varying vec3 vCol;
      #include <fog_pars_fragment>
      void main() {
        vec3 V = normalize(cameraPosition - vWorld);
        vec2 p = vWorld.xz;
        float t = uTime;
        float dx = cos(p.x * 1.7 + t * 1.2) * 1.7 + cos((p.x + p.y) * 3.1 + t * 1.7) * 1.55 * 0.5 + cos((p.x - p.y) * 4.3 - t * 2.0) * 1.29 * 0.3 + cos(p.x * 7.3 + p.y * 5.1 + t * 2.7) * 0.4;
        float dz = cos(p.y * 2.1 - t * 1.0) * 2.1 + cos((p.x + p.y) * 3.1 + t * 1.7) * 1.55 * 0.5 - cos((p.x - p.y) * 4.3 - t * 2.0) * 1.29 * 0.3 + cos(p.x * 5.3 - p.y * 7.1 + t * 2.3) * 0.4;
        vec3 N = normalize(vec3(-dx * 0.022, 1.0, -dz * 0.022));
        float ndv = max(dot(N, V), 0.0);
        float fres = pow(1.0 - ndv, 3.0);
        vec3 R = reflect(-V, N);
        vec3 sky = mix(uHorizon, uSky, clamp(R.y, 0.0, 1.0));
        float spec = pow(max(dot(R, uSunDir), 0.0), 220.0) * 3.0 * step(0.0, uSunDir.y);
        vec3 deep = uDeep * (0.35 + 0.65 * vCol);
        vec3 col = mix(deep, sky * (0.4 + 0.6 * vCol), clamp(fres * 0.85 + 0.14, 0.0, 1.0));
        col += uSunColor * spec;
        float foam = smoothstep(0.93, 1.0, sin(p.x * 3.0 + t) * sin(p.y * 3.0 - t * 0.8) * 0.5 + 0.5) * 0.06;
        col += foam;
        gl_FragColor = vec4(col, clamp(0.66 + fres * 0.3, 0.0, 0.95));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

function makeSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uSunCol: { value: new THREE.Color() },
      uCloud: { value: new THREE.Color() },
      uNight: { value: 0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        p.z = p.w * 0.99999;
        gl_Position = p;
      }`,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunCol;
      uniform vec3 uCloud;
      uniform float uNight;
      varying vec3 vDir;
      float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float a = 0.5; float s = 0.0;
        for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 11.7; a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        float hgt = max(d.y, 0.0);
        vec3 col = mix(uHorizon, uZenith, pow(hgt, 0.5));
        if (d.y < 0.0) col = mix(uHorizon, uHorizon * 0.55, clamp(-d.y * 4.0, 0.0, 1.0));
        float sd = max(dot(d, uSunDir), 0.0);
        col += uSunCol * (pow(sd, 6.0) * 0.28 + pow(sd, 48.0) * 0.55);
        float disc = smoothstep(0.99935, 0.99975, sd);
        col += vec3(1.0, 0.93, 0.75) * disc * 9.0;
        float md = max(dot(d, -uSunDir), 0.0);
        float mdisc = smoothstep(0.9992, 0.9996, md);
        col += vec3(0.8, 0.88, 1.0) * mdisc * 2.6 * smoothstep(-0.05, 0.15, -uSunDir.y);
        col += vec3(0.25, 0.3, 0.5) * pow(md, 40.0) * 0.25 * uNight;
        // stars
        if (uNight > 0.01 && d.y > 0.0) {
          vec3 sp = d * 160.0;
          vec3 c = floor(sp);
          float r = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float tw = 0.6 + 0.4 * sin(uTime * 2.0 + r * 40.0);
          vec3 f = fract(sp) - 0.5;
          float s = step(0.992, r) * (1.0 - smoothstep(0.0, 0.35, length(f)));
          col += vec3(0.9, 0.95, 1.0) * s * tw * 1.8 * uNight * smoothstep(0.0, 0.2, d.y);
          // milky band
          float band = exp(-pow(dot(d, normalize(vec3(0.3, 0.2, 1.0))) * 4.0, 2.0));
          col += vec3(0.1, 0.1, 0.18) * band * fbm(d.xz * 8.0) * uNight;
        }
        // clouds
        if (d.y > 0.015) {
          vec2 uv = d.xz / (d.y + 0.12) * 0.9 + vec2(uTime * 0.012, uTime * 0.004);
          float c = fbm(uv * 1.3);
          float cov = smoothstep(0.48, 0.78, c);
          float c2 = fbm(uv * 1.3 + uSunDir.xz * 0.06);
          float lit = clamp(1.0 - (c2 - c) * 3.5, 0.45, 1.25);
          float fade = smoothstep(0.015, 0.22, d.y);
          vec3 cc = uCloud * lit;
          cc += uSunCol * pow(sd, 4.0) * 0.4 * cov;
          col = mix(col, cc, cov * fade * 0.92);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// ---------------------------------------------------------------- environment
export class Env {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  quality: Quality;
  sky: THREE.Mesh;
  skyMat: THREE.ShaderMaterial;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  water: THREE.ShaderMaterial;
  sunDir = new THREE.Vector3(0, 1, 0);
  elevation = 1;
  daylight = 1;
  horizon = new THREE.Color();
  time = 0;
  fogBase = { near: 60, far: 120 };
  underwater = false;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, quality: Quality, water: THREE.ShaderMaterial) {
    this.scene = scene;
    this.camera = camera;
    this.quality = quality;
    this.water = water;
    this.skyMat = makeSkyMaterial();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    scene.add(this.sky);
    this.hemi = new THREE.HemisphereLight(0xaaccff, 0x554433, 1);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 2);
    this.sun.castShadow = quality !== "low";
    const sz = quality === "high" ? 2048 : 1024;
    this.sun.shadow.mapSize.set(sz, sz);
    const r = 56;
    const sc = this.sun.shadow.camera;
    sc.left = -r;
    sc.right = r;
    sc.top = r;
    sc.bottom = -r;
    sc.near = 1;
    sc.far = 320;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.5;
    this.sun.shadow.radius = 3;
    scene.add(this.sun);
    scene.add(this.sun.target);
    scene.fog = new THREE.Fog(0xaaccee, 60, 120);
  }

  setFog(near: number, far: number) {
    this.fogBase = { near, far };
  }

  update(t: number, dt: number, focus: THREE.Vector3) {
    this.time += dt;
    const phase = t * Math.PI * 2;
    this.sunDir.set(Math.cos(phase), Math.sin(phase), 0.32).normalize();
    const e = this.sunDir.y;
    this.elevation = e;
    const dayF = smooth((e + 0.06) / 0.4);
    const dusk = Math.exp(-Math.pow(e / 0.2, 2));
    const nightF = 1 - smooth((e + 0.12) / 0.3);
    this.daylight = dayF;

    const dayZ = [0.1, 0.3, 0.74];
    const nightZ = [0.006, 0.01, 0.04];
    const dayH = [0.58, 0.74, 0.96];
    const nightH = [0.02, 0.03, 0.075];
    const duskH = [1.0, 0.42, 0.16];
    let zen = lerp3(nightZ, dayZ, dayF);
    zen = lerp3(zen, [0.28, 0.16, 0.38], dusk * 0.45);
    let hor = lerp3(nightH, dayH, dayF);
    hor = lerp3(hor, duskH, dusk * 0.75);
    const sunCol = lerp3([1.0, 0.42, 0.14], [1.0, 0.93, 0.8], smooth(e / 0.5));
    const cloud = lerp3([0.05, 0.06, 0.12], lerp3([1.0, 0.62, 0.5], [1.0, 1.0, 1.0], smooth(e / 0.5)), dayF);

    const u = this.skyMat.uniforms;
    u.uSunDir.value.copy(this.sunDir);
    u.uTime.value = this.time;
    u.uZenith.value.setRGB(zen[0], zen[1], zen[2]);
    u.uHorizon.value.setRGB(hor[0], hor[1], hor[2]);
    u.uSunCol.value.setRGB(sunCol[0], sunCol[1], sunCol[2]);
    u.uCloud.value.setRGB(cloud[0], cloud[1], cloud[2]);
    u.uNight.value = nightF;
    this.sky.position.copy(this.camera.position);

    this.horizon.setRGB(hor[0], hor[1], hor[2]);
    const fog = this.scene.fog as THREE.Fog;
    if (this.underwater) {
      fog.color.setRGB(0.04 * (0.3 + dayF), 0.18 * (0.3 + dayF), 0.3 * (0.3 + dayF));
      fog.near = 1;
      fog.far = 28;
    } else {
      fog.color.setRGB(hor[0], hor[1], hor[2]);
      fog.near = this.fogBase.near;
      fog.far = this.fogBase.far;
    }

    // lights
    const sunI = 3.1 * smooth((e + 0.01) / 0.22);
    const moonI = 0.5 * nightF * (1 - smooth(e / 0.2));
    const lc = lerp3([1.0, 0.5, 0.2], [1.0, 0.94, 0.82], smooth(e / 0.5));
    const useSun = e > -0.02;
    if (useSun) {
      this.sun.color.setRGB(lc[0], lc[1], lc[2]);
      this.sun.intensity = Math.max(sunI, 0.001);
    } else {
      this.sun.color.setRGB(0.5, 0.62, 1.0);
      this.sun.intensity = moonI;
    }
    const dir = useSun ? this.sunDir : this.sunDir.clone().multiplyScalar(-1);
    const snap = 1.0;
    const fx = Math.round(focus.x / snap) * snap;
    const fy = Math.round(focus.y / snap) * snap;
    const fz = Math.round(focus.z / snap) * snap;
    this.sun.target.position.set(fx, fy, fz);
    this.sun.position.set(fx + dir.x * 140, fy + dir.y * 140, fz + dir.z * 140);
    this.sun.target.updateMatrixWorld();
    this.sun.shadow.camera.updateProjectionMatrix();
    const hs = lerp3([0.12, 0.17, 0.34], [0.58, 0.74, 1.0], dayF);
    this.hemi.color.setRGB(hs[0], hs[1], hs[2]);
    const hg = lerp3([0.04, 0.045, 0.07], [0.36, 0.3, 0.24], dayF);
    this.hemi.groundColor.setRGB(hg[0], hg[1], hg[2]);
    this.hemi.intensity = lerp(0.95, 1.25, dayF) * (1 + dusk * 0.1);

    const wu = this.water.uniforms;
    wu.uTime.value = this.time;
    wu.uSunDir.value.copy(this.sunDir);
    wu.uSunColor.value.setRGB(sunCol[0], sunCol[1], sunCol[2]);
    wu.uSky.value.setRGB(zen[0], zen[1], zen[2]);
    wu.uHorizon.value.setRGB(hor[0], hor[1], hor[2]);
    wu.uDeep.value.setRGB(0.015 + dayF * 0.03, 0.06 + dayF * 0.12, 0.12 + dayF * 0.2);
  }
}

// ---------------------------------------------------------------- post processing
const FinalShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uSun: { value: new THREE.Vector2(0.5, 0.5) },
    uRays: { value: 0 },
    uUnder: { value: 0 },
    uDamage: { value: 0 },
    uDay: { value: 1 },
    uTime: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uSun;
    uniform float uRays;
    uniform float uUnder;
    uniform float uDamage;
    uniform float uDay;
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      vec2 uv = vUv;
      if (uUnder > 0.5) uv += vec2(sin(uv.y * 24.0 + uTime * 2.0), cos(uv.x * 24.0 + uTime * 2.3)) * 0.0025;
      vec3 col = texture2D(tDiffuse, uv).rgb;
      if (uRays > 0.01) {
        vec2 dir = (uSun - uv);
        float dist = length(dir);
        vec2 stepv = dir / 26.0 * 0.85;
        vec2 p = uv;
        float acc = 0.0;
        float w = 1.0;
        for (int i = 0; i < 26; i++) {
          p += stepv;
          vec3 s = texture2D(tDiffuse, p).rgb;
          float l = dot(s, vec3(0.3, 0.55, 0.15));
          acc += smoothstep(0.86, 1.0, l) * w;
          w *= 0.94;
        }
        acc /= 26.0;
        float fall = 1.0 - smoothstep(0.0, 1.3, dist);
        col += vec3(1.0, 0.82, 0.55) * acc * uRays * (0.5 + fall) * 1.6;
      }
      // grade: gentle contrast + saturation, warm highlights / cool shadows (BSL-like)
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(lum), col, 1.14);
      col = (col - 0.5) * 1.06 + 0.5;
      col *= mix(vec3(0.97, 0.99, 1.04), vec3(1.04, 1.0, 0.95), smoothstep(0.2, 0.8, lum));
      if (uUnder > 0.5) col = mix(col, col * vec3(0.5, 0.85, 1.1), 0.7);
      vec2 q = vUv - 0.5;
      float vig = 1.0 - smoothstep(0.25, 0.95, length(q * vec2(1.0, 0.85)));
      col *= mix(0.72, 1.0, vig);
      col += vec3(0.7, 0.0, 0.0) * uDamage * smoothstep(0.2, 0.8, length(q));
      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }`,
};

export class Post {
  composer: EffectComposer;
  bloom: UnrealBloomPass | null = null;
  final: ShaderPass;
  quality: Quality;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, quality: Quality, w: number, h: number, samples = 0) {
    this.quality = quality;
    const pr = renderer.getPixelRatio();
    const target = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, target);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), quality === "high" ? 0.5 : 0.38, 0.65, 0.86);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.final = new ShaderPass(FinalShader);
    this.composer.addPass(this.final);
  }
  resize(w: number, h: number) {
    this.composer.setSize(w, h);
    this.bloom?.setSize(w / 2, h / 2);
  }
  render() {
    this.composer.render();
  }
  dispose() {
    this.composer.dispose();
  }
}
