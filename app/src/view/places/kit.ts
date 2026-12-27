import * as THREE from 'three';
import { YARD } from '@ayam/game/config';
import { SOLID_SIZE, type Solid } from '@ayam/game/places';
import type { Rng } from '@ayam/game/rng';
import { halo, LAMP } from '../glow';
import { mesh, std } from '../models';
import { grainFlat, grainUp, planksFlat, planksUp, soil, stone, weave, type Surface } from '../surfaces';
import type { Live } from './decor';

export type Points = readonly (readonly [number, number, number])[];

/** Yang harus digambar oleh tiap tempat. */
export interface Scenery {
  sky: number;
  /** Warna tanah yang terlempar saat dipatuk. */
  dirt: number;
  /** Semua yang tidak bergerak: tanah, benda keras, pagar, pintu ayam, dan pemandangan jauh. */
  build(rng: Rng, solids: readonly Solid[], coopX: number): THREE.Group;
  /** Yang bergerak: awan, binatang kecil, ombak. */
  live(rng: Rng): Live;
  /** Tempat ngumpet. Bahan dibuat per benda supaya hanya yang dipakai pemain yang menerawang. */
  covers: Record<'leaf' | 'twigs' | 'shell', (r: number, id: number) => THREE.Group>;
}

export const pick = <T>(rng: Rng, list: readonly T[]) => list[Math.floor(rng() * list.length)];
/** Benda dengan ukuran modelnya, dan `size` untuk mengecilkannya setelah jadi. */
export const modelled = (list: readonly Solid[]) => list.map((s) => ({ ...s, r: s.r / SOLID_SIZE[s.kind], size: SOLID_SIZE[s.kind] }));
/** Rumput, bunga, jamur, dan serpihan di tanah ikut mengecil bersama tempat ngumpetnya. */
export const LOW = 0.55;
const COOP = 0.8;
export const two = { side: THREE.DoubleSide } as const;

/** Daun kering melengkung seperti tenda, jadi ada ruang di bawahnya. `cuts` kecil untuk daun kecil yang banyak. */
export function leafGeometry(len: number, wide: number, arch: number, cuts = 18): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, cuts, Math.max(2, Math.round((cuts * 2) / 3)));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2;
    const v = p.getY(i) * 2;
    const w = Math.pow(Math.max(0, 1 - Math.abs(u) ** 2.2), 0.62) * (1 + 0.07 * Math.sin(u * 16));
    const y = arch * (1 - 0.75 * u * u) * (1 - 0.62 * v * v) + 0.05 * Math.sin(u * 7 + v * 2) - 0.05 * (1 - Math.min(1, Math.abs(v) * 6));
    p.setXYZ(i, u * len, y, v * w * wide);
  }
  g.computeVertexNormals();
  return g;
}

export function tube(points: Points, r: number, mat: THREE.Material): THREE.Mesh {
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 12, r, 7), mat);
}

/** Petak tanah rapat di tempat main, renggang di kejauhan yang tertutup kabut. */
const FINE = 16;
function plot(): THREE.BufferGeometry {
  const line: number[] = [];
  for (let v = -35; v < -FINE; v += 1.9) line.push(v);
  for (let v = -FINE; v <= FINE; v += 0.5) line.push(v);
  for (const v of line.filter((v) => v < -FINE).reverse()) line.push(-v);
  const n = line.length - 1;
  const geo = new THREE.PlaneGeometry(70, 70, n, n);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = line[i % (n + 1)];
    const y = -line[Math.floor(i / (n + 1))];
    position.setXYZ(i, x, y, 0);
    uv.setXY(i, x / 70 + 0.5, y / 70 + 0.5);
  }
  return geo.rotateX(-Math.PI / 2);
}

/** Tanah: `tint` mewarnai tiap titik dan mengembalikan tingginya. */
export function ground(skin: Surface, tint: (x: number, z: number, c: THREE.Color) => number | void): THREE.Mesh {
  const geo = plot();
  const p = geo.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    p.setY(i, tint(p.getX(i), p.getZ(i), c) ?? 0);
    c.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, std(0xffffff, 1, { ...skin, vertexColors: true, userData: { ...skin.userData, floor: true } }));
  m.receiveShadow = true;
  return m;
}

