import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Satukan benda-benda di simpul yang sama jadi satu kali gambar. Warnanya pindah ke titik-titiknya, dibagi warna `mat`. */
export function fuse(parts: readonly THREE.Mesh[], mat: THREE.MeshStandardMaterial): THREE.Mesh {
  const base = mat.color;
  const out = new THREE.Mesh(mergeGeometries(parts.map((o) => {
    const geo = (o.geometry as THREE.BufferGeometry).clone();
    for (const name of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(name)) geo.deleteAttribute(name);
    const { color } = o.material as THREE.MeshStandardMaterial;
    const n = geo.attributes.position.count;
    // Bentuk hasil tarikan, misalnya jengger, tidak berindeks.
    if (!geo.index) geo.setIndex(Array.from({ length: n }, (_, i) => i));
    const tint = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) tint.set([color.r / base.r, color.g / base.g, color.b / base.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(tint, 3));
    // Bahan lain tidak ikut gambar permukaan, jadi semua titiknya menunjuk ke satu tempat yang sama.
    if (o.material !== mat && mat.map) (geo.attributes.uv.array as Float32Array).fill(0.5);
    o.updateMatrix();
    return geo.applyMatrix4(o.matrix);
  })), mat);
  mat.vertexColors = true;
  out.castShadow = parts.some((o) => o.castShadow);
  return out;
}
