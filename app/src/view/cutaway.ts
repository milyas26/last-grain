import * as THREE from 'three';
import { YARD } from '@ayam/game/config';

/** `sides` sisi kiri, kanan, belakang, dan depan yang sudah dilewati kamera. `on` 0 di beranda dan adegan akhir. */
const cut = { uSides: { value: new THREE.Vector4() }, uHero: { value: new THREE.Vector3() }, uCut: { value: 0 }, uEdge: { value: new THREE.Vector2(YARD.w + 0.7, YARD.h + 0.7) } };

const past = (v: number) => THREE.MathUtils.smoothstep(v, -0.4, 0.6);

/** Kamera dari atas boleh keluar pagar, jadi pagar dan benda di antara kamera dan pemain disingkirkan. */
export function clearView(on: boolean, camera: THREE.Vector3, hero: THREE.Vector3): void {
  const { x, y } = cut.uEdge.value;
  cut.uCut.value = Number(on);
  cut.uHero.value.copy(hero);
  cut.uSides.value.set(past(-camera.x - x), past(camera.x - x), past(-camera.z - y), past(camera.z - y)).multiplyScalar(Number(on));
}

/** 0 kelihatan utuh, 1 hilang. */
const GONE = `uniform vec4 uSides; uniform vec3 uHero; uniform vec2 uEdge; uniform float uCut;
float goneAt(vec3 p) {
  if (uCut < 0.5) return 0.0;
  vec4 over = smoothstep(uEdge.xxyy - 0.2, uEdge.xxyy + 0.2, vec4(-p.x, p.x, -p.z, p.z)) * uSides;
  vec3 ray = normalize(cameraPosition - uHero);
  float along = dot(p - uHero, ray);
  float aside = length(p - uHero - ray * along);
  float gone = max(max(over.x, over.y), max(over.z, over.w));
  gone = max(gone, 0.85 * smoothstep(1.3, 1.8, along) * (1.0 - smoothstep(1.1, 1.7, aside)));
  // Yang tergantung di atas kepala dan yang menempel ke kamera.
  gone = max(gone, smoothstep(5.6, 6.2, p.y) * smoothstep(-7.0, -4.0, along));
  return max(gone, 1.0 - smoothstep(1.5, 3.0, distance(p, cameraPosition)));
}`;

/** Pasang di program gambar bahan mana pun buatan Three. Menyediakan `vSpot`, letak titik di dunia. */
export function cutaway(shader: THREE.WebGLProgramParametersWithUniforms): void {
  Object.assign(shader.uniforms, cut);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;\nuniform vec4 uSides; uniform vec2 uEdge;')
    .replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 spot = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        spot = instanceMatrix * spot;
      #endif
      vSpot = (modelMatrix * spot).xyz;
      // Yang jauh di balik pagar sisi kamera dilempar ke luar layar, jadi pikselnya tidak ikut dihitung.
      #ifndef FLOOR
        if (dot(step(uEdge.xxyy + 1.1, vec4(-vSpot.x, vSpot.x, -vSpot.z, vSpot.z)), step(1.0, uSides)) > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      #endif`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vSpot;
      #ifndef FLOOR
      ${GONE}
      float sift2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
      #endif`)
    // Dibuang paling awal, sebelum tekstur dan cahayanya dihitung.
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      #ifndef FLOOR
        if (sift2(0.5 * gl_FragCoord.xy) * 0.25 + sift2(gl_FragCoord.xy) >= 1.0 - goneAt(vSpot)) discard;
      #endif`);
}

/** Untuk pendar, yang digambar dengan programnya sendiri. */
export const CUT = { uniforms: cut, glsl: GONE };

/** Benda bergerak dan bahan lain yang belum punya program sendiri. */
export function seeThrough<T extends THREE.Object3D>(root: T): T {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const mat = o.material as THREE.Material;
    if (mat instanceof THREE.ShaderMaterial || mat.userData.floor || Object.hasOwn(mat, 'onBeforeCompile')) return;
    mat.onBeforeCompile = cutaway;
  });
  return root;
}
