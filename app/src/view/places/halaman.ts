import * as THREE from 'three';
import { YARD } from '@ayam/game/config';
import type { Solid } from '@ayam/game/places';
import type { Rng } from '@ayam/game/rng';
import { grassy } from '../ground';
import { halo, LAMP, PANE } from '../glow';
import { canvasTexture, mesh, std } from '../models';
import { bark as barkSkin, grainFlat, grainUp, soil as soilSkin, stone, veins } from '../surfaces';
import { bushes, butterflies, clouds, flowerpot, flowers, mushrooms, painted, paint, parade, together, tracks } from './decor';
import { around, boulder, coop, fenceLights, GAP, ground, leafGeometry, LOW, many, pick, scatter, tube, RIM, tufts, two, modelled, type Scenery } from './kit';

const LEAF_TINTS = [0xc8752c, 0xd99a35, 0xa9552a, 0x9a9a3c, 0xb8432a];
const bark = std(0x8a6244, 1, { ...barkSkin });

function soil(): THREE.Mesh {
  const dirt = new THREE.Color(0xc99a66);
  const grass = new THREE.Color(0x86a84a);
  return ground(soilSkin, (x, z, c) => void c.lerpColors(dirt, grass, grassy('halaman', x, z)));
}

function meadow(rng: Rng): THREE.InstancedMesh {
  return tufts(rng, 5200, [0.22, 0.48, 0.32], () => {
    const x = (rng() * 2 - 1) * (YARD.w + 1.5);
    const z = (rng() * 2 - 1) * (YARD.h + 1.5);
    const out = Math.abs(x) > YARD.w - 0.2 || Math.abs(z) > YARD.h - 0.2;
    if (rng() > grassy('halaman', x, z) ** 1.6 + (out ? 0.4 : 0)) return null;
    return { x, z, tall: (out ? 1.1 : 0.32) * LOW, wide: 0.75 };
  });
}

/** Daun kecil, kerikil, dan patahan ranting. */
function litter(rng: Rng): THREE.Group {
  return new THREE.Group().add(
    scatter(rng, leafGeometry(1, 0.55, 0.22, 6), 50, 0.03, [0.16, 0.36], [...LEAF_TINTS, 0x8aa040], { ...veins, ...two }),
    scatter(rng, new THREE.DodecahedronGeometry(1, 0), 30, 0.02, [0.04, 0.13], [0xa7a196, 0x8b867d, 0xc4b9a4]),
    scatter(rng, new THREE.CylinderGeometry(0.045, 0.06, 1, 5).rotateZ(Math.PI / 2), 18, 0.04, [0.4, 1.3], [0x7a5236, 0x94694a, 0x5f4029]),
  );
}

