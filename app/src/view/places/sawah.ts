import * as THREE from 'three';
import { PLAYER, YARD } from '@ayam/game/config';
import type { Solid } from '@ayam/game/places';
import type { Rng } from '@ayam/game/rng';
import { grassy } from '../ground';
import { canvasTexture, mesh, std } from '../models';
import { bushes, butterflyWing, clouds, flowers, grainFlat, grainUp, painted, paint, parade, strung, together, tracks, weave, winged } from './decor';
import { around, beyond, boulder, coop, ground, jar, leafGeometry, many, palm, pick, rails, RIM, sack, scatter, specks, tube, tufts, two, veins, type Scenery } from './kit';

const STRAW = 0xe2bd5e;
const BAMBOO = 0xb9a552;

/** Lumpur kering sehabis panen, dengan pematang rumput di tepinya. */
function soil(rng: Rng): THREE.Mesh {
  const mud = new THREE.Color(0xb58d5c);
  const dry = new THREE.Color(0xd0ab72);
  const grass = new THREE.Color(0x7fa845);
  // Retakan lumpur: jaring yang simpulnya digeser acak dan bersambung di tepinya.
  const map = specks(rng, 1.2);
  const g = (map.image as HTMLCanvasElement).getContext('2d')!;
  const n = 7;
  const knot = Array.from({ length: n * n }, () => [rng() * 0.7, rng() * 0.7]);
  const at = (i: number, j: number) => {
    const [a, b] = knot[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
    return [((i + a) / n) * 512, ((j + b) / n) * 512] as const;
  };
  g.strokeStyle = 'rgba(92,60,32,.42)';
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
    for (const [di, dj] of [[1, 0], [0, 1]]) {
      if ((i * 3 + j * 5 + di) % 4 === 0) continue;
      g.lineWidth = 2 + ((i + j + 9) % 3);
      g.beginPath();
      g.moveTo(...at(i, j));
      g.lineTo(...at(i + di, j + dj));
      g.stroke();
    }
  }
  return ground(map, (x, z, c) => {
    c.lerpColors(mud, dry, 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(z * 0.6) * 1.4)).lerp(grass, grassy('sawah', x, z));
  });
}

/** Bekas batang padi yang dipotong, berbaris. Terlalu pendek untuk ngumpet. */
function stubble(rng: Rng): THREE.InstancedMesh {
  return tufts(rng, 2600, [0.11, 0.5, 0.48], () => {
    const x = Math.round((rng() * 2 - 1) * 11) + (rng() - 0.5) * 0.15;
    const z = Math.round((rng() * 2 - 1) * 8 * 1.4) / 1.4 + (rng() - 0.5) * 0.15;
    // Tempat mulai dibersihkan, supaya tidak menutupi pemain di beranda.
    if (Math.hypot(x - PLAYER.startX, z - PLAYER.startY) < 2.4) return null;
    return { x, z, tall: 0.2, wide: 0.7 };
  });
}

/** Padi yang belum dipanen mengelilingi petaknya. */
function paddy(rng: Rng, coopX: number): THREE.InstancedMesh {
  return tufts(rng, 9500, [0.16, 0.6, 0.38], () => {
    const x = (rng() * 2 - 1) * (YARD.w + 7);
    const z = (rng() * 2 - 1) * (YARD.h + 7);
    if (Math.abs(x) < RIM.w + 0.4 && Math.abs(z) < RIM.h + 0.4) return null;
    if (z < 0 && Math.abs(x - coopX) < 3.4) return null;
    return { x, z, tall: 3 + rng() * 0.8, wide: 2.2 };
  });
}

