import * as THREE from 'three';
import type { Solid } from '@ayam/game/places';
import type { Rng } from '@ayam/game/rng';
import { halo, LAMP, PANE } from '../glow';
import { canvasTexture, mesh, std } from '../models';
import { grainFlat, grainUp, planksUp, sand as sandSkin, veins, weave } from '../surfaces';
import { bushes, clouds, moving, painted, paint, parade, sign, strung, together, tracks, winged } from './decor';
import { LOW, around, beyond, boulder, coop, fenceLights, ground, leafGeometry, many, palm, pick, rails, RIM, scatter, tube, tufts, two, modelled, type Scenery } from './kit';

/** Lautnya di sebelah kiri, tempat matahari tenggelam. */
const SHORE = -RIM.w - 2.6;

const shoreAt = (z: number) => SHORE + Math.sin(z * 0.35) * 0.7 + Math.sin(z * 0.13 + 1) * 0.8;

function sand(): THREE.Mesh {
  const dry = new THREE.Color(0xf0d7a0);
  const shade = new THREE.Color(0xe2c080);
  const wet = new THREE.Color(0xb48f5c);
  return ground(sandSkin, (x, z, c) => {
    c.lerpColors(dry, shade, 0.5 + 0.5 * Math.sin(x * 1.3 + z * 0.7 + Math.sin(z * 1.1)));
    const near = THREE.MathUtils.smoothstep(shoreAt(z) + 2.4 - x, 0, 2);
    c.lerp(wet, near);
    // Di luar pagar pasirnya bergelombang, lalu turun ke laut.
    const out = Math.max(0, Math.abs(z) - RIM.h - 0.5, x - RIM.w - 0.5);
    return Math.min(1.6, out * 0.22) * (1 + 0.3 * Math.sin(x * 0.6)) - Math.max(0, shoreAt(z) + 0.4 - x) * 0.25;
  });
}

function sea(): THREE.Group {
  const g = new THREE.Group();
  const water = beyond(0x3fa9b8, -0.1, 0.18);
  const shallow = new THREE.PlaneGeometry(9, 80, 24, 60).rotateX(-Math.PI / 2);
  const p = shallow.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) - 4.4 + shoreAt(p.getZ(i)));
  g.add(mesh(shallow, std(0x74cfcb, 0.2), 0, -0.05, 0, false), water);
  return g;
}

/** Garis buih mengikuti lekuk pantai. */
function foam(wide: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(wide, 80, 1, 160).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    p.setX(i, p.getX(i) * (1 + 0.5 * Math.sin(z * 1.7) * Math.sin(z * 0.6)) + shoreAt(z) + Math.sin(z * 2.3) * 0.12);
  }
  return mesh(geo, std(0xffffff, 0.6), 0, 0, 0, false);
}

const stripes = (a: string, b: string, n: number) => canvasTexture(256, 8, (g) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? a : b;
    g.fillRect((i / n) * 256, 0, 256 / n + 1, 8);
  }
});