function solids(rng: Rng, list: readonly Solid[]): THREE.Group {
  const g = new THREE.Group();
  for (const { size, ...s } of modelled(list)) {
    const o = new THREE.Group();
    o.position.set(s.x, 0, s.y);
    if (s.kind === 'tree') {
      const trunk = mesh(new THREE.CylinderGeometry(0.95, 1.3, 18, 18, 6), bark, 0, 9, 0);
      const p = trunk.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getZ(i), p.getX(i));
        const k = 1 + 0.07 * Math.sin(a * 6 + p.getY(i));
        p.setX(i, p.getX(i) * k);
        p.setZ(i, p.getZ(i) * k);
      }
      trunk.geometry.computeVertexNormals();
      o.add(trunk);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05;
        o.add(tube([[Math.cos(a) * 0.7, 0.9, Math.sin(a) * 0.7], [Math.cos(a) * 1.3, 0.3, Math.sin(a) * 1.3], [Math.cos(a + 0.2) * 1.9, -0.1, Math.sin(a + 0.2) * 1.9]], 0.24, bark));
      }
      // Lubang di batang, dahan, dan rumah burung.
      const hole = mesh(new THREE.SphereGeometry(0.34, 16, 12).scale(0.8, 1.15, 0.3), std(0x2f1c12, 1), 0.42, 3.4, 1.08, false);
      const ring = mesh(new THREE.TorusGeometry(0.34, 0.09, 8, 20).scale(0.85, 1.2, 1), bark, 0.42, 3.4, 1.12);
      o.add(hole, ring, tube([[0.5, 11, 0.3], [2.4, 12.6, 1], [3.4, 15, 1.4]], 0.32, bark), tube([[-0.5, 11.6, 0], [-2, 13.4, -0.4], [-2.8, 16, -0.9]], 0.3, bark));
      const home = new THREE.Group();
      const paintwork = std(0xf5aa24, 0.7, { ...grainUp });
      home.add(mesh(new THREE.BoxGeometry(0.85, 0.95, 0.7), paintwork, 0, 0, 0), mesh(new THREE.CircleGeometry(0.17, 18), std(0x2f1c12, 1), 0, 0.06, 0.36, false), mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 6).rotateX(Math.PI / 2), bark, 0, -0.25, 0.45));
      for (const k of [-1, 1]) {
        const lid = mesh(new THREE.BoxGeometry(0.75, 0.08, 0.95), std(0x2f8f94, 0.7), k * 0.27, 0.62, 0);
        lid.rotation.z = -k * 0.7;
        home.add(lid);
      }
      home.position.set(0.95, 5, 0.95);
      home.rotation.y = 0.75;
      o.add(home, bushes(rng, [[0, 18, 0, 4.2], [3, 16.6, 1.5, 2.8], [-2.8, 17, -1, 3], [1, 16.4, -3, 2.6]].map(([x, y, z, r]) => ({ at: [x, y, z] as const, size: r, tint: 0x5c8a34 })), 0.95));
      for (const [x, y, z] of [[3.6, 13.9, 2.6], [2.2, 13.7, 3], [-2.4, 13.9, 1.2], [0.6, 13.8, 2.9]]) o.add(mesh(new THREE.SphereGeometry(0.32, 14, 12).scale(0.85, 1.15, 0.8), std(0xe9a63a, 0.5), x, y, z));
    } else if (s.kind === 'pot') {
      const clay = std(0xd8754a, 0.9, { ...stone });
      o.add(mesh(new THREE.CylinderGeometry(1.1, 0.8, 1.7, 28), clay, 0, 0.85, 0), mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.36, 28), clay, 0, 1.75, 0));
      // Pinggiran bergerigi dan retakan kecil.
      for (let i = 0; i < 14; i++) o.add(mesh(new THREE.SphereGeometry(0.075, 8, 6), std(0xe39a6c, 0.8), Math.cos(i * 0.449) * 0.99, 1.15, Math.sin(i * 0.449) * 0.99, false));
      for (let i = 0; i < 6; i++) o.add(mesh(new THREE.IcosahedronGeometry(0.2, 1), std(pick(rng, [0xe8577a, 0xf08aa0]), 0.7), Math.cos(i * 1.05) * 0.6, 2.8 + (i % 3) * 0.3, Math.sin(i * 1.05) * 0.6));
      o.add(mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.05, 24), std(0x4d3425, 1), 0, 1.93, 0));
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7;
        const leaf = mesh(leafGeometry(1.15, 0.24, 0.25), std(i % 2 ? 0x4f8f3f : 0x6aa84c, 0.6, { side: THREE.DoubleSide }), Math.cos(a) * 0.75, 2.6, Math.sin(a) * 0.75);
        leaf.rotation.set(0, -a, 0.85, 'YXZ');
        o.add(leaf);
      }
    } else if (s.kind === 'stone') {
      o.add(boulder(s, 0x9c978c));
    } else if (s.kind === 'can') {
      const tin = std(0x3f8f8a, 0.35, { metalness: 0.2 });
      o.add(mesh(new THREE.CylinderGeometry(0.8, 0.88, 1.9, 28), tin, 0, 0.95, 0));
      o.add(tube([[-0.7, 0.4, 0], [-1.5, 1.1, 0], [-2, 2.1, 0]], 0.13, tin), tube([[0.6, 1.7, 0], [1.4, 2.2, 0], [1.5, 1.1, 0], [0.8, 0.5, 0]], 0.09, tin));
      for (const y of [0.16, 1.78]) o.add(mesh(new THREE.TorusGeometry(y < 1 ? 0.87 : 0.81, 0.05, 6, 28).rotateX(Math.PI / 2), tin, 0, y, 0));
      for (let i = 0; i < 8; i++) o.add(mesh(new THREE.SphereGeometry(0.11, 10, 8).scale(1, 1, 0.3), std(0xfff6e2, 0.6), Math.sin(i * 0.785) * 0.84, 1, Math.cos(i * 0.785) * 0.84, false));
      const rose = mesh(new THREE.CylinderGeometry(0.34, 0.14, 0.3, 16), tin, -2.08, 2.22, 0);
      rose.rotation.z = 0.5;
      o.add(rose);
    } else {
      const red = std(0xcf4a35, 0.45);
      o.add(mesh(new THREE.CylinderGeometry(1, 0.78, 1.5, 28, 1, true), std(0xcf4a35, 0.45, { side: THREE.DoubleSide }), 0, 0.75, 0));
      const lip = mesh(new THREE.TorusGeometry(1, 0.07, 8, 32), red, 0, 1.5, 0);
      lip.rotation.x = Math.PI / 2;
      const water = mesh(new THREE.CircleGeometry(0.95, 28), std(0x9fd0d8, 0.08), 0, 1.25, 0, false);
      water.rotation.x = -Math.PI / 2;
      o.add(lip, water, tube([[-1, 1.45, 0], [-0.75, 0.75, 0.95], [0, 0.45, 1.14], [0.75, 0.75, 0.95], [1, 1.45, 0]], 0.045, std(0xd8d8d0, 0.4)));
      for (const y of [0.45, 1.05]) o.add(mesh(new THREE.TorusGeometry(0.78 + y * 0.15, 0.03, 6, 30).rotateX(Math.PI / 2), std(0xa93526, 0.5), 0, y, 0, false));
      const float = mesh(leafGeometry(0.3, 0.17, 0.05), std(0xd99a35, 0.8, two), 0.3, 1.27, 0.2, false);
      o.add(float);
    }
    o.traverse((m) => (m.receiveShadow = true));
    o.scale.setScalar(size);
    g.add(o);
  }
  return g;
}