function scarecrow(): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0x8a6239, 0.9, { map: grainUp });
  const plaid = canvasTexture(128, 128, (c) => {
    c.fillStyle = '#c4452f';
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = 'rgba(40,20,30,.5)';
    for (let i = 0; i < 128; i += 32) {
      c.fillRect(i, 0, 9, 128);
      c.fillRect(0, i, 128, 9);
    }
  });
  plaid.repeat.set(3, 2);
  const cloth = std(0xffffff, 0.9, { map: plaid, ...two });
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.5, 0.06), std(0x3f6fa0, 0.9), 0.3, 2.7, 0.78), mesh(new THREE.TorusGeometry(0.5, 0.12, 8, 20).rotateX(Math.PI / 2), std(0xf5aa24, 0.9), 0, 4.05, 0));
  for (let i = 0; i < 16; i++) g.add(tube([[Math.cos(i * 0.4) * 0.85, 2.1, Math.sin(i * 0.4) * 0.85], [Math.cos(i * 0.4) * 1, 1.7, Math.sin(i * 0.4) * 1]], 0.03, std(STRAW, 0.9)));
  g.add(
    mesh(new THREE.CylinderGeometry(0.16, 0.2, 5, 10), wood, 0, 2.5, 0),
    mesh(new THREE.CylinderGeometry(0.12, 0.12, 4.2, 8).rotateZ(Math.PI / 2), wood, 0, 3.7, 0),
    mesh(new THREE.CylinderGeometry(0.55, 0.95, 1.9, 14, 1, true), cloth, 0, 3, 0),
    mesh(new THREE.SphereGeometry(0.62, 20, 14), std(0xecd3a0, 0.9), 0, 4.75, 0),
    mesh(new THREE.ConeGeometry(1.25, 0.75, 24, 1, true), std(STRAW, 0.8, two), 0, 5.4, 0),
  );
  for (const s of [-1, 1]) {
    const sleeve = mesh(new THREE.CylinderGeometry(0.34, 0.44, 1.5, 12, 1, true).rotateZ(Math.PI / 2), cloth, s * 1.15, 3.7, 0);
    const eye = mesh(new THREE.SphereGeometry(0.09, 10, 8), std(0x2c2a30, 0.4), s * 0.22, 4.82, 0.57);
    g.add(sleeve, eye);
    for (let i = 0; i < 5; i++) g.add(tube([[s * 1.85, 3.7, 0], [s * 2.2, 3.7 + (i - 2) * 0.12, (i % 2) * 0.14], [s * 2.5, 3.6 + (i - 2) * 0.24, (i % 2) * 0.2]], 0.035, std(STRAW, 0.9)));
  }
  g.add(tube([[-0.22, 4.55, 0.57], [0, 4.46, 0.62], [0.22, 4.55, 0.57]], 0.035, std(0x2c2a30, 0.6)));
  return g;
}

/** Gulungan jerami. */
function hay(rng: Rng, r: number): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(r * 1.08, 30, 20);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / r;
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const k = (1 - 0.32 * Math.max(0, y)) * (1 + 0.035 * Math.sin(a * 17) + 0.02 * Math.sin(y * 24));
    p.setXYZ(i, p.getX(i) * k, Math.max(-0.4 * r, p.getY(i) * 1.75), p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  g.add(mesh(geo, std(STRAW, 0.95), 0, r * 0.4, 0));
  g.add(many(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 4), std(0xffffff, 0.9), Array.from({ length: 130 }, () => {
    const a = rng() * 6.3;
    const y = rng() * 1.8;
    const far = r * 1.06 * Math.sqrt(Math.max(0.05, 1 - (y / 2.3) ** 2));
    return { at: [Math.cos(a) * far, y * r * 0.95, Math.sin(a) * far] as const, turn: rng() * 6.3, tilt: 0.6 + rng() * 1.6, tint: pick(rng, [0xf0d27c, 0xd6ac4a, 0xc79a3c]) };
  })));
  return g;
}