function umbrella(): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Group();
  top.add(
    mesh(new THREE.SphereGeometry(3.6, 32, 10, 0, Math.PI * 2, 0, 0.95), std(0xffffff, 0.8, { map: stripes('#e4533b', '#fff6e2', 12), ...two }), 0, 6.9, 0),
    mesh(new THREE.SphereGeometry(0.2, 12, 8), std(0xf5aa24, 0.5), 0, 10.6, 0),
    mesh(new THREE.CylinderGeometry(0.17, 0.17, 10.6, 10), std(0xf4ecdc, 0.5), 0, 5.3, 0),
  );
  // Rumbai di pinggir dan rusuk di bawah kain.
  const edge = [3.6 * Math.sin(0.95), 6.9 + 3.6 * Math.cos(0.95)];
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    const flap = mesh(new THREE.CircleGeometry(0.39, 10, Math.PI, Math.PI), std(i % 4 < 2 ? 0xe4533b : 0xfff6e2, 0.8, two), Math.cos(a) * edge[0], edge[1], Math.sin(a) * edge[0]);
    flap.rotation.y = Math.PI / 2 - a;
    top.add(flap);
    if (i % 3 === 0) top.add(tube([[0, 10.3, 0], [Math.cos(a) * 1.7, 9.95, Math.sin(a) * 1.7], [Math.cos(a) * edge[0], edge[1], Math.sin(a) * edge[0]]], 0.03, std(0xd8cdb8, 0.6)));
  }
  top.rotation.z = 0.16;
  // Handuk, sandal, dan gundukan pasir di kaki payung. Handuknya rata dengan pasir.
  const towel = mesh(new THREE.PlaneGeometry(1.9, 3.4).rotateX(-Math.PI / 2), std(0xffffff, 0.95, { map: stripes('#2f8fb0', '#fff6e2', 8) }), 1.7, 0.02, 1.5, false);
  towel.rotation.y = 0.4;
  for (const x of [0, 0.32]) {
    const sole = mesh(new THREE.CapsuleGeometry(0.12, 0.26, 4, 12).rotateX(Math.PI / 2).scale(1, 0.25, 1), std(0xf5aa24, 0.7), -0.9 + x, 0.04, 1.1 + x * 0.4);
    sole.rotation.y = 0.3;
    g.add(sole);
  }
  g.add(towel, mesh(new THREE.SphereGeometry(0.7, 18, 8, 0, 6.3, 0, 1.5).scale(1, 0.4, 1), std(0xe6c98c, 1), 0, -0.02, 0));
  g.add(top);
  return g;
}

/** Perahu kecil terbalik, jadi ayam tidak bisa naik. */
function boat(r: number): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 30, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const p = geo.attributes.position;
  const c = new THREE.Color();
  const colors: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    c.set(y > 0.62 ? 0xe4533b : y > 0.4 ? 0xfff6e2 : 0x2f8f94).toArray(colors, i * 3);
    p.setXYZ(i, p.getX(i) * r * 1.7, y * r * 1.05, p.getZ(i) * r * 0.86);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  g.add(mesh(geo, std(0xffffff, 0.6, { vertexColors: true })), mesh(new THREE.BoxGeometry(r * 3, 0.16, 0.16), std(0x8a5a34, 0.8), 0, r * 1.04, 0));
  // Sambungan papan, papan nama, lubang dayung, dan tambang.
  const hull = (y: number, k = 1.012): [number, number, number][] => Array.from({ length: 33 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2;
    const w = Math.sqrt(1 - y * y) * k;
    return [Math.cos(a) * w * r * 1.7, y * r * 1.05, Math.sin(a) * w * r * 0.86];
  });
  for (const y of [0.18, 0.4, 0.62, 0.8]) g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hull(y).slice(0, 32).map((p) => new THREE.Vector3(...p)), true), 64, 0.022, 4), std(0x6d4a34, 0.9), 0, 0, 0, false));
  const name = sign('KUTUK', r * 1.05, r * 0.3, '#fff6e2', '#16303a');
  name.position.set(0, r * 0.54, r * 0.77);
  name.rotation.x = -0.6;
  const rope = Array.from({ length: 22 }, (_, i) => [r * 1.5 + Math.cos(i * 0.9) * (0.2 + i * 0.012), 0.05 + i * 0.006, r * 0.75 + Math.sin(i * 0.9) * (0.2 + i * 0.012)] as const);
  g.add(name, mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rope.map((p) => new THREE.Vector3(...p))), 110, 0.045, 5), std(0xd8bb84, 0.95)));
  for (let i = 0; i < 14; i++) g.add(mesh(new THREE.ConeGeometry(0.06, 0.07, 6), std(0xe8e0cf, 0.9), Math.cos(i * 2.4) * r * 1.68, 0.12 + (i % 3) * 0.06, Math.sin(i * 2.4) * r * 0.85, false));
  g.rotation.y = 0.5;
  return g;
}