function fence(rng: Rng, coopX: number): THREE.InstancedMesh {
  const c = new THREE.Color();
  return many(new THREE.BoxGeometry(0.95, 4.6, 0.16), std(0xffffff, 0.85, { ...grainUp }), around(1.08, coopX).map(({ at: [x, , z], turn }) => ({
    at: [x, 2.1 + rng() * 0.35, z] as const,
    turn,
    tint: c.setHSL(0.09, 0.32 + rng() * 0.1, 0.5 + rng() * 0.12).getHex(),
  })));
}

/** Jemuran di belakang pagar, supaya terasa di halaman rumah. */
function laundry(): THREE.Group {
  const g = new THREE.Group();
  g.position.set(-5, 0, -15);
  const pole = std(0xd8c7a5, 0.8);
  g.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 11, 8), pole, -8, 5.5, 0), mesh(new THREE.CylinderGeometry(0.14, 0.14, 11, 8), pole, 9, 5.5, 0));
  g.add(tube([[-8, 10.6, 0], [0.5, 9.9, 0], [9, 10.6, 0]], 0.04, pole));
  const plaid = canvasTexture(256, 256, (c) => {
    c.fillStyle = '#2f6f86';
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = 'rgba(245,234,210,.55)';
    for (let i = 0; i < 256; i += 64) {
      c.fillRect(i, 0, 14, 256);
      c.fillRect(0, i, 256, 14);
    }
  });
  const cloth = (x: number, w: number, h: number, mat: THREE.Material) => {
    const geo = new THREE.PlaneGeometry(w, h, 14, 4);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.2) * 0.22);
    geo.computeVertexNormals();
    g.add(mesh(geo, mat, x, 10 - h / 2, 0));
  };
  cloth(-4.5, 4.4, 5, std(0xffffff, 0.9, { map: plaid, side: THREE.DoubleSide }));
  cloth(0.6, 3, 3.6, std(0xf3e6cc, 0.9, { side: THREE.DoubleSide }));
  cloth(5, 3.6, 4.4, std(0xe2a33a, 0.9, { side: THREE.DoubleSide }));
  return g;
}

