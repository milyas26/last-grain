import * as THREE from 'three';
import type { Solid } from '@ayam/game/places';
import type { Rng } from '@ayam/game/rng';
import { canvasTexture, mesh, std } from '../models';
import { bushes, clouds, flowerpot, grainFlat, grainUp, moving, painted, paint, parade, sign, strung, together, tracks, weave, winged } from './decor';
import { around, coop, ground, jar, leafGeometry, many, pick, RIM, sack, scatter, sheet, tube, two, veins, type Scenery } from './kit';

/** Lantai paving abu kemerahan, beberapa petak lebih gelap. */
function paving(rng: Rng): THREE.Mesh {
  const map = canvasTexture(512, 512, (g) => {
    g.fillStyle = '#a99a88';
    g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 8; y++) {
      for (let x = -1; x < 4; x++) {
        const v = 205 + rng() * 45;
        g.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
        g.beginPath();
        g.roundRect(x * 128 + (y % 2) * 64 + 3, y * 64 + 3, 122, 58, 9);
        g.fill();
        // Tepi terang, dan sesekali retak.
        g.strokeStyle = 'rgba(255,250,238,.45)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x * 128 + (y % 2) * 64 + 12, y * 64 + 6);
        g.lineTo(x * 128 + (y % 2) * 64 + 116, y * 64 + 6);
        g.stroke();
        if ((x * 3 + y * 5 + 9) % 7 === 0) {
          g.strokeStyle = 'rgba(80,60,48,.55)';
          g.beginPath();
          g.moveTo(x * 128 + (y % 2) * 64 + 30, y * 64 + 4);
          g.lineTo(x * 128 + (y % 2) * 64 + 52, y * 64 + 26);
          g.lineTo(x * 128 + (y % 2) * 64 + 46, y * 64 + 40);
          g.lineTo(x * 128 + (y % 2) * 64 + 66, y * 64 + 60);
          g.stroke();
        }
      }
    }
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(90,70,55,${rng() * 0.16})`;
      g.fillRect(rng() * 512, rng() * 512, 1 + rng() * 5, 1 + rng() * 3);
    }
  });
  map.repeat.set(9, 9);
  const warm = new THREE.Color(0xd9b79a);
  const cool = new THREE.Color(0xc2ab9b);
  return ground(map, (x, z, c) => void c.lerpColors(warm, cool, 0.5 + 0.5 * Math.sin(x * 0.4 + Math.cos(z * 0.5) * 2)));
}

function crate(rng: Rng, r: number, fill: readonly number[]): THREE.Group {
  const g = new THREE.Group();
  const w = r * 1.55;
  const wood = std(0xc99a5e, 0.85, { map: grainFlat });
  const nail = std(0x5a4a40, 0.5);
  for (let i = 0; i < 3; i++) {
    const y = 0.28 + i * 0.46;
    for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(w, 0.36, 0.1), wood, 0, y, (s * w) / 2), mesh(new THREE.BoxGeometry(0.1, 0.36, w), wood, (s * w) / 2, y, 0));
  }
  g.add(mesh(new THREE.BoxGeometry(w, 0.08, w), std(0x6f4e2e, 1), 0, 1.05, 0));
  for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.16, 1.5, 0.16), std(0xa87a45, 0.85), (x * w) / 2.15, 0.75, (z * w) / 2.15));
  g.add(many(new THREE.SphereGeometry(0.3, 16, 12), std(0xffffff, 0.45), Array.from({ length: 20 }, (_, i) => ({
    at: [((i % 4) - 1.5) * w * 0.24, 1.32 + (i > 15 ? 0.32 : rng() * 0.1), (Math.floor((i % 16) / 4) - 1.5) * w * 0.24] as const,
    size: 0.9 + rng() * 0.25,
    tint: pick(rng, fill),
  }))));
  for (const s of [-1, 1]) for (const x of [-1, 1]) for (let i = 0; i < 3; i++) g.add(mesh(new THREE.SphereGeometry(0.035, 6, 5), nail, (x * w) / 2.3, 0.28 + i * 0.46, s * (w / 2 + 0.06), false));
  // Tangkai dan daun di beberapa buah.
  for (let i = 0; i < 5; i++) {
    const leaf = mesh(leafGeometry(0.17, 0.08, 0.05), std(0x4f8f36, 0.7, two), (i - 2) * w * 0.17, 1.68 + (i % 2) * 0.12, ((i * 7) % 3 - 1) * w * 0.2, false);
    leaf.rotation.set(0.3, i * 1.7, 0.3);
    g.add(leaf);
  }
  const label = sign('MANIS', w * 0.42, w * 0.18, '#fff6e2', '#c22a18');
  label.position.set(0, 0.74, w / 2 + 0.07);
  g.add(label);
  g.rotation.y = 0.35;
  return g;
}

function melon(r: number): THREE.Group {
  const map = canvasTexture(512, 128, (g) => {
    g.fillStyle = '#5fa24a';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#235c34';
    for (let i = 0; i < 9; i++) {
      g.lineWidth = 20;
      g.beginPath();
      for (let y = 0; y <= 128; y += 8) g.lineTo((i + 0.5) * 57 + Math.sin(y * 0.22 + i) * 7, y);
      g.stroke();
    }
  });
  const m = mesh(new THREE.SphereGeometry(r * 1.02, 34, 24).scale(1.1, 0.95, 0.98), std(0xffffff, 0.4, { map }), 0, r * 0.95, 0);
  m.rotation.set(0.2, 0.6, 0.35);
  // Tangkai, sulur, dan potongan semangka di sampingnya.
  const g = new THREE.Group().add(m, tube([[-r * 0.32, r * 1.82, 0.2], [-r * 0.4, r * 2.02, 0.24], [-r * 0.24, r * 2.16, 0.3]], 0.05, std(0x7a8f3a, 0.8)));
  const curl = Array.from({ length: 12 }, (_, i) => [-r * 0.24 + Math.cos(i * 0.9) * 0.1 + i * 0.03, r * 2.1 + i * 0.012, 0.3 + Math.sin(i * 0.9) * 0.1] as const);
  g.add(tube(curl, 0.02, std(0x7a9f3a, 0.8)));
  return g;
}

function drum(r: number): THREE.Group {
  const g = new THREE.Group();
  const blue = std(0x2f6f9f, 0.5, { metalness: 0.2 });
  g.add(mesh(new THREE.CylinderGeometry(r, r, 2.7, 28), blue, 0, 1.35, 0));
  for (const y of [0.06, 0.9, 1.8, 2.7]) g.add(mesh(new THREE.TorusGeometry(r * 1.01, 0.06, 8, 28).rotateX(Math.PI / 2), std(0x24577d, 0.5), 0, y, 0));
  // Karat, penutup, dan tutup lubang.
  for (let i = 0; i < 9; i++) g.add(mesh(new THREE.CircleGeometry(0.09 + (i % 3) * 0.05, 9), std(0x8f5330, 0.95), Math.sin(i * 0.7) * (r + 0.012), 0.3 + ((i * 0.53) % 1) * 2.1, Math.cos(i * 0.7) * (r + 0.012), false).rotateY(i * 0.7));
  g.add(mesh(new THREE.CylinderGeometry(r * 0.94, r * 0.94, 0.05, 26), blue, 0, 2.64, 0), mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 14), std(0xd8cdb8, 0.5), r * 0.5, 2.7, 0));
  return g;
}

/** Jeriken kuning. */
function jug(r: number): THREE.Group {
  const g = new THREE.Group();
  const yellow = std(0xf2b62c, 0.45);
  const label = sign('MINYAK', r * 0.95, r * 0.6, '#fff6e2', '#2f7f7a');
  label.position.set(0, r * 1.15, r * 0.62);
  g.add(
    mesh(new THREE.CapsuleGeometry(r * 0.72, r * 0.95, 6, 18).scale(1.15, 1, 0.82), yellow, 0, r * 1.1, 0),
    mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.24, 0.3, 14), std(0xc22a18, 0.5), -r * 0.42, r * 2.25, 0),
    label, mesh(new THREE.TorusGeometry(r * 0.21, 0.025, 6, 16).rotateX(Math.PI / 2), std(0x8f1f12, 0.5), -r * 0.42, r * 2.12, 0),
    tube([[-r * 0.1, r * 2.05, 0], [r * 0.15, r * 2.5, 0], [r * 0.6, r * 2.35, 0], [r * 0.68, r * 1.7, 0]], 0.1, yellow),
  );
  return g;
}

function solids(rng: Rng, list: readonly Solid[]): THREE.Group {
  const g = new THREE.Group();
  let crates = 0;
  for (const s of list) {
    const o = s.kind === 'crate' ? crate(rng, s.r, crates++ ? [0xe0452f, 0xd9382a, 0xea6a3a] : [0xf39a2b, 0xf7b13c, 0xe8862a]) : s.kind === 'sack' ? sack(s.r, 0xd8c39a, 0xfbf6e6) : s.kind === 'melon' ? melon(s.r) : s.kind === 'drum' ? drum(s.r) : s.kind === 'jug' ? jug(s.r) : jar(s.r, 0xb06a3c);
    o.position.set(s.x, 0, s.y);
    g.add(o);
  }
  return g;
}

const awnings = new Map<string, THREE.CanvasTexture>();
function awning(color: string): THREE.CanvasTexture {
  let map = awnings.get(color);
  if (!map) {
    map = canvasTexture(256, 8, (g) => {
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i % 2 ? color : '#fff6e2';
        g.fillRect(i * 32, 0, 33, 8);
      }
    });
    awnings.set(color, map);
  }
  return map;
}

const fruit = new THREE.SphereGeometry(0.3, 12, 9);
const shiny = std(0xffffff, 0.5);
type Bits = Parameters<typeof many>[2];
const wares = (list: Bits) => many(fruit, shiny, list, false);

/** Isi meja per jenis lapak. Mejanya setinggi 2,7 dan masuk ke arah -Z. */
const TRADES: { name: string; color: string; fill(g: THREE.Group, rng: Rng): void }[] = [
  {
    name: 'BUAH',
    color: '#c2412d',
    fill(g, rng) {
      // Piramida buah di atas tampah, dan sisir pisang yang digantung.
      const list: { at: readonly [number, number, number]; size: number; tint: number }[] = [];
      [[-2.1, 0xf39a2b], [0, 0x9fc24a], [2.1, 0xd9382a]].forEach(([x, tint]) => {
        g.add(mesh(new THREE.CylinderGeometry(0.92, 0.72, 0.24, 20), std(0xb98a4a, 0.9, { map: weave }), x, 2.8, -0.8, false));
        for (let y = 0; y < 3; y++) for (let a = 0; a < [7, 4, 1][y]; a++) {
          const k = [0.58, 0.32, 0][y];
          list.push({ at: [x + Math.cos(a * (y ? 1.571 : 0.898)) * k, 3.06 + y * 0.36, -0.8 + Math.sin(a * (y ? 1.571 : 0.898)) * k], size: 0.95 + rng() * 0.15, tint });
        }
      });
      g.add(wares(list));
      for (const x of [-1.05, 1.05]) {
        g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 5), std(0x3a3330, 0.9), x, 5.75, 0, false));
        for (let i = 0; i < 12; i++) {
          const a = (i % 6) * 1.047;
          const y = 5.1 - Math.floor(i / 6) * 0.42;
          g.add(tube([[x + Math.cos(a) * 0.08, y + 0.2, Math.sin(a) * 0.08], [x + Math.cos(a) * 0.34, y, Math.sin(a) * 0.34], [x + Math.cos(a) * 0.38, y - 0.34, Math.sin(a) * 0.38]], 0.075, std(0xf2cf3a, 0.6)));
        }
      }
    },
  },
  {
    name: 'SAYUR',
    color: '#2f7f7a',
    fill(g, rng) {
      // Kol, wortel, terung, dan ikatan daun.
      for (let i = 0; i < 5; i++) {
        const x = -2.5 + (i % 3) * 0.78 + (i > 2 ? 0.38 : 0);
        const y = 3.05 + (i > 2 ? 0.5 : 0);
        g.add(mesh(new THREE.IcosahedronGeometry(0.38, 1), std(0xcfe09a, 0.8), x, y, -0.7, false));
        for (let k = 0; k < 5; k++) {
          const leaf = mesh(leafGeometry(0.42, 0.34, 0.2, 6), std(0x9cc25a, 0.7, two), x + Math.cos(k * 1.26) * 0.22, y - 0.02, -0.7 + Math.sin(k * 1.26) * 0.22, false);
          leaf.rotation.set(0, -k * 1.26, 0.9, 'YXZ');
          g.add(leaf);
        }
      }
      for (let i = 0; i < 12; i++) {
        const x = -0.2 + (i % 6) * 0.24;
        const y = 2.86 + Math.floor(i / 6) * 0.2;
        g.add(mesh(new THREE.ConeGeometry(0.12, 0.95, 9).rotateX(Math.PI / 2), std(0xf0802a, 0.7), x, y, -0.4, false), mesh(new THREE.ConeGeometry(0.1, 0.4, 5).rotateX(-Math.PI / 2), std(0x5f9a42, 0.8), x, y, -1.05, false));
      }
      for (let i = 0; i < 6; i++) g.add(mesh(new THREE.CapsuleGeometry(0.15, 0.5, 4, 10).rotateX(Math.PI / 2), std(0x5a2f6a, 0.3), 1.75 + (i % 3) * 0.36, 2.88 + Math.floor(i / 3) * 0.25, -0.4, false), mesh(new THREE.ConeGeometry(0.12, 0.2, 6).rotateX(-Math.PI / 2), std(0x6a8f3a, 0.8), 1.75 + (i % 3) * 0.36, 2.88 + Math.floor(i / 3) * 0.25, -0.85, false));
      g.add(bushes(rng, [-2, -0.7, 0.6, 1.9].map((x) => ({ at: [x, 3.2, -1.9] as const, size: 0.42, tint: 0x5f9a42 })), 0.3));
    },
  },
  {
    name: 'BUMBU',
    color: '#e0962a',
    fill(g) {
      // Baskom bumbu berkerucut dan renceng bawang.
      [0xd9382a, 0xf0a02a, 0x8a5a34, 0xe8cf7a, 0x5f7a3a, 0xb5482f, 0xf5e6c8, 0x3a2b22].forEach((tint, i) => {
        const x = -2.5 + (i % 4) * 1.66;
        const z = i < 4 ? -0.55 : -1.65;
        g.add(mesh(new THREE.CylinderGeometry(0.62, 0.42, 0.34, 18), std([0x2f8fb0, 0xe4533b, 0xf5c23a, 0x5f9a42][i % 4], 0.4), x, 2.86, z, false), mesh(new THREE.ConeGeometry(0.55, 0.55, 18), std(tint, 0.95), x, 3.28, z, false));
      });
      g.add(wares([-2.4, -1.5, 1.5, 2.4].flatMap((x, k) => Array.from({ length: 9 }, (_, i) => ({ at: [x + (i % 2 ? 0.13 : -0.13), 5.95 - i * 0.17, 0.1 + (i % 3) * 0.07] as const, size: 0.5, tint: k % 2 ? 0xa8405a : 0xf7efe0 })))));
    },
  },
  {
    name: 'TELUR',
    color: '#3f6fa0',
    fill(g) {
      // Tumpukan rak telur.
      const list: { at: readonly [number, number, number]; size: readonly [number, number, number]; tint: number }[] = [];
      [[-2, 3], [0, 2], [2, 4]].forEach(([x, tall], k) => {
        for (let y = 0; y < tall; y++) g.add(mesh(new THREE.BoxGeometry(1.7, 0.16, 1.7), std(y % 2 ? 0x9aa3a0 : 0xb0aca0, 0.95), x, 2.8 + y * 0.42, -1.1, false));
        for (let y = 0; y < tall; y++) for (let i = 0; i < (y === tall - 1 ? 25 : 5); i++) list.push({ at: [x + ((i % 5) - 2) * 0.32, 2.98 + y * 0.42, -1.1 + (2 - Math.floor(i / 5)) * 0.32], size: [0.46, 0.6, 0.46], tint: k === 1 ? 0xf5ead8 : 0xd9a67a });
      });
      g.add(wares(list));
    },
  },
  {
    name: 'KERUPUK',
    color: '#7a8f34',
    fill(g, rng) {
      // Kaleng kerupuk berjendela dan bungkus yang digantung.
      for (const [x, tint] of [[-2, 0xe4533b], [0, 0x2f8fb0], [2, 0xf5aa24]]) {
        g.add(mesh(new THREE.BoxGeometry(1.4, 1.7, 1.3), std(tint, 0.5), x, 3.55, -1, false), mesh(new THREE.BoxGeometry(1.04, 1.04, 0.05), std(0xfdf3dc, 0.3), x, 3.5, -0.33, false), mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.18, 18), std(0xd8d8d0, 0.4), x, 4.48, -1, false));
        for (let i = 0; i < 9; i++) g.add(mesh(new THREE.TorusGeometry(0.13, 0.055, 6, 12), std(0xf3dca0, 0.9), x - 0.32 + (i % 3) * 0.32, 3.16 + Math.floor(i / 3) * 0.32, -0.29, false).rotateZ(rng() * 3));
      }
      for (let i = 0; i < 8; i++) g.add(mesh(new THREE.SphereGeometry(0.27, 12, 8).scale(1, 1.35, 0.55), std([0xfff3d0, 0xf6c9b0, 0xe8e6a0][i % 3], 0.25), -2.6 + i * 0.75, 5.6, 0.15, false), mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 4), std(0x3a3330, 0.9), -2.6 + i * 0.75, 6.1, 0.15, false));
    },
  },
];

/** Satu lapak: meja papan, dagangan, papan nama, dan terpal belang di atasnya. */
function stall(rng: Rng, n: number): THREE.Group {
  const g = new THREE.Group();
  const trade = TRADES[n % TRADES.length];
  const wood = std(0x9a6b40, 0.9, { map: grainFlat });
  const pole = std(0x9a6b40, 0.9, { map: grainUp });
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.BoxGeometry(6.4, 0.6, 0.16), std(pick(rng, [0xb98553, 0xa8744a, 0xc09461, 0xd0a06a]), 0.9, { map: grainFlat }), 0, 0.36 + i * 0.64, (i % 2) * 0.03));
  for (const x of [-2.9, 0, 2.9]) g.add(mesh(new THREE.BoxGeometry(0.2, 2.6, 0.1), pole, x, 1.3, 0.13));
  g.add(mesh(new THREE.BoxGeometry(6.6, 0.2, 2.4), wood, 0, 2.6, -1.1));
  for (const s of [-1, 1]) {
    g.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 7, 8), pole, s * 3.1, 3.5, 0.1), mesh(new THREE.CylinderGeometry(0.12, 0.12, 8.2, 8), pole, s * 3.1, 4.1, -2.6));
    const brace = mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6), pole, s * 2.65, 5.9, 0.1, false);
    brace.rotation.z = -s * 0.8;
    g.add(brace);
  }
  const map = awning(trade.color);
  g.add(mesh(new THREE.PlaneGeometry(6.9, 3.6, 8, 4).rotateX(-Math.PI / 2 + 0.34), std(0xffffff, 0.85, { map, ...two }), 0, 7.2, -0.9));
  // Rumbai terpal melengkung per belang.
  for (let i = 0; i < 8; i++) {
    const c = i % 2 ? Number(`0x${trade.color.slice(1)}`) : 0xfff6e2;
    const x = -3.02 + i * 0.8625;
    g.add(mesh(new THREE.PlaneGeometry(0.862, 0.4), std(c, 0.85, two), x, 6.42, 0.8, false), mesh(new THREE.CircleGeometry(0.431, 12, Math.PI, Math.PI).scale(1, 0.75, 1), std(c, 0.85, two), x, 6.22, 0.8, false));
  }
  g.add(mesh(new THREE.BoxGeometry(6.4, 6, 0.1), std(0x6d5a4a, 1, { map: grainUp }), 0, 4.4, -2.8, false));
  const board = sign(trade.name, 2.5, 0.72, '#fff6e2', trade.color);
  board.position.set(0, 1.45, 0.2);
  g.add(board);
  trade.fill(g, rng);
  // Kartu harga berdiri di antara dagangan.
  for (const [x, text] of [[-1.05, '2rb'], [1.05, '5rb']] as const) {
    const card = sign(text, 0.52, 0.36, '#f5c23a', '#2c1a14');
    card.position.set(x, 2.96, 0.03);
    card.rotation.x = -0.2;
    g.add(card);
  }
  return g;
}

/** Barang di kaki lapak. Tidak masuk ke tempat main. */
function clutter(g: THREE.Group, rng: Rng, coopX: number): void {
  const put = (o: THREE.Object3D, x: number, z: number, turn = rng() * 6) => {
    o.position.set(x, 0, z);
    o.rotation.y = turn;
    g.add(o);
  };
  const stool = (tint: number) => {
    const o = new THREE.Group();
    o.add(mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.12, 20), std(tint, 0.45), 0, 1, 0), mesh(new THREE.TorusGeometry(0.42, 0.04, 6, 20).rotateX(Math.PI / 2), std(tint, 0.45), 0, 0.42, 0));
    for (let i = 0; i < 4; i++) {
      const leg = mesh(new THREE.BoxGeometry(0.13, 1, 0.07), std(tint, 0.45), Math.sin(i * 1.571) * 0.4, 0.5, Math.cos(i * 1.571) * 0.4);
      leg.rotation.y = i * 1.571;
      o.add(leg);
    }
    return o;
  };
  const basket = (tint: number, goods: number) => {
    const o = new THREE.Group();
    o.add(mesh(new THREE.CylinderGeometry(0.62, 0.46, 0.7, 20), std(tint, 0.9, { map: weave }), 0, 0.35, 0), mesh(new THREE.TorusGeometry(0.62, 0.06, 6, 22).rotateX(Math.PI / 2), std(0x8a5a30, 0.9), 0, 0.7, 0));
    o.add(wares(Array.from({ length: 8 }, (_, i) => ({ at: [i ? Math.cos(i * 0.898) * 0.36 : 0, i ? 0.76 : 0.94, i ? Math.sin(i * 0.898) * 0.36 : 0] as const, size: 0.72, tint: goods }))));
    return o;
  };
  const spots: [number, number][] = [[-12.6, -8.4], [-12.7, 3.6], [-12.7, -2.2], [12.7, -8.2], [12.7, -1.2], [12.7, 5.2], [-8.2, 9.8], [-1.2, 9.8], [5.6, 9.8], [11.4, 9.8], [coopX > 0 ? -6 : 9, -9.8], [coopX > 0 ? -1 : 3.4, -9.8]];
  spots.forEach(([x, z], i) => put(i % 3 === 0 ? stool([0xe4533b, 0x2f8fb0, 0x5f9a42, 0xf5c23a][(i / 3) % 4]) : basket([0xc99a5e, 0xb98553][i % 2], [0xa8405a, 0xf0a02a, 0x7fae4a, 0xc9905a, 0xf7efe0][i % 5]), x, z));
  put(flowerpot(rng, 0xc8683c, 0xe8577a), 12.8, 9.2);
  put(flowerpot(rng, 0xa9583a, 0xf5c23a), -12.8, 8.6);
  // Sikat lantai, tumpukan kardus, dan timbangan di atas lapak.
  for (const [x, z] of [[-12.8, 6.3], [12.8, 2.2]]) {
    const o = new THREE.Group();
    const card = std(0xc9a070, 0.95);
    o.add(mesh(new THREE.BoxGeometry(1, 0.7, 0.9), card, 0, 0.35, 0), mesh(new THREE.BoxGeometry(0.8, 0.55, 0.75), card, 0.05, 0.98, 0.02), mesh(new THREE.BoxGeometry(0.16, 0.72, 0.92), std(0xe8d3a4, 0.7), 0, 0.35, 0), mesh(new THREE.BoxGeometry(0.12, 0.57, 0.77), std(0xe8d3a4, 0.7), 0.05, 0.98, 0.02));
    put(o, x, z, 0.1);
  }
  // Tutup selokan dan genangan air. Rata dengan lantai.
  for (const [x, z] of [[-9.4, 7.7], [9.2, -7.6]]) {
    put(mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.03, 28), std(0x6a6662, 0.7), 0, 0, 0, false), x, z, 0.4);
    for (let i = 0; i < 5; i++) g.add(mesh(new THREE.BoxGeometry(1.15 - Math.abs(i - 2) * 0.24, 0.012, 0.1), std(0x3a3836, 0.9), x, 0.022, z - 0.48 + i * 0.24, false));
  }
  for (const [x, z, r] of [[8.4, 5.6, 1], [-5.4, 7.3, 0.7], [1.6, -7.2, 0.8]]) {
    const geo = new THREE.CircleGeometry(r, 36).rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 1; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const k = 1 + 0.2 * Math.sin(a * 3 + x) + 0.1 * Math.sin(a * 5);
      p.setXYZ(i, p.getX(i) * k * 1.4, 0, p.getZ(i) * k);
    }
    g.add(mesh(geo, std(0x9fb8bd, 0.06), x, 0.014, z, false));
  }
}

/** Ruko di belakang lapak: jendela, rolling door, papan nama, dan genteng. */
function shop(w: number, h: number, wall: number, name: string, n: number): THREE.Group {
  const g = new THREE.Group();
  const trim = std(0xfff6e2, 0.85);
  const shutter = std([0x2f7f7a, 0xb5533c, 0x3f6fa0][n % 3], 0.8, { map: grainUp });
  g.add(mesh(new THREE.BoxGeometry(w, h, 8), std(wall, 0.95), 0, h / 2, 0, false), mesh(new THREE.BoxGeometry(w + 1.4, 0.7, 9.4), std(0x9a4a38, 0.9), 0, h, 0, false), mesh(new THREE.BoxGeometry(w + 0.3, 0.3, 8.4), trim, 0, 7.9, 0, false));
  // Genteng bergelombang di tepi atap.
  g.add(many(TILE, tileCoat, Array.from({ length: Math.floor((w + 1.4) / 0.62) }, (_, i) => ({ at: [-w / 2 - 0.4 + i * 0.62, h + 0.42, 4.1] as const, tint: i % 3 ? 0xb5533c : 0xa2462f })), false));
  const count = Math.max(2, Math.round(w / 5));
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + ((i + 0.5) / count) * w;
    g.add(mesh(new THREE.BoxGeometry(2.2, 2.8, 0.2), trim, x, h - 3, 4, false), mesh(new THREE.BoxGeometry(1.8, 2.4, 0.24), std(0x46606a, 0.2), x, h - 3, 4, false), mesh(new THREE.BoxGeometry(0.12, 2.4, 0.3), trim, x, h - 3, 4, false));
    for (const s of [-1, 1]) {
      const leaf = mesh(new THREE.BoxGeometry(1, 2.7, 0.12), shutter, x + s * 1.55, h - 3, 4.2, false);
      leaf.rotation.y = -s * 0.35;
      g.add(leaf);
    }
    if ((i + n) % 2) g.add(mesh(new THREE.BoxGeometry(1.3, 0.8, 0.7), std(0xe6e6e0, 0.6), x + 0.3, h - 5, 4.3, false), mesh(new THREE.TorusGeometry(0.27, 0.04, 6, 16), std(0x7a7f80, 0.6), x + 0.1, h - 5, 4.67, false));
    else g.add(mesh(new THREE.BoxGeometry(2.4, 0.4, 0.6), std(0x9a5a34, 0.9), x, h - 4.7, 4.3, false), mesh(new THREE.SphereGeometry(0.5, 10, 7).scale(2.1, 0.7, 0.7), std(0x5f9a42, 0.9), x, h - 4.4, 4.3, false));
  }
  const board = sign(name, 6, 1.4, ['#f5c23a', '#fff6e2', '#2f7f7a'][n % 3], n % 3 === 2 ? '#fff6e2' : '#8f2a1c');
  board.position.set(0, 9.1, 4.15);
  g.add(board);
  return g;
}
const TILE = new THREE.CylinderGeometry(0.31, 0.31, 1.4, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
const tileCoat = std(0xffffff, 0.9, two);

/** Kucing oranye yang tidur melingkar. Ekornya digerakkan terpisah. */
function cat(): THREE.Group {
  const g = new THREE.Group();
  const coat = std(0xe8953f, 0.9);
  const dark = std(0xb8672a, 0.9);
  const ink = std(0x3a2416, 0.8);
  g.add(mesh(new THREE.SphereGeometry(0.62, 22, 16).scale(1.3, 0.62, 0.95), coat, 0, 0.36, 0), mesh(new THREE.SphereGeometry(0.36, 20, 14).scale(1.05, 0.88, 0.95), coat, -0.62, 0.42, 0.36), mesh(new THREE.SphereGeometry(0.15, 12, 8).scale(1.2, 0.7, 0.7), std(0xfff3e0, 0.9), -0.66, 0.34, 0.66), mesh(new THREE.SphereGeometry(0.04, 8, 6), std(0xe8808a, 0.7), -0.66, 0.41, 0.76));
  for (const s of [-1, 1]) g.add(mesh(new THREE.ConeGeometry(0.13, 0.26, 4), coat, -0.62 + s * 0.2, 0.76, 0.34), tube([[-0.66 + s * 0.1, 0.46, 0.68], [-0.66 + s * 0.16, 0.43, 0.69], [-0.66 + s * 0.22, 0.46, 0.65]], 0.016, ink));
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.TorusGeometry(0.57 - Math.abs(i - 1.5) * 0.06, 0.05, 6, 18, 2).rotateZ(0.57).rotateY(Math.PI / 2).scale(1, 0.64, 1), dark, -0.24 + i * 0.26, 0.37, 0));
  return g;
}

/** Lampu bohlam yang digantung di atas lapak. */
function lights(): THREE.Group {
  const g = new THREE.Group();
  const cord = std(0x3a3330, 0.9);
  const bulbs: { at: readonly [number, number, number] }[] = [];
  for (const z of [-7, 0, 7]) {
    const points = Array.from({ length: 13 }, (_, i) => {
      const u = i / 12;
      return [-RIM.w + u * RIM.w * 2, 8.2 - Math.sin(u * Math.PI * 3) ** 2 * 1.1, z + Math.sin(u * 4) * 0.6] as const;
    });
    g.add(tube(points, 0.035, cord));
    points.forEach(([x, y, at]) => bulbs.push({ at: [x, y - 0.22, at] }));
  }
  g.add(many(new THREE.SphereGeometry(0.17, 12, 10), std(0xffe9a8, 0.4, { emissive: 0xffc861, emissiveIntensity: 0.9 }), bulbs, false));
  return g;
}

function build(rng: Rng, list: readonly Solid[], coopX: number): THREE.Group {
  const g = new THREE.Group();
  g.add(
    paving(rng), solids(rng, list), lights(),
    scatter(rng, leafGeometry(1, 0.6, 0.2, 6), 90, 0.03, [0.12, 0.28], [0x7fae4a, 0xa4c25a, 0xd8cf7a, 0x5f9440], { map: veins, ...two }),
    scatter(rng, new THREE.SphereGeometry(1, 8, 6).scale(1, 0.8, 1), 70, 0.03, [0.05, 0.09], [0xd9382a, 0x7a9a3a, 0x8c4a7a, 0xf5e6c8]),
    scatter(rng, new THREE.BoxGeometry(1, 0.03, 0.7), 34, 0.03, [0.16, 0.4], [0xf4ecdc, 0xe0cfae, 0xc9a878]),
    coop(coopX, { wall: 0xd99a3a, trim: 0xfff6e2, roof: 0x8a3f33, ramp: 0xa87c50 }),
  );
  // Lapak mengelilingi lorong, kecuali di depan pintu ayam.
  let n = 0;
  for (const [from, to, at] of [[-RIM.w, RIM.w, 'back'], [-RIM.w, RIM.w, 'front'], [-RIM.h, RIM.h, 'left'], [-RIM.h, RIM.h, 'right']] as const) {
    const count = Math.round((to - from) / 6.9);
    for (let i = 0; i < count; i++) {
      const u = from + ((i + 0.5) / count) * (to - from);
      if (at === 'back' && Math.abs(u - coopX) < 5) continue;
      const s = stall(rng, n);
      n++;
      if (at === 'back') s.position.set(u, 0, -RIM.h);
      else if (at === 'front') s.position.set(u, 0, RIM.h);
      else s.position.set(at === 'left' ? -RIM.w : RIM.w, 0, u);
      s.rotation.y = { back: 0, front: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 }[at];
      g.add(s);
    }
  }
  // Papan penutup di celah lapak dan di kiri kanan pintu ayam.
  g.add(many(new THREE.BoxGeometry(1.2, 3, 0.2), std(0xffffff, 0.9), around(1.2, coopX).map(({ at: [x, , z], turn }) => ({
    at: [x + Math.sign(x) * (turn ? 0.25 : 0), 1.4, z + (turn ? 0 : Math.sign(z) * 0.25)] as const,
    turn,
    tint: pick(rng, [0xb98553, 0xa8744a, 0xc09461, 0x8f6640]),
  }))));
  clutter(g, rng, coopX);
  g.add(tracks(rng, 7, 0x8a6a54));
  const shops: [number, number, number, number, number, string, number][] = [[-20, -26, 18, 15, 0xe8c9a0, 'TOKO KELONTONG', 0], [0, -28, 20, 18, 0xd9a78a, 'WARUNG KOPI', 0], [20, -26, 18, 14, 0xc9d3b8, 'BAKSO', 0], [-28, 0, 14, 14, 0xd9b48a, 'JAMU', Math.PI / 2], [28, 2, 14, 15, 0xe0c4a4, 'BERAS', -Math.PI / 2], [0, 27, 40, 13, 0xd6c0a2, 'PASAR PAGI', Math.PI]];
  shops.forEach(([x, z, w, h, c, name, turn], n) => {
    const s = shop(w, h, c, name, n);
    s.position.set(x, 0, z);
    s.rotation.y = turn;
    g.add(s);
  });
  // Kabel listrik di antara ruko.
  const cable = std(0x3a3836, 0.9);
  for (const [a, b] of [[[-22, 13, -20], [18, 12.6, -21]], [[-21, 12, -14], [-20, 11.6, 20]], [[21, 12.4, -18], [20, 12, 20]]] as [number, number, number][][]) for (const d of [0, 0.5]) g.add(tube([a, [(a[0] + b[0]) / 2, a[1] - 1.4 - d, (a[2] + b[2]) / 2], b], 0.035, cable));
  return g;
}

export const pasar: Scenery = {
  sky: 0xbfe0e2,
  dirt: 0xb59a80,
  build,
  live: (rng) => {
    const tail = tube([[0.7, 0.2, 0], [1, 0.16, 0.25], [0.95, 0.16, 0.62], [0.55, 0.2, 0.75]], 0.085, std(0xb8672a, 0.9));
    const sleeper = new THREE.Group().add(cat(), tail);
    sleeper.position.set(-RIM.w + 0.65, 0, 0.6);
    sleeper.rotation.y = 1.2;
    return together(
      clouds(rng, [[-22, 24, -44], [16, 26, -46], [40, 22, -8], [-40, 22, 10]]),
      strung([[[-13.6, 9.2, -3.6], [13.6, 9.2, -3.6], 1.2], [[-13.6, 9.2, 3.6], [13.6, 9.2, 3.6], 1.2]], new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.26, 0), new THREE.Vector2(0.26, 0), new THREE.Vector2(0, -0.6)])), [0xe4533b, 0xfff6e2, 0x2f8f94, 0xf5c23a], 1),
      // Kucing tidur: badannya naik turun, ujung ekornya bergerak.
      moving(sleeper, (t, o) => {
        o.scale.y = 1 + Math.sin(t * 1.5) * 0.025;
        tail.rotation.y = Math.max(0, Math.sin(t * 0.8)) * Math.sin(t * 5) * 0.1;
      }),
      // Burung gereja melompat-lompat di kaki lapak.
      parade(painted([[new THREE.SphereGeometry(0.16, 14, 10).scale(0.9, 0.85, 1.25).translate(0, 0.2, 0), 0x9a6a44], [new THREE.SphereGeometry(0.115, 14, 10).translate(0, 0.35, -0.15), 0x7a4e30], [new THREE.SphereGeometry(0.12, 10, 8).scale(0.9, 0.8, 1).translate(0, 0.17, -0.08), 0xeadbc4], [new THREE.ConeGeometry(0.035, 0.1, 6).rotateX(-Math.PI / 2).translate(0, 0.34, -0.29), 0x4a3a30], [new THREE.BoxGeometry(0.1, 0.03, 0.24).rotateX(0.3).translate(0, 0.24, 0.26), 0x6a4630], [new THREE.SphereGeometry(0.018, 6, 5).translate(0.075, 0.38, -0.22), 0x17120f], [new THREE.SphereGeometry(0.018, 6, 5).translate(-0.075, 0.38, -0.22), 0x17120f]]), paint(0.8), 5, (i, t) => {
        const beat = t * 0.8 + i * 2.3;
        const step = Math.floor(beat);
        const k = Math.min(1, (beat % 1) * 4);
        const at = (n: number) => [-10 + i * 5 + Math.sin(n * 2.4 + i) * 1.4, 9.5 + Math.sin(n * 1.7 + i * 2) * 0.22] as const;
        const [a, b] = [at(step), at(step + 1)];
        return { x: a[0] + (b[0] - a[0]) * k, y: Math.sin(k * Math.PI) * 0.35, z: a[1] + (b[1] - a[1]) * k, turn: Math.atan2(a[0] - b[0], a[1] - b[1]) };
      }),
      winged(3, painted([[new THREE.SphereGeometry(0.17, 12, 8).scale(0.8, 0.75, 1.6), 0x8f9aa3], [new THREE.SphereGeometry(0.1, 10, 8).translate(0, 0.07, -0.27), 0x6a7a86]]), paint(0.7), new THREE.PlaneGeometry(0.6, 0.3, 2, 1).rotateX(-Math.PI / 2).translate(0.32, 0, 0), () => 0xb4bec5, (i, t) => {
        const a = t * 0.35 + i * 0.35;
        return { x: Math.cos(a) * 17, y: 15 + i * 0.7 + Math.sin(t + i), z: -8 + Math.sin(a) * 12, turn: -a - Math.PI, flap: Math.sin(t * 9 + i * 2) * 0.6 };
      }),
    );
  },
  covers: {
    /** Daun pisang pembungkus dan daun kol. */
    leaf(r, id) {
      const g = new THREE.Group();
      const cabbage = id % 2 === 1;
      const m = mesh(leafGeometry(r * (cabbage ? 1.14 : 1.36), r * (cabbage ? 1.12 : 0.95), 0.62), std(cabbage ? 0xbcd77c : [0x6fa83f, 0x5c9438][(id >> 1) % 2], 0.6, { map: veins, ...two }));
      g.add(m, tube([[-r * 0.9, 0.36, 0], [0, 0.66, 0], [r * 1.15, 0.22, 0], [r * 1.4, 0.1, 0.05]], cabbage ? 0.075 : 0.045, std(cabbage ? 0xf2f3d4 : 0xc4cf7a, 0.6)));
      return g;
    },
    /** Seikat kangkung. */
    twigs(r) {
      const g = new THREE.Group();
      const stem = std(0x9cc25a, 0.6);
      const green = std(0x4f8f36, 0.65, two);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10 - 0.45) * 1.5;
        const z = Math.sin(a) * r * 1.3;
        const top = 0.5 + (i % 3) * 0.07;
        g.add(tube([[-r * 1.2, 0.08, z * 0.35], [-r * 0.5, top, z * 0.4], [r * 0.4, top, z * 0.8], [r * 1.15, 0.12, z * 1.15]], 0.055, stem));
        for (const u of [0.1, 0.55, 0.95]) {
          const leaf = mesh(leafGeometry(0.42, 0.19, 0.1, 6), green, r * u, top - u * 0.24 + 0.04, z * (0.6 + u * 0.5));
          leaf.rotation.set(0.2, -a * 1.4 + (i % 2 ? 0.6 : -0.6), -0.2);
          g.add(leaf);
        }
      }
      g.add(tube([[-r * 0.72, 0.05, -r * 0.5], [-r * 0.66, 0.62, -r * 0.15], [-r * 0.66, 0.62, r * 0.15], [-r * 0.72, 0.05, r * 0.5]], 0.05, std(0xd9b45c, 0.8)));
      return g;
    },
    /** Koran bekas bungkus, terlipat seperti tenda. */
    shell(r, id) {
      const g = new THREE.Group();
      const print = canvasTexture(256, 256, (c) => {
        c.fillStyle = '#f3ead6';
        c.fillRect(0, 0, 256, 256);
        c.fillStyle = '#5b554d';
        c.fillRect(18, 16, 220, 22);
        for (let k = 0; k < 3; k++) for (let y = 0; y < 15; y++) if (k !== id % 3 || y > 6) c.fillRect(18 + k * 76, 52 + y * 13, y % 5 === 4 ? 40 : 66, 4);
        c.fillStyle = '#b9ad98';
        c.fillRect(18 + (id % 3) * 76, 52, 66, 80);
      });
      g.add(mesh(sheet(r * 1.2, r * 1.25, r * 0.86, () => 1, true), std(0xffffff, 0.9, { map: print, ...two })));
      return g;
    },
  },
};
