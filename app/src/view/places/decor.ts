import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng } from '@ayam/game/rng';
import { canvasTexture, mesh, std } from '../models';
import { leafGeometry, many, pick, two } from './kit';

/** Bagian latar yang bergerak pelan. `t` dalam detik. */
export interface Live {
  root: THREE.Object3D;
  move(t: number): void;
}

type Spot = readonly [number, number, number];

function streaks(upright: boolean): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = '#f4f0ea';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 46; i++) {
      const at = (i * 61.8) % 256;
      g.strokeStyle = `rgba(84,50,24,${0.1 + ((i * 7) % 5) * 0.05})`;
      g.lineWidth = 1 + ((i * 3) % 4);
      g.beginPath();
      for (let k = 0; k <= 256; k += 16) {
        const w = at + Math.sin(k * 0.025 + i) * 5;
        if (upright) g.lineTo(w, k);
        else g.lineTo(k, w);
      }
      g.stroke();
    }
    for (const [x, y] of [[70, 90], [186, 200]]) {
      g.fillStyle = 'rgba(84,50,24,.45)';
      g.beginPath();
      g.ellipse(x, y, upright ? 7 : 13, upright ? 13 : 7, 0, 0, 7);
      g.fill();
    }
  });
}
/** Serat kayu untuk papan tegak dan papan rebah. */
export const grainUp = streaks(true);
export const grainFlat = streaks(false);

/** Anyaman karung goni, bambu, dan tikar. */
export const weave = canvasTexture(128, 128, (g) => {
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      g.fillStyle = (x + y) % 2 ? 'rgba(90,60,25,.2)' : 'rgba(90,60,25,.06)';
      g.fillRect(x * 8, y * 8, 7, 7);
    }
  }
});
weave.repeat.set(9, 6);

/** Papan bertulisan. */
export function sign(text: string, w: number, h: number, paper: string, ink: string): THREE.Mesh {
  const map = canvasTexture(256, Math.round((256 * h) / w), (g) => {
    const { width, height } = g.canvas;
    g.fillStyle = paper;
    g.fillRect(0, 0, width, height);
    g.strokeStyle = ink;
    g.lineWidth = 6;
    g.strokeRect(9, 9, width - 18, height - 18);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `900 ${height * 0.56}px system-ui, sans-serif`;
    g.fillText(text, width / 2, height / 2 + height * 0.04, width - 36);
  });
  return mesh(new THREE.PlaneGeometry(w, h), std(0xffffff, 0.85, { map, ...two }), 0, 0, 0, false);
}

/** Jejak kaki ayam di tanah. Datar, jadi tidak mengganggu gerak. */
export function tracks(rng: Rng, walks: number, color: number, opacity = 0.5): THREE.InstancedMesh {
  const toe = (a: number, len: number) => new THREE.PlaneGeometry(0.075, len).rotateX(-Math.PI / 2).translate(0, 0, -len / 2).rotateY(a);
  const foot = mergeGeometries([toe(0, 0.46), toe(0.62, 0.38), toe(-0.62, 0.38), toe(Math.PI, 0.18)]);
  const list = [];
  for (let i = 0; i < walks; i++) {
    let x = (rng() * 2 - 1) * 10;
    let z = (rng() * 2 - 1) * 7.5;
    let dir = rng() * 6.3;
    for (let k = 0; k < 11; k++) {
      dir += (rng() - 0.5) * 0.4;
      x -= Math.sin(dir) * 0.72;
      z -= Math.cos(dir) * 0.72;
      if (Math.abs(x) > 11.6 || Math.abs(z) > 8.6) break;
      const s = k % 2 ? 0.24 : -0.24;
      list.push({ at: [x + Math.cos(dir) * s, 0.012, z - Math.sin(dir) * s] as const, turn: dir });
    }
  }
  const m = many(foot, std(color, 1, { transparent: true, opacity, depthWrite: false }), list, false);
  m.receiveShadow = true;
  return m;
}