/** Tanah luas di kejauhan, supaya cakrawalanya tidak terpotong. */
export function beyond(color: number, y: number, rough = 1): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CircleGeometry(88, 48).rotateX(-Math.PI / 2), std(color, rough, { userData: { floor: true } }));
  m.position.y = y;
  return m;
}

/** Sebar benda kecil. Hiasan saja, terlalu kecil untuk ngumpet. */
export function scatter(rng: Rng, geo: THREE.BufferGeometry, n: number, y: number, size: readonly [number, number], tints: readonly number[], extra: THREE.MeshStandardMaterialParameters = {}): THREE.InstancedMesh {
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  const m = new THREE.InstancedMesh(geo, std(0xffffff, 0.85, extra), n);
  for (let i = 0; i < n; i++) {
    const s = (size[0] + rng() * (size[1] - size[0])) * LOW;
    o.position.set((rng() * 2 - 1) * (YARD.w + 1), y, (rng() * 2 - 1) * (YARD.h + 1));
    o.rotation.set((rng() - 0.5) * 0.35, rng() * 6.3, (rng() - 0.5) * 0.35);
    o.scale.setScalar(s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, c.set(pick(rng, tints)));
  }
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
}

/** Banyak benda sejenis sekali gambar: letak, putaran Y, ukuran, warna. */
export function many(geo: THREE.BufferGeometry, mat: THREE.Material, list: readonly { at: readonly [number, number, number]; turn?: number; tilt?: number; size?: number | readonly [number, number, number]; tint?: number }[], shadow = true): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  list.forEach(({ at, turn = 0, tilt = 0, size = 1, tint = 0xffffff }, i) => {
    o.position.set(...at);
    o.rotation.set(tilt, turn, 0, 'YXZ');
    if (typeof size === 'number') o.scale.setScalar(size);
    else o.scale.set(...size);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, c.set(tint));
  });
  m.castShadow = m.receiveShadow = shadow;
  m.frustumCulled = false;
  return m;
}

const BLADE = new THREE.BufferGeometry();
BLADE.setAttribute('position', new THREE.Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, -0.022, 0.5, 0.05, 0.022, 0.5, 0.05, 0, 1, 0.2], 3));
BLADE.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
BLADE.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);

/** Rumpun rumput. `spot` memilih letak dan tinggi satu rumpun, atau null kalau letaknya tidak cocok. */
export function tufts(rng: Rng, n: number, hue: readonly [number, number, number], spot: () => { x: number; z: number; tall: number; wide?: number } | null): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(BLADE, std(0xffffff, 0.8, { ...two, userData: { thin: true } }), n);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  for (let i = 0; i < n; ) {
    const s = spot();
    if (!s) continue;
    const wide = s.wide ?? 1;
    for (let k = 0; k < 7 && i < n; k++, i++) {
      o.position.set(s.x + (rng() - 0.5) * 0.3 * wide, 0, s.z + (rng() - 0.5) * 0.3 * wide);
      o.rotation.set((rng() - 0.5) * 0.5, rng() * 6.3, (rng() - 0.5) * 0.5);
      o.scale.set((1 + rng()) * wide, s.tall * (0.55 + rng() * 0.7), 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setHSL(hue[0] + rng() * 0.06, hue[1], hue[2] + rng() * 0.16));
    }
  }
  m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
}

/** Jarak pagar dari tepi main. Pintu ayam memotong sisi belakang. */
export const RIM = { w: YARD.w + 1.6, h: YARD.h + 1.6 };
export const GAP = 2.7 * COOP;

/** Titik di sekeliling tempat main dengan jarak `step`, tanpa bagian pintu ayam. */
export function around(step: number, coopX: number): { at: [number, number, number]; turn: number }[] {
  const list: { at: [number, number, number]; turn: number }[] = [];
  for (let x = -RIM.w; x <= RIM.w; x += step) {
    if (Math.abs(x - coopX) > GAP) list.push({ at: [x, 0, -RIM.h], turn: 0 });
    list.push({ at: [x, 0, RIM.h], turn: 0 });
  }
  for (let z = -RIM.h; z <= RIM.h; z += step) list.push({ at: [-RIM.w, 0, z], turn: Math.PI / 2 }, { at: [RIM.w, 0, z], turn: Math.PI / 2 });
  return list;
}