/** Isi halaman: perkakas di tepi pagar, bunga, jamur, dan rumah di belakang. */
function extras(g: THREE.Group, rng: Rng, coopX: number): void {
  const wood = std(0xb98a58, 0.85, { ...grainFlat });
  const put = (o: THREE.Object3D, x: number, z: number, turn = 0) => {
    o.position.x += x;
    o.position.z += z;
    o.rotation.y += turn;
    g.add(o);
  };
  // Palang pagar.
  for (const y of [1, 3.5]) {
    g.add(mesh(new THREE.BoxGeometry(RIM.w * 2, 0.24, 0.12), wood, 0, y, RIM.h - 0.14), mesh(new THREE.BoxGeometry(0.12, 0.24, RIM.h * 2), wood, -RIM.w + 0.14, y, 0), mesh(new THREE.BoxGeometry(0.12, 0.24, RIM.h * 2), wood, RIM.w - 0.14, y, 0));
    const left = coopX - GAP - 0.2 + RIM.w;
    const right = RIM.w - coopX - GAP - 0.2;
    g.add(mesh(new THREE.BoxGeometry(left, 0.24, 0.12), wood, -RIM.w + left / 2, y, -RIM.h + 0.14), mesh(new THREE.BoxGeometry(right, 0.24, 0.12), wood, RIM.w - right / 2, y, -RIM.h + 0.14));
  }
  // Batu pijakan dari kandang.
  for (let i = 0; i < 7; i++) put(mesh(new THREE.CylinderGeometry(0.4 + rng() * 0.12, 0.46, 0.05, 9), std(pick(rng, [0xb5ada0, 0xa39c90, 0xc4bcae]), 0.95), 0, 0.01, 0), 5.9 - i * 0.55 + rng() * 0.3, -6.7 + i * 1.25, rng() * 3);
  // Rak pot, tumpukan bata, sapu lidi, garu, dan selang.
  [[-11.4, 0xe8577a], [-10.4, 0xfff6e2], [-9.5, 0xf5aa24], [0.8, 0xc65ad0], [1.8, 0xe8577a], [11.6, 0xf5aa24]].forEach(([x, bloom], i) => put(flowerpot(rng, i % 2 ? 0xc8683c : 0xa9583a, bloom), x, -RIM.h + 0.65));
  for (let i = 0; i < 9; i++) put(mesh(new THREE.BoxGeometry(0.62, 0.24, 0.32), std(pick(rng, [0xb8553a, 0xc9654a, 0xa34a34]), 0.95), 0, 0.12 + Math.floor(i / 3) * 0.25, 0), 12.9, 5.4 + (i % 3) * 0.68 + (Math.floor(i / 3) % 2) * 0.2, Math.PI / 2 + (rng() - 0.5) * 0.12);
  const broom = new THREE.Group();
  broom.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.4, 8), wood, 0, 2.9, 0), mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.3, 12), std(0xc22a18, 0.8), 0, 1.5, 0));
  for (let i = 0; i < 20; i++) broom.add(tube([[Math.cos(i) * 0.12, 1.5, Math.sin(i) * 0.1], [Math.cos(i) * 0.24, 0.7, Math.sin(i) * 0.16], [Math.cos(i) * (0.3 + (i % 3) * 0.1), 0, Math.sin(i) * 0.24]], 0.022, std(0xcaa15a, 0.9)));
  broom.rotation.x = -0.1;
  put(broom, -4.4, -RIM.h + 0.75);
  const hose = std(0x3f9a5c, 0.4);
  for (let i = 0; i < 4; i++) g.add(mesh(new THREE.TorusGeometry(0.62 + (i % 2) * 0.07, 0.07, 8, 30), hose, -RIM.w + 0.34 + i * 0.05, 2.3 - i * 0.03, -2.5).rotateY(Math.PI / 2));
  g.add(tube([[-RIM.w + 0.4, 1.7, -2.3], [-13, 0.1, -1.4], [-12.7, 0.08, 0.4], [-13, 0.08, 2.2]], 0.07, hose));
  // Bunga menempel di pagar, bunga rumput di tengah, jamur di tempat teduh.
  g.add(
    flowers(rng, 95, [0xffffff, 0xf08aa0, 0xf5c23a, 0xc78ae0], () => {
      const side = rng();
      const u = rng() * 2 - 1;
      const tall = 0.5 + rng() * 0.75;
      return side < 0.35 ? { x: u * 12.8, z: -9.7 - rng() * 0.6, tall } : side < 0.6 ? { x: -12.7 - rng() * 0.6, z: u * 9.6, tall } : side < 0.8 ? { x: 12.7 + rng() * 0.6, z: u * 4.6, tall } : { x: u * 12.8, z: 9.9 + rng() * 0.5, tall };
    }),
    flowers(rng, 60, [0xffffff, 0xf7e27a], () => {
      for (;;) {
        const x = (rng() * 2 - 1) * 11.5;
        const z = (rng() * 2 - 1) * 8.6;
        if (grassy('halaman', x, z) > 0.55) return { x, z, tall: 0.1 + rng() * 0.12 };
      }
    }),
    mushrooms(rng, [[-7, -3.9, 1.3], [-7.4, -6.2, 1], [-10.2, -4.4, 1.1], [-4.4, 4.2, 0.9], [2.7, -2, 0.8]]),
    tracks(rng, 9, 0x7d5633),
  );
  // Mangga jatuh di bawah pohon.
  for (const [x, z] of [[-6.6, -5.2], [-9.4, -2.9], [-10.8, -5.8]]) put(mesh(new THREE.SphereGeometry(0.2, 14, 12).scale(1.2, 0.85, 0.9), std(0xe9a63a, 0.5), 0, 0.15, 0), x, z, rng() * 6);
  // Rumah: atap, kusen, tirai, kotak bunga, pintu, lampu, dan talang.
  const trim = std(0xfff6e2, 0.8);
  g.add(mesh(new THREE.BoxGeometry(48, 0.6, 5), std(0xa8452f, 0.9), 0, 16.2, -22.5, false), mesh(new THREE.BoxGeometry(46.2, 2.4, 0.3), std(0xc98a5a, 0.95), 0, 1.2, -23.4, false), mesh(new THREE.CylinderGeometry(0.22, 0.22, 16, 10), trim, 20, 8, -23.2, false));
  for (const x of [-12, 2, 14]) {
    g.add(mesh(new THREE.BoxGeometry(0.22, 4.8, 0.2), trim, x, 9, -23, false), mesh(new THREE.BoxGeometry(4.2, 0.22, 0.2), trim, x, 9.4, -23, false), mesh(new THREE.BoxGeometry(5.4, 0.9, 0.9), std(0x9a5a34, 0.9, { ...grainFlat }), x, 5.9, -22.9, false));
    for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(1.9, 5.4, 0.2), std(0x2f7f7a, 0.8, { ...grainUp }), x + s * 3.5, 9, -23.3, false), mesh(new THREE.PlaneGeometry(1.1, 4.6), std(0xf6d9c0, 0.9), x + s * 1.5, 9, -23.05, false));
    g.add(bushes(rng, [-1.8, -0.6, 0.6, 1.8].map((k) => ({ at: [x + k, 6.5, -22.8] as const, size: 0.62, tint: 0x5f9a42 })), 0.3));
    for (let i = 0; i < 12; i++) g.add(mesh(new THREE.IcosahedronGeometry(0.17, 1), std(pick(rng, [0xe8577a, 0xfff6e2, 0xf5c23a]), 0.7), x - 2.3 + i * 0.42, 6.9 + rng() * 0.4, -22.3 + rng() * 0.3, false));
  }
  g.add(mesh(new THREE.BoxGeometry(4, 9, 0.4), std(0x7a4a2c, 0.8, { ...grainUp }), -21, 4.5, -23.3, false), mesh(new THREE.SphereGeometry(0.5, 14, 10), std(0xffe9a8, 0.5, { emissive: LAMP, emissiveIntensity: 1.6 }), -17.8, 8.6, -23, false), halo(-17.8, 8.6, -22.6, 3.4));
}