/** Bunga bertangkai. Letaknya di tepi, atau sangat pendek di tengah rumput. */
export function flowers(rng: Rng, n: number, tints: readonly number[], spot: () => { x: number; z: number; tall: number }): THREE.Group {
  const petals = mergeGeometries(Array.from({ length: 6 }, (_, i) => new THREE.CircleGeometry(0.075, 8).scale(1, 0.62, 1).rotateX(-Math.PI / 2).translate(0.1, 0.012, 0).rotateY((i / 6) * Math.PI * 2)));
  const at = Array.from({ length: n }, spot);
  const turn = at.map(() => ({ turn: rng() * 6.3, tilt: (rng() - 0.3) * 0.9, size: 0.8 + rng() * 0.8, tint: pick(rng, tints) }));
  return new THREE.Group().add(
    many(petals, std(0xffffff, 0.7, two), at.map(({ x, z, tall }, i) => ({ at: [x, tall, z] as const, ...turn[i] })), false),
    many(new THREE.SphereGeometry(0.045, 8, 6), std(0xf7b928, 0.7), at.map(({ x, z, tall }, i) => ({ at: [x, tall + 0.02, z] as const, size: turn[i].size })), false),
    many(new THREE.CylinderGeometry(0.012, 0.018, 1, 4).translate(0, 0.5, 0), std(0x5f8f3a, 0.8), at.map(({ x, z, tall }) => ({ at: [x, 0, z] as const, size: [1, tall, 1] as const })), false),
  );
}

/** Jamur kecil bergerombol. */
export function mushrooms(rng: Rng, spots: readonly Spot[], cap = 0xd0452f): THREE.Group {
  const list = spots.flatMap(([x, z, size]) => Array.from({ length: 4 }, (_, i) => ({ x: x + Math.cos(i * 1.7) * 0.22 * size, z: z + Math.sin(i * 1.7) * 0.22 * size, s: size * (0.6 + rng() * 0.5) })));
  const dots = list.flatMap(({ x, z, s }) => Array.from({ length: 5 }, (_, i) => ({ at: [x + Math.cos(i * 1.26) * 0.09 * s, 0.31 * s, z + Math.sin(i * 1.26) * 0.09 * s] as const, size: s })));
  return new THREE.Group().add(
    many(new THREE.CylinderGeometry(0.035, 0.05, 0.24, 8).translate(0, 0.12, 0), std(0xf6ead2, 0.8), list.map(({ x, z, s }) => ({ at: [x, 0, z] as const, size: s }))),
    many(new THREE.SphereGeometry(0.15, 16, 8, 0, 6.3, 0, 1.5).scale(1, 0.75, 1).translate(0, 0.22, 0), std(cap, 0.45), list.map(({ x, z, s }) => ({ at: [x, 0, z] as const, size: s }))),
    many(new THREE.SphereGeometry(0.02, 6, 5), std(0xfff6e2, 0.7), dots, false),
  );
}

/** Semak: gumpalan yang ditutup daun, supaya tepinya tidak licin. */
export function bushes(rng: Rng, list: readonly { at: Spot; size: number; tint: number }[], leaf = 0.75): THREE.Group {
  const leaves = [];
  const c = new THREE.Color();
  for (const { at: [x, y, z], size, tint } of list) {
    for (let i = 0; i < 46; i++) {
      const up = rng() * 1.5 - 0.35;
      const a = rng() * Math.PI * 2;
      const flat = Math.cos(up) * size * 0.98;
      leaves.push({ at: [x + Math.cos(a) * flat, y + Math.sin(up) * size * 0.98, z + Math.sin(a) * flat] as const, turn: -a, tilt: (rng() - 0.5) * 1.2, size: leaf * (0.7 + rng() * 0.7), tint: c.set(tint).offsetHSL(0, 0, (rng() - 0.35) * 0.13).getHex() });
    }
  }
  return new THREE.Group().add(
    many(new THREE.IcosahedronGeometry(1, 2), std(0xffffff, 0.95), list.map(({ at, size, tint }) => ({ at, size, tint })), false),
    many(leafGeometry(1, 0.5, 0.25, 4).rotateZ(-0.7), std(0xffffff, 0.8, two), leaves, false),
  );
}