function ball(r: number): THREE.Mesh {
  const map = canvasTexture(256, 8, (g) => ['#e4533b', '#fff6e2', '#2f8fb0', '#fff6e2', '#f5aa24', '#fff6e2'].forEach((c, i) => {
    g.fillStyle = c;
    g.fillRect((i / 6) * 256, 0, 44, 8);
  }));
  const m = mesh(new THREE.SphereGeometry(r * 1.02, 32, 22), std(0xffffff, 0.35, { map }), 0, r, 0);
  m.rotation.set(0.5, 0.4, 0.5);
  return m;
}

function castle(r: number): THREE.Group {
  const g = new THREE.Group();
  const wet = std(0xd9b06c, 1, { ...sandSkin });
  const tower = (x: number, z: number, w: number, h: number) => {
    g.add(mesh(new THREE.CylinderGeometry(w * 0.86, w, h, 18), wet, x, h / 2, z));
    for (let i = 0; i < 6; i++) g.add(mesh(new THREE.BoxGeometry(w * 0.4, 0.16, w * 0.28), wet, x + Math.cos(i * 1.047) * w * 0.7, h + 0.07, z + Math.sin(i * 1.047) * w * 0.7));
  };
  g.add(mesh(new THREE.CylinderGeometry(r * 0.98, r * 1.08, 0.42, 26), wet, 0, 0.21, 0));
  tower(0, 0, r * 0.42, 1.75);
  for (let i = 0; i < 4; i++) tower(Math.cos(i * 1.571 + 0.78) * r * 0.68, Math.sin(i * 1.571 + 0.78) * r * 0.68, r * 0.26, 1.05);
  g.add(tube([[0, 1.7, 0], [0, 2.3, 0], [0, 2.8, 0]], 0.03, std(0x8a5a34, 0.8)));
  const flag = mesh(new THREE.ConeGeometry(0.24, 0.55, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.1), std(0xe4533b, 0.7), 0.28, 2.6, 0);
  g.add(flag);
  // Parit, gerbang, jendela, hiasan kerang, dan pasir tetesan.
  const dark = std(0x8a6434, 1);
  const deck = std(0xb48a4c, 1);
  g.add(mesh(new THREE.RingGeometry(r * 1.1, r * 1.3, 32).rotateX(-Math.PI / 2), deck, 0, 0.015, 0, false));
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + 0.6;
    const gate = mesh(new THREE.CircleGeometry(0.17, 14), dark, Math.sin(a) * r * 0.405, 0.95, Math.cos(a) * r * 0.405, false);
    gate.scale.y = 1.5;
    gate.rotation.y = a;
    g.add(gate);
  }
  for (let i = 0; i < 18; i++) {
    const a = i * 0.349;
    g.add(mesh(new THREE.SphereGeometry(0.075, 8, 6).scale(1, 0.8, 0.6), std([0xffffff, 0xf6b8a4, 0xf0d9a8][i % 3], 0.6), Math.cos(a) * r * 1.02, 0.3, Math.sin(a) * r * 1.02, false));
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.78;
    g.add(mesh(new THREE.ConeGeometry(r * 0.2, 0.5, 14), wet, Math.cos(a) * r * 0.68, 1.36, Math.sin(a) * r * 0.68));
  }
  return g;
}

function solids(rng: Rng, list: readonly Solid[]): THREE.Group {
  const g = new THREE.Group();
  for (const { size, ...s } of modelled(list)) {
    const o = s.kind === 'palm' ? palm(15, s.x < 0 ? -2 : 2, rng, s.r / 0.72) : s.kind === 'boat' ? boat(s.r) : s.kind === 'umbrella' ? umbrella() : s.kind === 'ball' ? new THREE.Group().add(ball(s.r)) : s.kind === 'castle' ? castle(s.r) : new THREE.Group().add(boulder(s, 0x8d8f92));
    o.position.set(s.x, 0, s.y);
    o.scale.setScalar(size);
    g.add(o);
  }
  return g;
}