/** Lesung kayu dengan alunya. */
function mortar(r: number): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0x8b5e3a, 0.85, { map: grainFlat, ...two });
  const line = [[0.7, 0], [0.62, 0.35], [0.8, 0.7], [1, 1.05], [0.86, 1.08], [0.6, 0.7], [0, 0.55]].map(([x, y]) => new THREE.Vector2(x * r, y * r));
  g.add(mesh(new THREE.LatheGeometry(line, 26), wood));
  const pestle = mesh(new THREE.CylinderGeometry(0.11, 0.16, 2.4, 10), std(0xa87546, 0.8), r * 0.45, r * 1.5, 0);
  pestle.rotation.z = -0.55;
  g.add(pestle);
  return g;
}

function solids(rng: Rng, list: readonly Solid[]): THREE.Group {
  const g = new THREE.Group();
  for (const s of list) {
    const o = s.kind === 'hay' ? hay(rng, s.r) : s.kind === 'scarecrow' ? scarecrow() : s.kind === 'sack' ? sack(s.r, 0xcfae7a, 0xf1d98c) : s.kind === 'jar' ? jar(s.r, 0xa9583a) : s.kind === 'mortar' ? mortar(s.r) : new THREE.Group().add(boulder(s, 0x9c978c));
    o.position.set(s.x, 0, s.y);
    g.add(o);
  }
  return g;
}

