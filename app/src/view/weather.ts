import * as THREE from 'three';
import type { Air } from './forecast';
import { light } from './glow';
import { veins } from './surfaces';

const DROPS = 1000;
const FLAKES = 800;
const RINGS = 140;

/** Nilai yang dipakai bersama oleh semua bahan pemandangan dan curah hujan. */
const shared = { wet: { value: 0 }, white: { value: 0 }, time: { value: 0 }, eye: { value: new THREE.Vector3() }, size: { value: 1 }, spot: { value: new THREE.Vector3() } };

const NOISE = `float patchy(vec2 p) {
  return 0.5 + 0.25 * sin(p.x * 1.7 + 1.3 * sin(p.y * 0.9)) + 0.25 * sin(p.y * 2.1 + 1.1 * sin(p.x * 1.3 + 2.0));
}`;

function soak(shader: THREE.WebGLProgramParametersWithUniforms): void {
  Object.assign(shader.uniforms, { uWet: shared.wet, uWhite: shared.white, uLamp: light.lamp });
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nvarying float vUp;')
    .replace('#include <fog_vertex>', `#include <fog_vertex>
      // Tiap papan mengambil potongan tekstur yang berbeda, supaya mata kayunya tidak berbaris.
      #if defined(ROAM) && defined(USE_INSTANCING)
        vec2 roam = fract(vec2(instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.61, instanceMatrix[3].x * 0.73 - instanceMatrix[3].z * 0.29));
        vMapUv += roam;
        #ifdef USE_NORMALMAP
          vNormalMapUv += roam;
          vRoughnessMapUv += roam;
          vAoMapUv += roam;
        #endif
      #endif
      vec4 spot = vec4(transformed, 1.0);
      vec3 up = objectNormal;
      #ifdef USE_INSTANCING
        spot = instanceMatrix * spot;
        up = mat3(instanceMatrix) * up;
      #endif
      vSpot = (modelMatrix * spot).xyz;
      vUp = normalize(mat3(modelMatrix) * up).y;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nuniform float uWet;\nuniform float uWhite;\nuniform float uLamp;\nvarying vec3 vSpot;\nvarying float vUp;\n${NOISE}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float top = smoothstep(0.25, 0.75, vUp);
      float rough = patchy(vSpot.xz) * 0.6 + patchy(vSpot.xz * 3.7) * 0.4;
      // Daun hanya bertabur salju, supaya tempat ngumpet tetap gampang dikenali.
      #ifdef DOUBLE_SIDED
        top = smoothstep(0.55, 0.95, abs(vUp)) * 0.6;
      #endif
      float snowy = top * smoothstep(0.0, 0.3, uWhite * 1.15 - rough * 0.85) * 0.88;
      float puddle = uWet * top * smoothstep(0.45, 0.7, rough);
      diffuseColor.rgb *= 1.0 - uWet * (0.22 + 0.2 * top);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.67, 0.76, 0.88), snowy);`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.16, puddle * (1.0 - snowy));`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      #ifdef LAMP
        totalEmissiveRadiance *= uLamp;
      #endif`)
    // Daun tipis: matahari dari sisi seberang menembus dan menghangatkan warnanya.
    .replace('#include <opaque_fragment>', `#if defined(THIN) && NUM_DIR_LIGHTS > 0
        vec3 ray = directionalLights[0].direction;
        float through = saturate(dot(-normal, ray)) * 0.5 + pow(saturate(dot(-normalize(vViewPosition), ray)), 3.0) * 0.6;
        outgoingLight += diffuseColor.rgb * directionalLights[0].color * vec3(1.15, 1.0, 0.5) * RECIPROCAL_PI * through * (1.0 - snowy);
      #endif
      #include <opaque_fragment>`);
}

/** Buat benda diam bisa basah dan tertutup salju di sisi atasnya. Permukaan air dilewati. */
export function outdoor<T extends THREE.Object3D>(root: T): T {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial)) return;
    const mat = o.material;
    const lamp = mat.emissive.getHex() > 0;
    if (mat.roughness <= 0.3 && !lamp) return;
    if (lamp) mat.defines = { ...mat.defines, LAMP: '' };
    if (mat.userData.thin || mat.map === veins.map) mat.defines = { ...mat.defines, THIN: '' };
    mat.onBeforeCompile = soak;
  });
  return root;
}

const seeds = (n: number) => new THREE.InstancedBufferAttribute(Float32Array.from({ length: n * 3 }, Math.random), 3);
const paint = (vertexShader: string, fragmentShader: string) => new THREE.ShaderMaterial({
  uniforms: { uTime: shared.time, uEye: shared.eye, uSpot: shared.spot, uSize: shared.size },
  vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
});

/** Butiran dibungkus dalam kotak yang mengikuti kamera, jadi hujannya selalu ada di sekitar pemain. */
const WRAP = 'vec3 wrap(vec3 p, vec3 box, vec3 mid) { return mod(p - mid + box * 0.5, box) + mid - box * 0.5; }';

function quads(n: number, mat: THREE.Material): THREE.Mesh<THREE.InstancedBufferGeometry> {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('seed', seeds(n));
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  return m;
}