/** Bintang laut kecil. */
function starfish(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.4 : 1;
    const a = (i / 10) * Math.PI * 2;
    if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.moveTo(r, 0);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelSize: 0.12, bevelThickness: 0.1, bevelSegments: 2 }).rotateX(-Math.PI / 2);
}

/** Mainan, papan selancar, pondok, dermaga, dan mercusuar. */
function extras(g: THREE.Group, rng: Rng): void {
  const wood = std(0xb08a5c, 0.9, { ...grainFlat });
  const post = std(0x9a7650, 0.9, { ...grainUp });
  const put = (o: THREE.Object3D, x: number, y: number, z: number, turn = 0) => {
    o.position.set(x, y, z);
    o.rotation.y += turn;
    g.add(o);
  };
  // Papan selancar bersandar di pagar.
  [[-7.6, 0xf5aa24, 0xe4533b], [-6.3, 0x2f8f94, 0xfff6e2], [-5, 0xe8577a, 0xf5c23a]].forEach(([x, a, b], i) => {
    const board = new THREE.Group();
    board.add(mesh(new THREE.SphereGeometry(1, 24, 16).scale(0.5, 2, 0.07), std(a, 0.4), 0, 2, 0), mesh(new THREE.SphereGeometry(1, 24, 16).scale(0.13, 1.93, 0.078), std(b, 0.4), 0, 2, 0));
    board.rotation.set(-0.14, 0, (i - 1) * 0.08);
    board.position.set(x, 0, -RIM.h + 0.72);
    g.add(board);
  });
  // Pelampung di tiang pagar.
  for (const [x, z, turn] of [[-10.6, -RIM.h + 0.3, 0], [RIM.w - 0.3, -4, Math.PI / 2], [RIM.w - 0.3, 5.5, Math.PI / 2]]) {
    const ring = new THREE.Group();
    for (let i = 0; i < 8; i++) ring.add(mesh(new THREE.TorusGeometry(0.5, 0.15, 10, 8, Math.PI / 4).rotateZ((i * Math.PI) / 4), std(i % 2 ? 0xe4533b : 0xfff6e2, 0.6)));
    put(ring, x, 1.35, z, turn);
  }
  // Ember dan sekop kecil.
  for (const [x, z, tint, spade] of [[-1.4, -9.85, 0xe8577a, 0xf5c23a], [12.75, 1.6, 0x2f8fb0, 0xe4533b], [6.4, 9.9, 0xf5aa24, 0x2f8f94]]) {
    const pail = new THREE.Group();
    pail.add(mesh(new THREE.CylinderGeometry(0.4, 0.29, 0.62, 20, 1, true), std(tint, 0.5, two), 0, 0.31, 0), mesh(new THREE.CylinderGeometry(0.37, 0.37, 0.1, 18), std(0xe6c98c, 1), 0, 0.52, 0), mesh(new THREE.TorusGeometry(0.4, 0.035, 6, 24).rotateX(Math.PI / 2), std(0xfff6e2, 0.5), 0, 0.62, 0), tube([[-0.4, 0.6, 0], [-0.25, 0.95, 0], [0.25, 0.95, 0], [0.4, 0.6, 0]], 0.028, std(0xfff6e2, 0.5)));
    const scoop = new THREE.Group();
    scoop.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 8), std(spade, 0.5), 0, 0.55, 0), mesh(new THREE.SphereGeometry(0.17, 12, 8).scale(1, 1.3, 0.25), std(spade, 0.5), 0, 0.15, 0), mesh(new THREE.BoxGeometry(0.22, 0.06, 0.06), std(spade, 0.5), 0, 0.86, 0));
    scoop.position.set(0.7, 0, 0.1);
    scoop.rotation.z = -0.25;
    pail.add(scoop);
    put(pail, x, 0, z, rng() * 6);
  }
  // Kelapa jatuh dan kelapa muda bersedotan.
  for (const [x, z] of [[-12.6, 7.6], [-12.9, 6.9], [12.7, 7.4], [2.2, 9.9]]) put(mesh(new THREE.SphereGeometry(0.33, 16, 12).scale(1, 0.92, 1.15), std(0x8a6038, 0.95, { ...weave })), x, 0.28, z, rng() * 6);
  const drink = new THREE.Group();
  drink.add(mesh(new THREE.SphereGeometry(0.42, 18, 12, 0, 6.3, 0.55, 2.6), std(0x7fae4a, 0.6, two), 0, 0.38, 0), mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 16), std(0xfdf8ec, 0.7), 0, 0.72, 0), tube([[0, 0.6, 0], [0.12, 1, 0], [0.3, 1.12, 0]], 0.03, std(0xe4533b, 0.5)));
  put(drink, 12.6, 0, 3.1);
  // Rumput pantai di kaki pagar dan jejak kaki ayam.
  g.add(tufts(rng, 1500, [0.17, 0.34, 0.42], () => {
    const u = rng() * 2 - 1;
    const side = rng();
    const off = rng() * rng() * 1.2;
    return side < 0.4 ? { x: u * 13, z: -10.1 - off, tall: 0.9 * LOW, wide: 1.1 } : side < 0.7 ? { x: 13.1 + off, z: u * 10, tall: 0.9 * LOW, wide: 1.1 } : { x: u * 13, z: 10.2 + off, tall: 0.6 * LOW, wide: 1.1 };
  }), tracks(rng, 7, 0xb08a52, 0.3));
  // Dermaga ke laut dengan perahu tertambat.
  for (let i = 0; i < 15; i++) put(mesh(new THREE.BoxGeometry(0.9, 0.16, 3), wood, 0, 0, 0, false), -15 - i, 0.75, -12.5, (rng() - 0.5) * 0.04);
  for (let i = 0; i < 5; i++) for (const z of [-11, -14]) put(mesh(new THREE.CylinderGeometry(0.2, 0.22, 2.6, 9), post, 0, 0, 0, false), -15.6 - i * 3.3, 0.5, z);
  // Pondok pantai berwarna di sisi darat.
  [[-3, -21, 0xe8a0a8, 0], [4.4, -22.5, 0x8fc7c4, -0.1], [22, -7, 0xf2c766, -1.45], [23, 1.5, 0xe4886a, -1.6], [22, 10, 0x9fc3dc, -1.75]].forEach(([x, z, tint, turn], n) => {
    const hut = new THREE.Group();
    const wall = std(tint, 0.9, { ...planksUp });
    const trim = std(0xfff6e2, 0.8);
    hut.add(mesh(new THREE.BoxGeometry(4.6, 5, 4), wall, 0, 3.4, 0, false), mesh(new THREE.BoxGeometry(5.6, 0.3, 6.4), wood, 0, 0.9, 1, false), mesh(new THREE.BoxGeometry(1.5, 3, 0.14), std(0x2f7f8a, 0.8, { ...grainUp }), -0.9, 2.5, 2.05, false), mesh(new THREE.BoxGeometry(1.4, 1.4, 0.14), trim, 1.1, 3.4, 2.05, false), mesh(new THREE.BoxGeometry(1.1, 1.1, 0.16), std(0x4a6f7a, 0.2, { emissive: PANE, emissiveIntensity: 0.9 }), 1.1, 3.4, 2.08, false), halo(1.1, 3.4, 2.3, 2.2));
    for (const s of [-1, 1]) {
      const roof = mesh(new THREE.BoxGeometry(3.5, 0.22, 5.6), std(n % 2 ? 0xb5533c : 0xfff6e2, 0.9, { ...grainFlat }), s * 1.35, 6.9, 0.5, false);
      roof.rotation.z = -s * 0.68;
      hut.add(roof, mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.3, 8), trim, s * 2.6, 2, 4, false), mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.6, 8), post, s * 2.4, 0.3, 3.4, false));
    }
    hut.add(mesh(new THREE.CylinderGeometry(2.28, 2.28, 4, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI).scale(1, 0.62, 1), wall, 0, 6.3, 0, false), mesh(new THREE.BoxGeometry(5.2, 0.12, 0.12), trim, 0, 3.1, 4, false));
    hut.position.set(x, 1.2, z);
    hut.rotation.y = turn;
    g.add(hut);
  });
  // Mercusuar di pulau.
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.CylinderGeometry(1.75 - i * 0.17, 1.92 - i * 0.17, 2.2, 18), std(i % 2 ? 0xe4533b : 0xfff6e2, 0.7), -47, 4.6 + i * 2.2, -21, false));
  g.add(mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.3, 14), std(0xffe9a8, 0.4, { emissive: LAMP, emissiveIntensity: 1.8 }), -47, 15.2, -21, false), halo(-47, 15.2, -21, 7), mesh(new THREE.ConeGeometry(1.35, 1.3, 16), std(0x2f4f5a, 0.7), -47, 16.5, -21, false), mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.2, 16), std(0x2f4f5a, 0.7), -47, 14.5, -21, false));
}