/** Rumah kecil, kerbau, terasering, saluran air, dan alat tani. */
function extras(g: THREE.Group, rng: Rng): void {
  const wood = std(0x9a7044, 0.9, { map: grainUp });
  const straw = std(STRAW, 0.95, { map: weave });
  // Saluran air di sisi kanan, dengan teratai.
  g.add(mesh(new THREE.PlaneGeometry(1.05, 19.4).rotateX(-Math.PI / 2), std(0x6fb3b8, 0.08), 12.95, 0.03, 0, false));
  for (const x of [12.4, 13.5]) g.add(tube(Array.from({ length: 13 }, (_, i) => [x + Math.sin(i * 1.7) * 0.07, 0.02, -9.8 + i * 1.633] as const), 0.17, std(0x9a7448, 1)));
  for (let i = 0; i < 9; i++) {
    const z = -8.6 + i * 2.1 + rng();
    const pad = mesh(new THREE.CircleGeometry(0.2 + rng() * 0.1, 18, 0.3, 5.7).rotateX(-Math.PI / 2), std(0x5f9a4a, 0.6, two), 12.75 + rng() * 0.4, 0.05, z, false);
    g.add(pad);
    if (i % 3 === 0) g.add(mesh(new THREE.ConeGeometry(0.12, 0.16, 8, 1, true).rotateX(Math.PI), std(0xf29ab4, 0.7, two), pad.position.x, 0.14, z, false));
  }
  // Ikatan padi hasil panen bersandar di pagar.
  for (const [x, z] of [[-1.4, -9.9], [-0.4, -10], [0.6, -9.9], [10.6, -9.9], [11.4, -10], [-12.9, -3.4], [-12.9, -2.4], [-12.9, 6.6]]) {
    const b = new THREE.Group();
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4;
      const k = Math.sqrt(i / 18);
      b.add(tube([[Math.cos(a) * 0.3 * k, 0, Math.sin(a) * 0.3 * k], [Math.cos(a) * 0.13 * k, 0.8, Math.sin(a) * 0.13 * k], [Math.cos(a) * 0.36 * k, 1.5, Math.sin(a) * 0.36 * k], [Math.cos(a) * 0.62 * k, 1.42, Math.sin(a) * 0.62 * k]], 0.035, std(i % 3 ? 0xe0b850 : 0xb9b456, 0.9)));
    }
    b.add(mesh(new THREE.TorusGeometry(0.16, 0.05, 6, 16).rotateX(Math.PI / 2), std(0x9a6a34, 0.9), 0, 0.82, 0));
    b.position.set(x, 0, z);
    b.rotation.y = rng() * 6;
    g.add(b);
  }
  // Tampah berisi gabah, kendi, dan arit yang menancap di gulungan jerami.
  const tray = new THREE.Group();
  tray.add(mesh(new THREE.CylinderGeometry(0.85, 0.75, 0.13, 28), straw, 0, 0.09, 0), mesh(new THREE.TorusGeometry(0.85, 0.06, 6, 28).rotateX(Math.PI / 2), std(0x9a6a34, 0.8), 0, 0.17, 0), mesh(new THREE.SphereGeometry(0.62, 18, 8).scale(1, 0.22, 1), std(0xe8c566, 0.95), 0, 0.17, 0));
  tray.position.set(-12.6, 0, 1.2);
  g.add(tray);
  const arit = tube([[7.2, 2.4, -2.85], [7.4, 3, -2.7], [7.9, 3.2, -2.6], [8.3, 2.9, -2.6]], 0.06, std(0xc9d0d2, 0.3, { metalness: 0.4 }));
  g.add(arit, mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 8), wood, 7.15, 2.15, -2.9));
  // Bulir padi yang merunduk di tepi petak.
  g.add(many(new THREE.SphereGeometry(1, 6, 5).scale(0.075, 0.38, 0.075), std(0xffffff, 0.85), Array.from({ length: 900 }, () => {
    const side = Math.floor(rng() * 4);
    const u = rng() * 2 - 1;
    const far = 0.7 + rng() * 2.6;
    const [x, z] = side === 0 ? [u * 15, -RIM.h - far] : side === 1 ? [u * 15, RIM.h + far] : side === 2 ? [-RIM.w - far, u * 12] : [RIM.w + far, u * 12];
    return { at: [x, 2.1 + rng() * 1.1, z] as const, turn: rng() * 6.3, tilt: 0.5 + rng() * 0.7, tint: pick(rng, [0xe8c04a, 0xd9aa3a, 0xf0d06a]) };
  }).filter(({ at: [x, , z] }) => z > 0 || Math.abs(x + 5.6) > 3.6), false));
  g.add(flowers(rng, 60, [0xffffff, 0xc78ae0, 0xf5c23a], () => {
    const s = rng() < 0.5 ? -1 : 1;
    return rng() < 0.5 ? { x: (rng() * 2 - 1) * 11.8, z: s * (9.5 + rng() * 0.6), tall: 0.25 + rng() * 0.4 } : { x: -12.5 - rng() * 0.8, z: (rng() * 2 - 1) * 9, tall: 0.25 + rng() * 0.4 };
  }), tracks(rng, 10, 0x6f4c2c));
  // Saung bertiang di seberang.
  const hut = new THREE.Group();
  for (const x of [-2.6, 2.6]) for (const z of [-1.8, 1.8]) hut.add(mesh(new THREE.CylinderGeometry(0.17, 0.2, 7.4, 9), wood, x, 3.7, z, false));
  hut.add(mesh(new THREE.BoxGeometry(6.2, 0.3, 4.6), std(0xb08a55, 0.9, { map: grainFlat }), 0, 3.2, 0, false), mesh(new THREE.ConeGeometry(5.6, 3.3, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.8), straw, 0, 8.6, 0, false));
  for (const y of [4.2, 4.9]) hut.add(mesh(new THREE.BoxGeometry(5.4, 0.12, 0.12), wood, 0, y, 1.8, false));
  hut.position.set(8.4, 0, -18.5);
  hut.rotation.y = -0.25;
  g.add(hut);
  // Kerbau dengan bangau di punggungnya.
  const bull = new THREE.Group();
  const hide = std(0x5a5358, 0.95);
  const white = std(0xffffff, 0.8);
  bull.add(
    mesh(new THREE.CapsuleGeometry(1.35, 2.8, 8, 18).rotateZ(Math.PI / 2), hide, 0, 4.2, 0, false), mesh(new THREE.SphereGeometry(0.95, 18, 14).scale(1.25, 0.95, 0.9), hide, -3.1, 4.7, 0.3, false), mesh(new THREE.SphereGeometry(0.55, 14, 10), std(0x8a7d80, 0.9), -4, 4.4, 0.4, false),
    tube([[-2.9, 5.3, 0.9], [-2.6, 5.7, 1.8], [-3, 6.3, 2.3]], 0.17, std(0xd8cdb8, 0.6)), tube([[-2.9, 5.3, -0.5], [-2.6, 5.7, -1.3], [-3, 6.3, -1.8]], 0.17, std(0xd8cdb8, 0.6)), tube([[2.7, 4.7, 0], [3.2, 4, 0.1], [3.1, 3, 0.2]], 0.09, hide),
    mesh(new THREE.SphereGeometry(0.4, 14, 10).scale(1.4, 0.9, 0.8), white, 0.6, 6.4, 0, false), tube([[0.2, 6.5, 0], [-0.1, 7, 0], [0, 7.5, 0], [-0.3, 7.6, 0]], 0.1, white), mesh(new THREE.ConeGeometry(0.06, 0.45, 6).rotateZ(Math.PI / 2), std(0xf0a02a, 0.6), -0.6, 7.56, 0, false),
  );
  for (const z of [0.75, 1.15]) bull.add(mesh(new THREE.SphereGeometry(0.1, 8, 6), std(0x17120f, 0.2), -3.75, 5, z - 0.05, false));
  for (const x of [-1.5, 1.5]) for (const z of [-0.6, 0.6]) bull.add(mesh(new THREE.CylinderGeometry(0.36, 0.32, 3.4, 10), hide, x, 1.7, z, false));
  bull.position.set(16.5, 0, -17);
  bull.rotation.y = 0.35;
  g.add(bull);
  // Bukit bertingkat.
  for (const [x, z, k] of [[-22, -30, 1], [27, -31, 1.25]]) for (let i = 0; i < 7; i++) g.add(mesh(new THREE.CylinderGeometry((9.4 - i * 1.25) * k, (10 - i * 1.25) * k, 1.15, 26), std(i % 2 ? 0x8fbf4e : 0x6fa544, 1), x + i * 0.4, 0.5 + i * 1.15, z - i * 0.3, false));
  // Pohon pisang.
  for (const [x, z, h] of [[-15.6, -14.6, 5.4], [-17.4, -13, 6.2], [17.6, 6, 5.8], [-17, 14, 6]]) {
    const tree = new THREE.Group();
    tree.add(mesh(new THREE.CylinderGeometry(0.4, 0.55, h, 12), std(0x9fae58, 0.8, { map: grainUp }), 0, h / 2, 0, false));
    for (let i = 0; i < 8; i++) {
      const leaf = mesh(leafGeometry(2, 0.62, 0.7).translate(1.8, 0, 0), std(i % 2 ? 0x6fa83f : 0x86b84a, 0.7, { map: veins, ...two }), 0, h - 0.1, 0, false);
      leaf.rotation.set(0, i * 0.785 + rng() * 0.3, 0.45 + (i % 2) * 0.35, 'YXZ');
      tree.add(leaf);
    }
    for (let i = 0; i < 12; i++) tree.add(mesh(new THREE.CapsuleGeometry(0.1, 0.4, 4, 8), std(0xe9c93a, 0.6), 0.5 + Math.cos(i * 1.05) * 0.26, h - 1 - Math.floor(i / 6) * 0.45, 0.2 + Math.sin(i * 1.05) * 0.26, false));
    tree.position.set(x, 0, z);
    g.add(tree);
  }
  g.add(bushes(rng, Array.from({ length: 12 }, (_, i) => ({ at: [-30 + i * 5.4, 0.8, -26 - (i % 3)] as const, size: 2 + rng() * 1.4, tint: pick(rng, [0x5f9440, 0x76a84a]) }))));
}