/** Pot bunga kecil di tepi pagar. */
export function flowerpot(rng: Rng, clay: number, bloom: number): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.36, 0.26, 0.55, 18), std(clay, 0.8), 0, 0.28, 0), mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.13, 18), std(clay, 0.8), 0, 0.56, 0));
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    const leaf = mesh(leafGeometry(0.3, 0.11, 0.08, 6), std(i % 2 ? 0x5a9a42 : 0x74b050, 0.7, two), Math.cos(a) * 0.2, 0.78, Math.sin(a) * 0.2, false);
    leaf.rotation.set(0, -a, 0.7, 'YXZ');
    g.add(leaf, mesh(new THREE.IcosahedronGeometry(0.1, 1), std(bloom, 0.7), Math.cos(a) * 0.24 * rng(), 0.95 + rng() * 0.25, Math.sin(a) * 0.24 * rng(), false));
  }
  return g;
}

/** Nama awan, supaya warnanya bisa ikut cuaca. */
export const CLOUDS = 'awan';

/** Awan yang bergeser pelan. */
export function clouds(rng: Rng, spots: readonly Spot[]): Live {
  const list = spots.flatMap(([x, y, z]) => Array.from({ length: 7 }, (_, i) => ({ at: [x + (i - 3) * 1.9, y + rng() * 0.9 - Math.abs(i - 3) * 0.25, z + rng() * 2] as const, size: [2.4 + rng(), 1.5 + rng() * 0.9 - Math.abs(i - 3) * 0.2, 1.8] as const })));
  const root = many(new THREE.IcosahedronGeometry(1, 2), std(0xffffff, 1, { emissive: 0xffffff, emissiveIntensity: 0.25 }), list, false);
  root.name = CLOUDS;
  return { root, move: (t) => void (root.position.x = Math.sin(t * 0.012) * 9) };
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  turn: number;
  /** Sayap: 0 rata, 1 ke atas. */
  flap: number;
}

/** Binatang bersayap: kupu-kupu, capung, camar, atau burung gereja. Hidungnya menghadap -Z. */
export function winged(n: number, body: THREE.BufferGeometry, coat: THREE.Material, wing: THREE.BufferGeometry, wingCoat: (i: number) => number, at: (i: number, t: number) => Pose): Live {
  const root = new THREE.Group();
  const trunk = new THREE.InstancedMesh(body, coat, n);
  const pair = [1, -1].map(() => new THREE.InstancedMesh(wing, std(0xffffff, 0.7, two), n));
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) for (const w of pair) w.setColorAt(i, c.set(wingCoat(i)));
  for (const m of [trunk, ...pair]) {
    m.frustumCulled = false;
    root.add(m);
  }
  const o = new THREE.Object3D();
  const move = (t: number) => {
    for (let i = 0; i < n; i++) {
      const p = at(i, t);
      o.position.set(p.x, p.y, p.z);
      o.scale.set(1, 1, 1);
      o.rotation.set(0, p.turn, 0, 'YXZ');
      o.updateMatrix();
      trunk.setMatrixAt(i, o.matrix);
      pair.forEach((w, k) => {
        const s = k ? -1 : 1;
        o.scale.x = s;
        o.rotation.z = p.flap * s;
        o.updateMatrix();
        w.setMatrixAt(i, o.matrix);
      });
    }
    for (const m of [trunk, ...pair]) m.instanceMatrix.needsUpdate = true;
  };
  move(0);
  return { root, move };
}

/** Sayap kupu-kupu: dua helai membulat dari badan ke kanan. */
export const butterflyWing = () => mergeGeometries([
  new THREE.CircleGeometry(0.15, 12).scale(1, 0.85, 1).rotateX(-Math.PI / 2).translate(0.14, 0, -0.06),
  new THREE.CircleGeometry(0.1, 12).rotateX(-Math.PI / 2).translate(0.1, 0, 0.1),
]);