/** Kayu atau tali mendatar di sekeliling, terpotong di pintu ayam. */
export function rails(y: number, thick: number, coopX: number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const bar = (len: number, x: number, z: number, turn: number) => {
    const m = mesh(new THREE.CylinderGeometry(thick, thick, len, 7).rotateZ(Math.PI / 2), mat, x, y, z);
    m.rotation.y = turn;
    g.add(m);
  };
  const { w, h } = RIM;
  bar(w * 2, 0, h, 0);
  bar(h * 2, -w, 0, Math.PI / 2);
  bar(h * 2, w, 0, Math.PI / 2);
  const left = coopX - GAP + w;
  const right = w - coopX - GAP;
  if (left > 0) bar(left, -w + left / 2, -h, 0);
  if (right > 0) bar(right, w - right / 2, -h, 0);
  return g;
}

export interface CoopLook {
  wall: number;
  trim: number;
  roof: number;
  ramp: number;
}

/** Lentera gantung yang menyala menjelang magrib. */
export function lantern(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const iron = std(0x3a3330, 0.6);
  g.add(
    mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.36, 10), std(0xffe9a8, 0.4, { emissive: LAMP, emissiveIntensity: 1.6 }), 0, 0, 0, false),
    mesh(new THREE.ConeGeometry(0.24, 0.17, 10), iron, 0, 0.27, 0, false), mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 10), iron, 0, -0.21, 0, false),
    mesh(new THREE.TorusGeometry(0.09, 0.018, 6, 14), iron, 0, 0.43, 0, false), mesh(new THREE.BoxGeometry(0.05, 0.05, 0.42), iron, 0, 0.53, -0.18, false),
    halo(0, 0, 0, 1.5),
  );
  g.position.set(x, y, z);
  return g;
}

/** Lentera di pagar belakang dan samping, dengan cahaya jatuh di tanah. */
export function fenceLights(coopX: number, y: number): THREE.Group {
  const g = new THREE.Group();
  const { w, h } = RIM;
  const spots = [-9.4, -3.2, 3, 9.6].filter((x) => Math.abs(x - coopX) > GAP + 1.4).map((x) => [x, -h + 0.42, 0]);
  spots.push([-w + 0.42, -1.5, Math.PI / 2], [w - 0.42, 3.4, -Math.PI / 2]);
  for (const [x, z, turn] of spots) {
    const l = lantern(x, y, z);
    l.rotation.y = turn;
    g.add(l, halo(x + Math.sin(turn) * 1.3, 0.05, z + Math.cos(turn) * 1.3, 3, true));
  }
  return g;
}