function crab(): THREE.BufferGeometry {
  const red = 0xe2553a;
  const parts: [THREE.BufferGeometry, number][] = [[new THREE.SphereGeometry(0.2, 16, 10).scale(1.25, 0.6, 0.9).translate(0, 0.16, 0), red]];
  for (const s of [-1, 1]) {
    parts.push([new THREE.SphereGeometry(0.09, 10, 8).scale(1.1, 0.8, 1.3).translate(s * 0.3, 0.2, 0.2), 0xf07a52], [new THREE.CylinderGeometry(0.012, 0.012, 0.1, 5).translate(s * 0.07, 0.3, 0.12), red], [new THREE.SphereGeometry(0.035, 8, 6).translate(s * 0.07, 0.36, 0.12), 0x17120f]);
    for (let i = 0; i < 3; i++) parts.push([new THREE.CylinderGeometry(0.02, 0.012, 0.24, 5).rotateZ(s * 0.9).translate(s * 0.3, 0.09, -0.1 + i * 0.1), 0xc9442c]);
  }
  return painted(parts);
}

function sailboat(): THREE.Group {
  const g = new THREE.Group();
  const sail = (w: number, h: number) => new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(w, 0), new THREE.Vector2(0, h)]));
  g.add(mesh(new THREE.SphereGeometry(1, 20, 10, 0, 6.3, 1.57, 1.57).scale(3.2, 1.2, 1), std(0xe4533b, 0.6, two), 0, 0.8, 0, false), mesh(new THREE.BoxGeometry(5.6, 0.14, 1.3), std(0xb08a5c, 0.9), 0, 0.78, 0, false), mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.4, 8), std(0x8a5a34, 0.8), 0, 3.9, 0, false));
  g.add(mesh(sail(2.6, 5), std(0xfff6e2, 0.9, two), 0.14, 1.5, 0, false), mesh(sail(-1.9, 4.3), std(0xf5c23a, 0.9, two), -0.14, 1.5, 0, false));
  return g;
}