/** Hujan, percikannya, dan salju. Semua gerakannya dihitung di kartu grafis. */
export class Weather {
  readonly root = new THREE.Group();
  private readonly drops = quads(DROPS, paint(`
    attribute vec3 seed; uniform float uTime; uniform vec3 uEye; varying float vShow; varying float vAlong; ${WRAP}
    void main() {
      vec3 fall = vec3(-1.6, -13.0 - seed.x * 4.0, 0.5);
      vec3 p = wrap(seed.yzx * vec3(14.0, 9.0, 14.0) + fall * uTime, vec3(14.0, 9.0, 14.0), uEye + vec3(0.0, 2.0, 0.0));
      vec3 dir = normalize(fall);
      vec3 side = normalize(cross(dir, p - cameraPosition));
      float far = distance(p, cameraPosition);
      vShow = smoothstep(0.7, 2.0, far) * (1.0 - smoothstep(5.5, 7.0, far)) * step(0.0, p.y);
      vAlong = position.y;
      gl_Position = projectionMatrix * viewMatrix * vec4(p - dir * position.y * 0.42 + side * position.x * (0.007 + far * 0.0016), 1.0);
    }`, `
    varying float vShow; varying float vAlong;
    void main() { gl_FragColor = vec4(0.86, 0.93, 1.0, 0.6 * vShow * (1.0 - vAlong)); }`));
  private readonly rings = quads(RINGS, paint(`
    attribute vec3 seed; uniform float uTime; uniform vec3 uSpot; varying vec2 vAt; varying float vAge; ${WRAP}
    void main() {
      float t = uTime / (0.45 + seed.z * 0.3) + seed.x * 7.0;
      vAge = fract(t);
      vec2 jump = fract(sin(floor(t) * vec2(12.9898, 78.233) + seed.xy * 43.7) * 4375.85);
      vec3 p = wrap(vec3(jump.x * 13.0, 0.0, jump.y * 13.0), vec3(13.0), vec3(uSpot.x, 0.0, uSpot.z));
      vAt = vec2(position.x, position.y - 0.5) * 2.0;
      gl_Position = projectionMatrix * viewMatrix * vec4(p.x + vAt.x * (0.03 + 0.13 * vAge), 0.035, p.z + vAt.y * (0.03 + 0.13 * vAge), 1.0);
    }`, `
    varying vec2 vAt; varying float vAge;
    void main() {
      float r = length(vAt);
      gl_FragColor = vec4(0.93, 0.97, 1.0, smoothstep(0.55, 0.8, r) * (1.0 - smoothstep(0.85, 1.0, r)) * (1.0 - vAge) * 0.75);
    }`));
  private readonly flakes: THREE.Points;

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: FLAKES * 3 }, Math.random), 3));
    this.flakes = new THREE.Points(geo, paint(`
      uniform float uTime; uniform vec3 uEye; uniform float uSize; varying float vShow; ${WRAP}
      void main() {
        vec3 fall = vec3(-0.35, -0.75 - position.x * 0.6, 0.12);
        vec3 p = position.yzx * vec3(15.0, 9.0, 15.0) + fall * uTime;
        p.x += sin(uTime * (0.6 + position.z) + position.y * 40.0) * 0.35;
        p.z += cos(uTime * (0.5 + position.y) + position.z * 40.0) * 0.3;
        p = wrap(p, vec3(15.0, 9.0, 15.0), uEye + vec3(0.0, 2.0, 0.0));
        vec4 at = viewMatrix * vec4(p, 1.0);
        float far = length(at.xyz);
        vShow = smoothstep(0.5, 1.3, far) * (1.0 - smoothstep(6.0, 7.5, far)) * step(0.0, p.y);
        gl_PointSize = uSize * (0.035 + 0.045 * position.z) / max(0.1, -at.z);
        gl_Position = projectionMatrix * at;
      }`, `
      varying float vShow;
      void main() { gl_FragColor = vec4(1.0, 1.0, 1.0, vShow * 0.95 * (1.0 - smoothstep(0.55, 1.0, length(gl_PointCoord - 0.5) * 2.0))); }`));
    this.flakes.frustumCulled = false;
    this.root.add(this.drops, this.rings, this.flakes);
  }

  /** `spot` tengah percikan di tanah. `thin` mengurangi butiran, untuk HP yang lambat atau pemain yang minta sedikit gerak. */
  draw(air: Air, clock: number, camera: THREE.PerspectiveCamera, height: number, thin: boolean, spot: THREE.Vector3): void {
    shared.spot.value.copy(spot);
    shared.wet.value = air.wet;
    shared.white.value = air.white;
    shared.time.value = clock;
    shared.eye.value.copy(camera.position);
    shared.size.value = height * 0.5 * camera.projectionMatrix.elements[5];
    const share = thin ? 0.4 : 1;
    const show = (o: THREE.Object3D, n: number) => ((o.visible = n >= 1), Math.floor(n));
    this.drops.geometry.instanceCount = show(this.drops, DROPS * air.rain * share);
    this.rings.geometry.instanceCount = show(this.rings, thin ? 0 : RINGS * air.rain);
    this.flakes.geometry.setDrawRange(0, show(this.flakes, FLAKES * air.snow * share));
  }
}