/** Rumah tempat ayam keluar. */
export function coop(x: number, look: CoopLook): THREE.Group {
  const g = new THREE.Group();
  const wall = std(look.wall, 0.9, { ...planksUp });
  const trim = std(look.trim, 0.8);
  g.position.set(x, 0, -YARD.h - 1.9);
  g.scale.setScalar(COOP);
  // Dinding depan disusun mengelilingi pintu supaya ayam benar-benar keluar dari lubang.
  g.add(
    mesh(new THREE.BoxGeometry(1, 5, 0.2), wall, -2.2, 2.5, 1.5), mesh(new THREE.BoxGeometry(1, 5, 0.2), wall, 2.2, 2.5, 1.5),
    mesh(new THREE.BoxGeometry(3.4, 0.6, 0.2), wall, 0, 4.9, 1.5), mesh(new THREE.BoxGeometry(5.4, 5.2, 0.2), std(0x3a221a, 1), 0, 2.6, -1.8),
    mesh(new THREE.BoxGeometry(0.2, 5.2, 3.4), wall, -2.6, 2.6, -0.1), mesh(new THREE.BoxGeometry(0.2, 5.2, 3.4), wall, 2.6, 2.6, -0.1),
    mesh(new THREE.BoxGeometry(0.22, 4.7, 0.3), trim, -1.75, 2.35, 1.6), mesh(new THREE.BoxGeometry(0.22, 4.7, 0.3), trim, 1.75, 2.35, 1.6), mesh(new THREE.BoxGeometry(3.7, 0.24, 0.3), trim, 0, 4.7, 1.6),
  );
  for (const s of [-1, 1]) {
    const roof = mesh(new THREE.BoxGeometry(3.7, 0.24, 4.6), std(look.roof, 0.9, { ...planksFlat }), s * 1.5, 6.1, 0);
    roof.rotation.z = -s * 0.6;
    g.add(roof);
  }
  const ramp = mesh(new THREE.BoxGeometry(2.6, 0.06, 1.6), std(look.ramp, 0.9, { ...grainFlat }), 0, 0.03, 2.4);
  g.add(ramp);
  // Bilah pijakan, jerami di ambang pintu, bubungan, dan jendela bundar.
  const straw = std(0xe2bd5e, 0.95);
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.BoxGeometry(2.4, 0.05, 0.09), trim, 0, 0.08, 1.85 + i * 0.36));
  for (let i = 0; i < 26; i++) {
    const s = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 4), straw, ((i * 0.618) % 1 - 0.5) * 3, 0.06 + (i % 4) * 0.03, 1 + ((i * 0.37) % 1) * 1.1, false);
    s.rotation.set(Math.PI / 2, 0, i * 1.9);
    g.add(s);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const row = mesh(new THREE.BoxGeometry(0.1, 0.1, 4.7), trim, s * (0.25 + i * 0.86), 6.98 - (0.05 + i * 0.86) * 0.684, 0);
    row.rotation.z = -s * 0.6;
    g.add(row);
  }
  g.add(
    mesh(new THREE.CylinderGeometry(0.13, 0.13, 4.8, 8).rotateX(Math.PI / 2), trim, 0, 7.05, 0),
    mesh(new THREE.TorusGeometry(0.42, 0.09, 8, 22), trim, 0, 5.75, 1.62), mesh(new THREE.CircleGeometry(0.4, 20), std(0x2c1a14, 1), 0, 5.75, 1.6, false),
    mesh(new THREE.BoxGeometry(3.4, 1.7, 0.2), wall, 0, 5.8, 1.45),
  );
  for (const s of [-1, 1]) g.add(lantern(s * 2.3, 3.7, 1.95));
  g.add(halo(0, 0.05, 3.6, 4.2, true));
  return g;
}

/** Batu besar yang setengah terpendam. */
export function boulder(s: Solid, color: number, mossy = true): THREE.Mesh {
  const rock = mesh(new THREE.SphereGeometry(s.r * 1.05, 32, 20), std(color, 1, { ...stone }));
  const p = rock.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + 0.1 * Math.sin(p.getX(i) * 5 + s.x) * Math.cos(p.getZ(i) * 4);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k);
  }
  rock.geometry.computeVertexNormals();
  rock.position.y = s.r * 0.3;
  // Lumut di sisi yang teduh.
  const moss = new THREE.Mesh(rock.geometry.clone().scale(1.025, 1.025, 1.025), std(0x7f9a4a, 1, { ...soil }));
  const q = moss.geometry.attributes.position;
  for (let i = 0; i < q.count; i++) {
    const over = q.getY(i) - s.r * (0.62 + 0.1 * Math.sin(q.getX(i) * 7 + q.getZ(i) * 4) + 0.2 * (q.getX(i) / s.r));
    if (over < 0) q.setXYZ(i, q.getX(i) * 0.93, q.getY(i) * 0.93, q.getZ(i) * 0.93);
  }
  moss.geometry.computeVertexNormals();
  if (mossy) rock.add(moss);
  return rock;
}