export function together(...parts: Live[]): Live {
  const root = new THREE.Group().add(...parts.map((p) => p.root));
  return { root, move: (t) => parts.forEach((p) => p.move(t)) };
}

/** Kupu-kupu yang mengitari bunga di tepi. */
export function butterflies(spots: readonly Spot[], tints: readonly number[]): Live {
  return winged(spots.length, new THREE.CapsuleGeometry(0.018, 0.16, 3, 6).rotateX(Math.PI / 2), std(0x3a2b22, 0.8), butterflyWing(), (i) => tints[i % tints.length], (i, t) => {
    const [x, y, z] = spots[i];
    const a = t * 0.55 + i * 2.1;
    return { x: x + Math.cos(a) * 1.3, y: y + Math.sin(t * 1.7 + i) * 0.3, z: z + Math.sin(a) * 0.9, turn: -a - Math.PI, flap: 0.35 + Math.sin(t * 13 + i * 2) * 0.85 };
  });
}

/** Barisan kecil yang berjalan bolak-balik di satu jalur, misalnya semut, anak bebek, atau kepiting. */
export function parade(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, at: (i: number, t: number) => { x: number; y: number; z: number; turn: number }): Live {
  const root = new THREE.InstancedMesh(geo, mat, n);
  root.frustumCulled = false;
  root.castShadow = true;
  const o = new THREE.Object3D();
  const move = (t: number) => {
    for (let i = 0; i < n; i++) {
      const p = at(i, t);
      o.position.set(p.x, p.y, p.z);
      o.rotation.set(0, p.turn, 0);
      o.updateMatrix();
      root.setMatrixAt(i, o.matrix);
    }
    root.instanceMatrix.needsUpdate = true;
  };
  move(0);
  return { root, move };
}

/** Satukan beberapa bentuk berwarna jadi satu, untuk dipakai berulang. */
export function painted(parts: readonly [THREE.BufferGeometry, number][]): THREE.BufferGeometry {
  const c = new THREE.Color();
  return mergeGeometries(parts.map(([geo, tint]) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    c.set(tint);
    for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
    return g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }));
}
export const paint = (rough = 0.7) => std(0xffffff, rough, { vertexColors: true });

/** Tali melengkung dengan bendera kecil yang berkibar. */
export function strung(lines: readonly (readonly [Spot, Spot, number])[], flag: THREE.BufferGeometry, tints: readonly number[], step: number): Live {
  const root = new THREE.Group();
  const cord = std(0xf4ecdc, 0.9);
  const hung: { p: THREE.Vector3; turn: number }[] = [];
  for (const [from, to, sag] of lines) {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const curve = new THREE.QuadraticBezierCurve3(a, a.clone().add(b).multiplyScalar(0.5).setY((a.y + b.y) / 2 - sag), b);
    root.add(mesh(new THREE.TubeGeometry(curve, 14, 0.02, 4), cord, 0, 0, 0, false));
    const n = Math.round(curve.getLength() / step);
    for (let i = 1; i < n; i++) hung.push({ p: curve.getPoint(i / n), turn: Math.atan2(a.z - b.z, b.x - a.x) });
  }
  const cloth = many(flag, std(0xffffff, 0.7, two), hung.map(({ p }, i) => ({ at: [p.x, p.y, p.z] as const, tint: tints[i % tints.length] })), false);
  root.add(cloth);
  const o = new THREE.Object3D();
  const move = (t: number) => {
    hung.forEach(({ p, turn }, i) => {
      o.position.copy(p);
      o.rotation.set(0.15 + Math.sin(t * 2.6 + i * 0.9) * 0.35, turn, 0, 'YXZ');
      o.updateMatrix();
      cloth.setMatrixAt(i, o.matrix);
    });
    cloth.instanceMatrix.needsUpdate = true;
  };
  move(0);
  return { root, move };
}

/** Satu benda yang digerakkan bebas. */
export function moving(root: THREE.Object3D, move: (t: number, root: THREE.Object3D) => void): Live {
  return { root, move: (t) => move(t, root) };
}