function build(rng: Rng, list: readonly Solid[], coopX: number): THREE.Group {
  const g = new THREE.Group();
  g.add(soil(), meadow(rng), litter(rng), solids(rng, list), fence(rng, coopX), coop(coopX, { wall: 0xb8492f, trim: 0xf3e6cc, roof: 0x6d4a3a, ramp: 0xa87c50 }), laundry());
  extras(g, rng, coopX);
  g.add(fenceLights(coopX, 2.3));
  const wall = mesh(new THREE.BoxGeometry(46, 16, 1), std(0xf0dcb4, 0.9), 0, 8, -24, false);
  g.add(wall);
  for (const x of [-12, 2, 14]) {
    g.add(mesh(new THREE.BoxGeometry(5, 5.6, 0.4), std(0x3f8f8a, 0.7), x, 9, -23.4, false), mesh(new THREE.BoxGeometry(4.2, 4.8, 0.5), std(0x4a5f66, 0.2, { emissive: PANE, emissiveIntensity: 0.9 }), x, 9, -23.35, false), halo(x, 9, -22.8, 5));
  }
  const hedge: { at: readonly [number, number, number]; size: number; tint: number }[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.3;
    const z = Math.sin(a) * 21;
    if (z < -10) continue;
    hedge.push({ at: [Math.cos(a) * 24, 1.5 + rng() * 2, z], size: 3 + rng() * 2.2, tint: pick(rng, [0x5f8f3a, 0x739f45, 0x4f7f36]) });
  }
  g.add(bushes(rng, hedge));
  return g;
}