/** Karung goni gemuk yang diikat di atas. */
export function sack(r: number, cloth: number, fill: number): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(r, 26, 18);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / r;
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const k = (y < 0 ? 1.02 : 1 - 0.18 * y) * (1 + 0.03 * Math.sin(a * 7 + y * 4));
    p.setXYZ(i, p.getX(i) * k, Math.max(-0.72, y) * r * 1.1, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  const lip = mesh(new THREE.TorusGeometry(r * 0.52, r * 0.13, 8, 22).rotateX(Math.PI / 2), std(cloth, 0.95), 0, r * 1.72, 0);
  g.add(mesh(geo, std(cloth, 0.95, { ...weave }), 0, r * 0.79, 0), lip, mesh(new THREE.SphereGeometry(r * 0.5, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(fill, 0.9), 0, r * 1.66, 0));
  return g;
}

/** Gentong tanah liat berisi air. */
export function jar(r: number, clay: number): THREE.Group {
  const g = new THREE.Group();
  const line = [[0.55, 0], [0.86, 0.35], [1, 0.8], [0.92, 1.25], [0.66, 1.6], [0.62, 1.75], [0.74, 1.86], [0.66, 1.88], [0.54, 1.72]].map(([x, y]) => new THREE.Vector2(x * r, y * r));
  g.add(mesh(new THREE.LatheGeometry(new THREE.SplineCurve(line).getPoints(36), 32), std(clay, 0.8, { ...stone, ...two })));
  // Lingkaran hias dan bercak tanah liat.
  for (const [y, k] of [[1.02, 1], [1.12, 0.985], [0.5, 0.93]]) g.add(mesh(new THREE.TorusGeometry(r * k, r * 0.025, 6, 32).rotateX(Math.PI / 2), std(0xe9c79a, 0.8), 0, r * y, 0, false));
  const water = mesh(new THREE.CircleGeometry(r * 0.6, 24).rotateX(-Math.PI / 2), std(0x9fd0d8, 0.08), 0, r * 1.62, 0, false);
  g.add(water);
  return g;
}

/** Pohon kelapa yang batangnya melengkung. */
export function palm(tall: number, lean: number, rng: Rng, fat = 1): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0xa88460, 1, { ...grainUp });
  const top = new THREE.Vector3(lean, tall, lean * 0.3);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.2, 0), new THREE.Vector3(lean * 0.12, tall * 0.35, 0), new THREE.Vector3(lean * 0.5, tall * 0.72, lean * 0.12), top]);
  const trunk = new THREE.TubeGeometry(curve, 26, 0.5 * fat, 12);
  const p = trunk.attributes.position;
  const mid = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= 26; i++) {
    curve.getPointAt(i / 26, mid);
    // Makin ke atas makin ramping, dengan ruas bekas pelepah.
    const k = (1.35 - 0.75 * Math.min(1, (i / 26) * 1.6)) * (i % 2 ? 1.08 : 0.95);
    for (let j = 0; j <= 12; j++) {
      const n = i * 13 + j;
      v.fromBufferAttribute(p, n).sub(mid).multiplyScalar(k).add(mid);
      p.setXYZ(n, v.x, v.y, v.z);
    }
  }
  trunk.computeVertexNormals();
  g.add(mesh(trunk, wood));
  const frond = std(0x5f9a3c, 0.75, { ...two, userData: { thin: true } });
  const pale = std(0x7fb04a, 0.75, { ...two, userData: { thin: true } });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + rng() * 0.3;
    const len = (2.6 + rng() * 0.7) * fat;
    const geo = new THREE.PlaneGeometry(1, 1, 16, 4);
    const q = geo.attributes.position;
    for (let k = 0; k < q.count; k++) {
      const u = q.getX(k) + 0.5;
      const w = q.getY(k) * 2;
      const wide = 0.62 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.12)) * (k % 2 ? 1 : 0.7);
      q.setXYZ(k, u * len, 0.7 * Math.sin(u * 2.2) - 2.1 * u * u - Math.abs(w) * 0.3, w * wide * fat);
    }
    geo.computeVertexNormals();
    const leaf = mesh(geo, i % 2 ? frond : pale, top.x, top.y, top.z);
    leaf.rotation.y = a;
    g.add(leaf);
  }
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.SphereGeometry(0.3 * fat, 14, 10), std(i % 2 ? 0x6a8f36 : 0x8a6038, 0.7), top.x + Math.cos(i * 1.7) * 0.42 * fat, top.y - 0.35, top.z + Math.sin(i * 1.7) * 0.42 * fat));
  return g;
}

/** Tenda dari kain, kertas, atau daun: `edge` menentukan lebarnya sepanjang badan (-1 sampai 1). */
export function sheet(len: number, wide: number, arch: number, edge: (u: number) => number, fold = false): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, 22, 14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2;
    const v = p.getY(i) * 2;
    const y = fold ? arch * (1 - Math.abs(v) ** 1.15) + 0.04 * Math.sin(u * 5 + v * 3) + 0.03 : arch * (1 - 0.72 * u * u) * (1 - 0.72 * v * v) + 0.03;
    p.setXYZ(i, u * len, y, v * wide * edge(u));
  }
  g.computeVertexNormals();
  return g;
}
