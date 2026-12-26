import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fit, wake } from '../surfaces';

/** Gabungkan benda diam yang bahannya setara jadi satu, warnanya pindah ke titiknya. Ratusan panggilan gambar jadi belasan, supaya ringan di HP. */
export function bake(root: THREE.Group): THREE.Group {
  root.updateMatrixWorld(true);
  const out = new THREE.Group();
  const lots = new Map<string, { mat: THREE.MeshStandardMaterial; shadow: boolean; receive: boolean; parts: THREE.BufferGeometry[] }>();
  const flocks = new Map<string, THREE.InstancedMesh[]>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o instanceof THREE.InstancedMesh) {
      const key = [o.geometry.uuid, (o.material as THREE.Material).uuid, o.castShadow].join();
      flocks.set(key, [...(flocks.get(key) ?? []), o]);
      return;
    }
    const mat = o.material as THREE.MeshStandardMaterial;
    const rough = Math.round(mat.roughness * 10) / 10;
    const key = [rough, mat.metalness, mat.side, mat.map?.uuid, mat.emissive.getHex(), mat.userData.thin, o.castShadow, o.receiveShadow].join();
    let lot = lots.get(key);
    if (!lot) {
      const plain = mat.clone();
      plain.color.set(0xffffff);
      plain.roughness = rough;
      plain.vertexColors = true;
      lots.set(key, (lot = { mat: plain, shadow: o.castShadow, receive: o.receiveShadow, parts: [] }));
    }
    const source = o.geometry as THREE.BufferGeometry;
    const geo = source.index ? source.toNonIndexed() : source.clone();
    for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) geo.deleteAttribute(name);
    const n = geo.attributes.position.count;
    const own = mat.vertexColors ? geo.attributes.color : null;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      colors[i * 3] = mat.color.r * (own ? own.getX(i) : 1);
      colors[i * 3 + 1] = mat.color.g * (own ? own.getY(i) : 1);
      colors[i * 3 + 2] = mat.color.b * (own ? own.getZ(i) : 1);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.applyMatrix4(o.matrixWorld);
    // Pipa memanjang ke arah U, jadi seratnya ikut diputar.
    if (mat.userData.tile) fit(geo, mat.userData.tile, Boolean(mat.userData.turn) !== (source.type === 'TubeGeometry'));
    lot.parts.push(geo);
  });
  const at = new THREE.Matrix4();
  const tint = new THREE.Color();
  for (const flock of flocks.values()) {
    const [first] = flock;
    const mat = first.material as THREE.MeshStandardMaterial;
    let geo = first.geometry as THREE.BufferGeometry;
    if (mat.userData.tile) {
      geo = geo.toNonIndexed();
      fit(geo, mat.userData.tile, Boolean(mat.userData.turn));
      mat.defines = { ...mat.defines, ROAM: '' };
    }
    wake(mat);
    const m = new THREE.InstancedMesh(geo, mat, flock.reduce((n, f) => n + f.count, 0));
    let n = 0;
    for (const f of flock) for (let i = 0; i < f.count; i++, n++) {
      f.getMatrixAt(i, at);
      m.setMatrixAt(n, at.premultiply(f.matrixWorld));
      if (f.instanceColor) f.getColorAt(i, tint);
      else tint.set(0xffffff);
      m.setColorAt(n, tint);
    }
    m.castShadow = first.castShadow;
    m.receiveShadow = first.receiveShadow;
    m.frustumCulled = false;
    out.add(m);
  }
  for (const { mat, shadow, receive, parts } of lots.values()) {
    wake(mat);
    const m = new THREE.Mesh(mergeGeometries(parts), mat);
    m.castShadow = shadow;
    m.receiveShadow = receive;
    out.add(m);
  }
  return out;
}