export const halaman: Scenery = {
  sky: 0xa9dcea,
  dirt: 0xa87a4c,
  build,
  live: (rng) => together(
    clouds(rng, [[-20, 19, -36], [12, 21, -40], [30, 17, -20], [-32, 18, 4], [6, 18, 38]]),
    butterflies([[-11, 1.4, -8.6], [1.4, 1.3, -9], [11.6, 1.2, -5], [-11.8, 1.3, 5], [8, 1.5, 8.6]], [0xf5aa24, 0xffffff, 0x5fa8d8, 0xe8577a]),
    // Semut beriringan dari pohon ke tepi pagar.
    parade(painted([[new THREE.SphereGeometry(0.045, 8, 6).translate(0, 0.05, -0.08), 0x4a2a1c], [new THREE.SphereGeometry(0.03, 8, 6).translate(0, 0.045, 0), 0x3a2016], [new THREE.SphereGeometry(0.055, 8, 6).scale(1, 0.85, 1.25).translate(0, 0.055, 0.09), 0x4a2a1c]]), paint(0.5), 16, (i, t) => {
      const u = (i / 16 + t * 0.012) % 1;
      const z = -3.2 + u * 11.5;
      return { x: -10.6 + Math.sin(z * 1.1) * 0.5, y: 0, z, turn: Math.PI + Math.cos(z * 1.1) * 0.5 };
    }),
  ),
  covers: {
    leaf(r, id) {
      const g = new THREE.Group();
      const m = mesh(leafGeometry(r * 1.32, r * 0.98, 0.62), std(LEAF_TINTS[id % LEAF_TINTS.length], 0.75, { ...veins, side: THREE.DoubleSide }));
      m.receiveShadow = true;
      const stem = tube([[r * 1.25, 0.15, 0], [r * 1.5, 0.12, 0.05], [r * 1.75, 0.3, 0.15]], 0.035, std(0x7a4a22, 0.8));
      g.add(m, stem);
      return g;
    },
    twigs(r) {
      const g = new THREE.Group();
      const mat = std(0x8a6244, 1, { ...barkSkin });
      const green = std(0x7f9a3e, 0.7, { side: THREE.DoubleSide });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI + (i % 2) * 0.25;
        const x = Math.cos(a) * r * 1.35;
        const z = Math.sin(a) * r * 1.35;
        const top = 0.5 + (i % 3) * 0.07;
        g.add(tube([[-x, 0.05, -z], [-x * 0.3, top, -z * 0.35], [x * 0.35, top - 0.05, z * 0.3], [x, 0.05, z]], 0.05 + (i % 3) * 0.015, mat));
        const leaf = mesh(leafGeometry(0.3, 0.17, 0.08, 6), green, x * 0.4, top, z * 0.4);
        leaf.rotation.set(0.3, a * 2, 0.2);
        g.add(leaf);
      }
      return g;
    },
    shell(r) {
      const g = new THREE.Group();
      const shell = mesh(new THREE.SphereGeometry(r * 1.08, 28, 14, 0, Math.PI * 1.72, 0, Math.PI / 2), std(0x7d5233, 1, { ...barkSkin, side: THREE.DoubleSide }));
      shell.scale.y = 0.85;
      const rim = mesh(new THREE.TorusGeometry(r * 1.06, 0.05, 6, 36, Math.PI * 1.72), std(0xf1e4c8, 0.6), 0, 0.03, 0);
      rim.rotation.set(-Math.PI / 2, 0, Math.PI);
      g.add(shell, rim);
      return g;
    },
  },
};
