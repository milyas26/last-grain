import * as THREE from 'three';
import { CUT } from './cutaway';

/** Nilai cahaya yang dipakai bersama. `lamp` 0 siang, 1 magrib. `rim` warna cahaya di tepi karakter dan ayam. */
export const light = { lamp: { value: 0 }, rim: { value: new THREE.Color(0.5, 0.48, 0.42) } };

export const LAMP = 0xffc861;
export const PANE = 0xffb452;

/** Cahaya di tepi badan, paling kuat di sisi atas, supaya karakter terpisah dari tanah. */
export function edge(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.uniforms.uRim = light.rim;
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
    .replace('#include <opaque_fragment>', `#ifdef STANDARD
      float graze = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
      outgoingLight += uRim * graze * graze * graze * (0.3 + 0.7 * saturate(dot(normal, viewMatrix[1].xyz) + 0.3));
      #endif
      #include <opaque_fragment>`);
}

/** Tandai letak pendar lampu. Yang `flat` rebah di tanah sebagai genangan cahaya. */
export function halo(x: number, y: number, z: number, size: number, flat = false): THREE.Object3D {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  o.userData.halo = { size, flat };
  return o;
}

const QUAD = new THREE.PlaneGeometry(2, 2);

/** Kumpulkan semua tanda pendar jadi satu kali gambar. */
export function halos(root: THREE.Object3D): THREE.Mesh | null {
  root.updateMatrixWorld(true);
  const spots: number[] = [];
  const lies: number[] = [];
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const mark = o.userData.halo as { size: number; flat: boolean } | undefined;
    if (!mark) return;
    o.getWorldPosition(v);
    spots.push(v.x, v.y, v.z, mark.size);
    lies.push(mark.flat ? 1 : 0);
  });
  if (!lies.length) return null;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', QUAD.attributes.position);
  geo.setIndex(QUAD.index);
  geo.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(spots), 4));
  geo.setAttribute('lies', new THREE.InstancedBufferAttribute(new Float32Array(lies), 1));
  geo.instanceCount = lies.length;
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: { uLamp: light.lamp, ...CUT.uniforms },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 spot; attribute float lies; varying vec2 vAt; varying float vLies; varying float vShow;
      ${CUT.glsl}
      void main() {
        vAt = position.xy; vLies = lies; vShow = 1.0 - goneAt(spot.xyz);
        vec4 p = viewMatrix * vec4(spot.xyz + lies * vec3(position.x, 0.0, position.y) * spot.w, 1.0);
        // Yang tegak menghadap kamera dan maju sedikit, supaya tidak terpotong dinding di belakangnya.
        if (lies < 0.5) { p.xyz *= 1.0 - 0.6 / max(length(p.xyz), 1.2); p.xy += position.xy * spot.w; }
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `uniform float uLamp; varying vec2 vAt; varying float vLies; varying float vShow;
      void main() {
        float k = max(0.0, 1.0 - length(vAt));
        float a = vLies > 0.5 ? k * k * 0.5 : k * k * k * 0.75;
        gl_FragColor = vec4(vec3(1.0, 0.7, 0.32) * a * uLamp * vShow, 1.0);
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = 2;
  return m;
}

/** Bayangan halus di pertemuan benda dengan tanah, supaya bendanya menapak. */
export class Soles {
  readonly mesh: THREE.InstancedMesh;
  private readonly o = new THREE.Object3D();
  private readonly c = new THREE.Color();
  private n = 0;

  constructor(private readonly most: number) {
    this.mesh = new THREE.InstancedMesh(QUAD.clone().rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `varying vec2 vAt; varying float vDark;
        void main() { vAt = position.xz; vDark = instanceColor.r; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vAt; varying float vDark;
        void main() { float k = smoothstep(1.0, 0.35, length(vAt)); gl_FragColor = vec4(0.12, 0.08, 0.09, k * vDark); }`,
    }), most);
    this.mesh.setColorAt(0, this.c.set(0));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }

  begin(): void {
    this.n = 0;
  }

  /** `dark` 0 sampai 1. */
  put(x: number, z: number, long: number, wide: number, turn: number, dark: number): void {
    if (this.n >= this.most || dark <= 0) return;
    const { o } = this;
    o.position.set(x, 0.022, z);
    o.rotation.y = turn;
    o.scale.set(long, 1, wide);
    o.updateMatrix();
    this.mesh.setMatrixAt(this.n, o.matrix);
    this.mesh.setColorAt(this.n++, this.c.setRGB(dark, dark, dark));
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