function build(rng: Rng, list: readonly Solid[], coopX: number): THREE.Group {
  const g = new THREE.Group();
  g.add(
    sand(), sea(), solids(rng, list),
    scatter(rng, new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 0.8), 32, 0.01, [0.05, 0.13], [0xffffff, 0xf6c9b8, 0xe8a68c, 0xfbe6c8]),
    scatter(rng, starfish(), 8, 0.02, [0.16, 0.26], [0xe8743f, 0xd9543f, 0xf0a04a]),
    scatter(rng, new THREE.CylinderGeometry(0.05, 0.07, 1, 6).rotateZ(Math.PI / 2), 10, 0.04, [0.4, 1.2], [0xc9b8a0, 0xa8957c]),
    many(new THREE.CylinderGeometry(0.2, 0.22, 2, 12), std(0xffffff, 0.8), around(2.7, coopX).map(({ at: [x, , z] }, i) => ({ at: [x, 0.9, z] as const, tint: i % 2 ? 0xfaf3e3 : 0x2f8f94 }))),
    rails(1.45, 0.075, coopX, std(0xd8bb84, 0.95)), rails(0.8, 0.075, coopX, std(0xd8bb84, 0.95)),
    coop(coopX, { wall: 0x4aa7ad, trim: 0xfff6e2, roof: 0xe4694a, ramp: 0xc9a878 }),
  );
  extras(g, rng);
  g.add(fenceLights(coopX, 1.6));
  for (const [x, z, tall] of [[-10, -17, 11], [0, -19, 13], [17, -16, 12], [20, 3, 11], [18, 13, 12], [3, 17, 11]] as const) {
    const tree = palm(tall, 1.6 + rng(), rng, 1.3);
    tree.position.set(x, 0.6, z);
    tree.rotation.y = rng() * 6;
    g.add(tree);
  }
  // Semak pantai menutup sisi darat, pulau kecil di sisi laut.
  g.add(bushes(rng, Array.from({ length: 26 }, (_, i) => {
    const t = i / 25;
    const back = i % 2 === 0;
    return { at: (back ? [-9 + t * 36, 1.2, -24 - rng() * 4] : [26 + rng() * 4, 1.2, -20 + t * 42]) as [number, number, number], size: 2.6 + rng() * 2.4, tint: pick(rng, [0x5f9a4a, 0x4c8843, 0x79ad52]) };
  }), 0.8));
  for (const [x, z, r] of [[-48, -20, 9], [-52, 16, 6]] as const) g.add(mesh(new THREE.SphereGeometry(r, 20, 10).scale(1.5, 0.55, 1), std(0x5b9472, 1), x, -0.6, z, false));
  return g;
}