function duckling(): THREE.BufferGeometry {
  return painted([
    [new THREE.SphereGeometry(0.2, 14, 10).scale(0.85, 0.75, 1.15).translate(0, 0.14, 0), 0xf7d046], [new THREE.SphereGeometry(0.13, 14, 10).translate(0, 0.36, -0.15), 0xf9d95c],
    [new THREE.ConeGeometry(0.05, 0.12, 8).rotateX(-Math.PI / 2).translate(0, 0.34, -0.31), 0xf08a2a], [new THREE.ConeGeometry(0.08, 0.16, 8).rotateX(2).translate(0, 0.22, 0.24), 0xf7d046],
    [new THREE.SphereGeometry(0.02, 6, 5).translate(0.08, 0.4, -0.24), 0x2c1a14], [new THREE.SphereGeometry(0.02, 6, 5).translate(-0.08, 0.4, -0.24), 0x2c1a14],
  ]);
}

function build(rng: Rng, list: readonly Solid[], coopX: number): THREE.Group {
  const g = new THREE.Group();
  const bamboo = std(BAMBOO, 0.7);
  g.add(
    soil(rng), stubble(rng), paddy(rng, coopX), solids(rng, list),
    scatter(rng, new THREE.CylinderGeometry(0.016, 0.022, 1, 4).rotateZ(Math.PI / 2), 420, 0.03, [0.3, 0.9], [0xf0d27c, 0xd6ac4a, 0xc79a3c]),
    scatter(rng, new THREE.DodecahedronGeometry(1, 0), 70, 0.02, [0.04, 0.12], [0x9a7a54, 0x8b867d]),
    many(new THREE.CylinderGeometry(0.13, 0.15, 2.3, 9), std(0xffffff, 0.7), around(2.05, coopX).map(({ at: [x, , z] }) => ({ at: [x, 1.05, z] as const, tint: pick(rng, [BAMBOO, 0xc9b765, 0xa3954a]) }))),
    rails(0.75, 0.09, coopX, bamboo), rails(1.6, 0.09, coopX, bamboo),
    coop(coopX, { wall: 0xc9a764, trim: 0x8a6239, roof: 0xb08a45, ramp: 0xa87c50 }),
    beyond(0x9dbb58, -0.06),
  );
  extras(g, rng);
  // Gunung dan bukit di kejauhan, ditutup kabut.
  for (const [x, z, r, h, c] of [[-26, -44, 22, 21, 0x6d93a0], [6, -50, 27, 26, 0x5f8797], [34, -42, 18, 15, 0x7da19b], [-46, -14, 14, 9, 0x86aa80], [45, 6, 16, 9, 0x86aa80]] as const) {
    g.add(mesh(new THREE.ConeGeometry(r, h, 20, 4), std(c, 1), x, h / 2 - 1, z, false));
  }
  for (const [x, z, tall] of [[-18, -17, 11], [15, -19, 12.5], [21, -9, 10], [-21, 9, 11]] as const) {
    const tree = palm(tall, 1.5 + rng(), rng, 1.25);
    tree.position.set(x, 0, z);
    tree.rotation.y = rng() * 6;
    g.add(tree);
  }
  return g;
}

