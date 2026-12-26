import * as THREE from 'three';

const FILES = import.meta.glob<string>('../assets/bahan/*.webp', { eager: true, query: '?url', import: 'default' });
const loader = new THREE.ImageLoader();

/** Pilihan bahan yang tinggal disebar ke `std(...)`. */
export type Surface = Pick<THREE.MeshStandardMaterialParameters, 'map' | 'normalMap' | 'normalScale' | 'roughnessMap' | 'aoMap' | 'userData'>;

const waiting = new WeakMap<THREE.Texture, () => void>();

/** Satu gambar yang baru diunduh saat dipakai. Sebelum datang, atau kalau gagal, permukaannya polos. */
function sheet(file: string, blank: string, color: boolean): THREE.Texture {
  const t = new THREE.Texture<TexImageSource>();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  waiting.set(t, () => {
    const c = document.createElement('canvas');
    c.width = c.height = 4;
    const g = c.getContext('2d')!;
    g.fillStyle = blank;
    g.fillRect(0, 0, 4, 4);
    t.image = c;
    t.needsUpdate = true;
    loader.load(FILES[`../assets/bahan/${file}.webp`], (image) => {
      // Ukurannya berubah, jadi tempatnya di kartu grafis harus dibuat ulang.
      t.dispose();
      t.image = image;
      t.needsUpdate = true;
    });
  });
  return t;
}

/** `tile` panjang satu petak dalam satuan dunia; tanpa itu UV bentuknya dipakai apa adanya. `deep` kuatnya relief. */
function surface(name: string, tile = 0, deep = 1): Surface {
  const grain = sheet(`${name}-k`, '#ffff00', false);
  return {
    map: sheet(`${name}-w`, '#dedede', true),
    normalMap: sheet(`${name}-n`, '#8080ff', false),
    normalScale: new THREE.Vector2(deep, deep),
    roughnessMap: grain,
    aoMap: grain,
    userData: { tile },
  };
}

/** Serat rebah: sama, tetapi U dan V bertukar saat dipasang. */
const lying = (s: Surface): Surface => ({ ...s, userData: { ...s.userData, turn: true } });

export const soil = surface('tanah', 4.4);
export const sand = surface('pasir', 4.4);
export const mud = surface('lumpur', 5.4);
export const paving = surface('paving', 5.4);
export const grainUp = surface('kayu', 1.25);
export const grainFlat = lying(grainUp);
export const planksUp = surface('papan', 2.2);
export const planksFlat = lying(planksUp);
export const bark = surface('kulit', 2.2);
export const stone = surface('batu', 1.8);
export const veins = surface('daun');
export const weave = surface('goni', 0.62);
export const crust = surface('remah', 0, 0.8);
export const shell = surface('kacang', 0, 0.9);

/** Mulai unduh gambar yang dipakai bahan ini. Di luar browser, misalnya saat tes, tidak ada yang diunduh. */
export function wake(mat: THREE.MeshStandardMaterial): void {
  if (typeof document === 'undefined') return;
  for (const t of [mat.map, mat.normalMap, mat.roughnessMap]) {
    if (!t) continue;
    waiting.get(t)?.();
    waiting.delete(t);
  }
}

type Bumps = Pick<THREE.MeshStandardMaterial, 'normalMap' | 'roughnessMap' | 'aoMap'>;

/** Relief asli tiap bahan. Jangan di `userData`: isinya disalin lewat JSON tiap bahannya digandakan, dan tekstur jadi dikemas ulang. */
const bumps = new WeakMap<THREE.Material, Bumps>();

/** Pasang atau lepas relief. Tanpa relief, warna dan polanya tetap ada tapi tiap piksel jauh lebih murah. */
export function relief(root: THREE.Object3D, on: boolean): void {
  root.traverse((o) => {
    const mat = o instanceof THREE.Mesh ? (o.material as THREE.MeshStandardMaterial) : null;
    if (!mat?.isMeshStandardMaterial) return;
    const kept = bumps.get(mat) ?? { normalMap: mat.normalMap, roughnessMap: mat.roughnessMap, aoMap: mat.aoMap };
    bumps.set(mat, kept);
    if (!kept.normalMap || !!mat.normalMap === on) return;
    Object.assign(mat, on ? kept : { normalMap: null, roughnessMap: null, aoMap: null });
    mat.needsUpdate = true;
  });
}

const a = new THREE.Vector3();
const b = new THREE.Vector3();

/**
 * Samakan besar tekstur di semua benda. Bidang datar diukur sendiri-sendiri, sedangkan permukaan lengkung
 * diukur rata-rata lalu dibulatkan supaya sambungannya tidak putus. `geo` tanpa indeks dan sudah dalam satuan dunia.
 */
export function fit(geo: THREE.BufferGeometry, tile: number, turn: boolean): void {
  const { position: p, normal: n, uv } = geo.attributes;
  if (!uv) return;
  const count = p.count / 3;
  const span = new Float32Array(count * 2);
  const flat = new Uint8Array(count);
  let su = 0;
  let sv = 0;
  let area = 0;
  for (let i = 0; i < count; i++) {
    const k = i * 3;
    a.fromBufferAttribute(p, k + 1).sub(b.fromBufferAttribute(p, k));
    const ax = a.x, ay = a.y, az = a.z;
    a.fromBufferAttribute(p, k + 2).sub(b);
    const u1 = uv.getX(k + 1) - uv.getX(k), v1 = uv.getY(k + 1) - uv.getY(k);
    const u2 = uv.getX(k + 2) - uv.getX(k), v2 = uv.getY(k + 2) - uv.getY(k);
    const det = u1 * v2 - u2 * v1;
    if (Math.abs(det) < 1e-9) continue;
    const lu = Math.hypot(ax * v2 - a.x * v1, ay * v2 - a.y * v1, az * v2 - a.z * v1) / Math.abs(det);
    const lv = Math.hypot(a.x * u1 - ax * u2, a.y * u1 - ay * u2, a.z * u1 - az * u2) / Math.abs(det);
    span[i * 2] = lu / tile;
    span[i * 2 + 1] = lv / tile;
    const same = (j: number) => n.getX(k) * n.getX(j) + n.getY(k) * n.getY(j) + n.getZ(k) * n.getZ(j) > 0.9999;
    if (same(k + 1) && same(k + 2)) flat[i] = 1;
    const w = Math.abs(det) * lu * lv;
    su += span[i * 2] * w;
    sv += span[i * 2 + 1] * w;
    area += w;
  }
  const whole = (x: number) => (x > 0.75 ? Math.max(1, Math.round(x)) : x);
  const mu = whole(su / (area || 1));
  const mv = whole(sv / (area || 1));
  // Permukaan yang sebagian besar lengkung dianggap lengkung seluruhnya, misalnya tanah yang tepinya berbukit.
  const curved = flat.reduce((s, f) => s + f, 0) < count * 0.5;
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / 3);
    const own = flat[t] && !curved;
    const u = uv.getX(i) * (own ? span[t * 2] : mu);
    const v = uv.getY(i) * (own ? span[t * 2 + 1] : mv);
    uv.setXY(i, turn ? v : u, turn ? u : v);
  }
}