export const pantai: Scenery = {
  sky: 0x9adcf0,
  dirt: 0xdcb878,
  build,
  live: (rng) => together(
    clouds(rng, [[-44, 17, -34], [-8, 21, -40], [26, 20, -36], [-52, 19, 26], [20, 19, 36]]),
    // Dua garis ombak naik turun bergantian.
    moving(foam(0.7), (t, o) => o.position.set(-0.35 + Math.sin(t * 0.8) * 0.4, 0.02, 0)),
    moving(foam(0.5), (t, o) => o.position.set(-3 + ((t * 0.32) % 1) * 2.4, -0.02, 1.4)),
    moving(sailboat(), (t, o) => {
      o.position.set(-39 + Math.sin(t * 0.05) * 3, Math.sin(t * 0.9) * 0.12, 7);
      o.rotation.set(Math.sin(t * 0.7) * 0.05, 1.1, Math.sin(t * 0.9) * 0.04);
    }),
    strung([[[-13.6, 2.9, -10.6], [-3.4, 2.9, -10.6], 0.7], [[13.6, 2.9, -10.6], [13.6, 2.9, 0], 0.7], [[13.6, 2.9, 0], [13.6, 2.9, 10.6], 0.7]], new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.2, 0), new THREE.Vector2(0.2, 0), new THREE.Vector2(0, -0.45)])), [0xe4533b, 0xf5c23a, 0x2f8f94, 0xfff6e2], 0.75),
    // Kepiting jalan miring di kaki pagar.
    parade(crab(), paint(0.5), 5, (i, t) => {
      const s = Math.sin(t * (0.22 + i * 0.03) + i * 1.9);
      return i < 3 ? { x: -9 + i * 7 + s * 2, y: Math.abs(Math.sin(t * 9 + i)) * 0.02, z: 9.75, turn: Math.PI } : { x: -12.7, y: Math.abs(Math.sin(t * 9 + i)) * 0.02, z: -4 + (i - 3) * 8 + s * 2, turn: Math.PI / 2 };
    }),
    // Camar berputar di atas laut.
    winged(6, painted([[new THREE.SphereGeometry(0.2, 12, 8).scale(0.8, 0.75, 1.9), 0xffffff], [new THREE.SphereGeometry(0.13, 10, 8).translate(0, 0.08, -0.4), 0xffffff], [new THREE.ConeGeometry(0.045, 0.2, 6).rotateX(-Math.PI / 2).translate(0, 0.06, -0.58), 0xf0a02a]]), paint(0.7), new THREE.PlaneGeometry(1.3, 0.34, 4, 1).rotateX(-Math.PI / 2).translate(0.65, 0, 0), () => 0xe6edf0, (i, t) => {
      const a = t * (0.2 + (i % 3) * 0.03) + i * 1.05;
      const r = 8 + (i % 3) * 3;
      return { x: -20 + Math.cos(a) * r, y: 9 + (i % 4) * 1.3 + Math.sin(t * 0.6 + i), z: -4 + Math.sin(a) * r * 1.3, turn: -a - Math.PI, flap: Math.sin(t * 4 + i * 1.3) * 0.4 };
    }),
  ),
  covers: {
    /** Daun ketapang. */
    leaf(r, id) {
      const g = new THREE.Group();
      const tint = [0xc9502f, 0xe08a35, 0x7aa347, 0xb8432a, 0xd9a13a][id % 5];
      g.add(mesh(leafGeometry(r * 1.24, r * 1.04, 0.62), std(tint, 0.65, { ...veins, ...two })), tube([[r * 1.15, 0.16, 0], [r * 1.45, 0.1, 0.04], [r * 1.65, 0.2, 0.1]], 0.04, std(0x9a5a30, 0.8)));
      return g;
    },
    /** Tumpukan rumput laut dan kayu apung. */
    twigs(r, id) {
      const g = new THREE.Group();
      const weed = [std(0x4f7d3a, 0.45, two), std(0x6b8f2f, 0.45, two), std(0x7a5a2a, 0.5, two)];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI + id;
        const x = Math.cos(a) * r * 1.25;
        const z = Math.sin(a) * r * 1.25;
        const top = 0.5 + (i % 3) * 0.06;
        const w = Math.sin(i * 2.1) * 0.2;
        g.add(tube([[-x, 0.04, -z], [-x * 0.6 + w, 0.36, -z * 0.6], [w, top, -w], [x * 0.6 - w, 0.36, z * 0.6], [x, 0.04, z]], 0.06 + (i % 3) * 0.02, weed[i % 3]));
      }
      g.add(tube([[-r * 1.35, 0.1, 0.3], [0, 0.62, 0.1], [r * 1.35, 0.12, -0.3]], 0.1, std(0xd6c8b2, 0.95, { ...grainUp })));
      return g;
    },
    /** Cangkang kerang terbuka sebelah. */
    shell(r, id) {
      const g = new THREE.Group();
      const geo = new THREE.SphereGeometry(r * 1.16, 48, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        // Alurnya memancar dari pangkal di belakang.
        const a = Math.atan2(p.getZ(i), p.getX(i) + r * 1.2);
        const k = 1 + 0.05 * Math.cos(a * 22);
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.8 * k, p.getZ(i) * k);
      }
      geo.computeVertexNormals();
      const top = mesh(geo, std([0xf4a58a, 0xf6d3b0, 0xe88f9c][id % 3], 0.4, two), 0, 0.02, 0);
      top.rotation.z = 0.14;
      g.add(top);
      return g;
    },
  },
};