export const sawah: Scenery = {
  sky: 0xb4e0e6,
  dirt: 0x9a7448,
  build,
  live: (rng) => together(
    clouds(rng, [[-24, 20, -34], [4, 23, -40], [28, 19, -30], [-34, 18, 10], [10, 19, 38]]),
    // Tali pengusir burung dari orang-orangan sawah.
    strung([[-13.4, -10.4], [13.4, -10.4], [13.4, 2], [2.8, -10.5]].map(([x, z]) => [[2.8, 5, -5.8], [x, 3.4, z], 0.5] as const), new THREE.PlaneGeometry(0.34, 0.6, 1, 3).translate(0, -0.3, 0), [0xe4533b, 0xf5c23a, 0x3f8fb0, 0xfff6e2], 1.3),
    // Anak bebek berenang bolak-balik di saluran air.
    parade(duckling(), paint(0.8), 4, (i, t) => {
      const a = t * 0.13 - i * 0.1;
      const ahead = Math.cos(a) > 0;
      return { x: 12.95 + Math.sin(t * 0.9 + i) * 0.08, y: 0.02 + Math.sin(t * 2.4 + i * 1.6) * 0.02, z: Math.sin(a) * 8, turn: ahead ? Math.PI : 0 };
    }),
    // Capung: diam di udara lalu pindah.
    winged(5, painted([[new THREE.CapsuleGeometry(0.022, 0.34, 3, 6).rotateX(Math.PI / 2).translate(0, 0, 0.12), 0xd9432f], [new THREE.SphereGeometry(0.045, 8, 6).translate(0, 0, -0.1), 0x7a2a20]]), paint(0.4), butterflyWing().scale(1.35, 1, 0.45), () => 0xdff2f5, (i, t) => {
      const step = Math.floor(t / 2.6 + i * 0.37);
      const k = THREE.MathUtils.smoothstep((t / 2.6 + i * 0.37) % 1, 0.6, 1);
      const at = (n: number) => [Math.sin(n * 2.4 + i * 1.9) * 10.5, 1.3 + Math.sin(n * 1.3 + i) * 0.5, -8.4 + (i % 2) * 16.4 + Math.cos(n * 1.7) * 1] as const;
      const [a, b] = [at(step), at(step + 1)];
      return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k + Math.sin(t * 3 + i) * 0.05, z: a[2] + (b[2] - a[2]) * k, turn: Math.atan2(a[0] - b[0], a[2] - b[2]), flap: Math.sin(t * 40 + i) * 0.25 };
    }),
  ),
  covers: {
    /** Sobekan daun pisang. */
    leaf(r, id) {
      const g = new THREE.Group();
      const tint = [0x6fa83f, 0x86b84a, 0x5c9438, 0xb3a748][id % 4];
      g.add(
        mesh(leafGeometry(r * 1.4, r * 0.92, 0.62), std(tint, 0.6, { map: veins, ...two })),
        tube([[-r * 1.3, 0.2, 0], [0, 0.66, 0], [r * 1.35, 0.2, 0], [r * 1.65, 0.12, 0.06]], 0.045, std(0xc4cf7a, 0.6)),
      );
      return g;
    },
    /** Tumpukan jerami. */
    twigs(r, id) {
      const g = new THREE.Group();
      const mats = [std(0xe8c566, 0.9), std(0xcfa345, 0.9)];
      for (let i = 0; i < 15; i++) {
        const a = (i / 15) * Math.PI + id;
        const x = Math.cos(a) * r * (1.15 + (i % 3) * 0.12);
        const z = Math.sin(a) * r * (1.15 + (i % 3) * 0.12);
        const top = 0.48 + (i % 4) * 0.055;
        g.add(tube([[-x, 0.04, -z], [-x * 0.4, top, -z * 0.45], [x * 0.45, top - 0.04, z * 0.4], [x, 0.04, z]], 0.045 + (i % 3) * 0.012, mats[i % 2]));
      }
      return g;
    },
    /** Caping yang tergeletak, tepinya terangkat sebelah. */
    shell(r) {
      const g = new THREE.Group();
      const hat = new THREE.Group();
      const straw = std(0xe6c878, 0.8, two);
      hat.add(mesh(new THREE.ConeGeometry(r * 1.3, r * 1.05, 34, 1, true), straw, 0, r * 0.52, 0));
      const ring = std(0xb98a3c, 0.8);
      for (const k of [0.32, 0.64, 1]) hat.add(mesh(new THREE.TorusGeometry(r * 1.3 * k, 0.025, 6, 34).rotateX(Math.PI / 2), ring, 0, r * 1.05 * (1 - k) + 0.02, 0));
      hat.rotation.z = 0.13;
      hat.position.y = 0.12;
      g.add(hat);
      return g;
    },
  },
};
