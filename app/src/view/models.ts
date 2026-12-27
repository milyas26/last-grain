import * as THREE from 'three';
import type { Food } from '@ayam/game/friends';
import { edge } from './glow';
import { crust, shell, wake, type Surface } from './surfaces';

export const INK = 0x173b36;

export const std = (color: number, roughness = 0.6, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra });

const inkMat = std(INK, 0.5);
const outlineMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  return m;
}

/** Bulir nasi: lonjong, meruncing ke atas, sedikit bengkok. Tinggi 2, sumbu Y. */
export function riceGeometry(w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, w, h);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const s = 1 - 0.07 * y;
    p.setXYZ(i, p.getX(i) * s + 0.16 * y * y, y, p.getZ(i) * s);
  }
  g.computeVertexNormals();
  return g;
}

/** Bentuk bola satuan titik demi titik. `shape` boleh mengubah titik dan mengembalikan warnanya. Sumbu panjang Y, wajah di +Z. */
function mold(w: number, h: number, shape: (v: THREE.Vector3, c: THREE.Color) => void): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, w, h);
  const p = g.attributes.position;
  const tint = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    shape(v.fromBufferAttribute(p, i), c);
    p.setXYZ(i, v.x, v.y, v.z);
    c.toArray(tint, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(tint, 3));
  g.computeVertexNormals();
  return g;
}

/** 1 di tengah wajah, 0 di sisi lain. Permukaan di situ harus rata supaya mata dan mulut tetap menempel. */
const faceOf = (v: THREE.Vector3) => THREE.MathUtils.smoothstep(v.z, 0.35, 0.8) * (1 - THREE.MathUtils.smoothstep(Math.abs(v.y), 0.45, 0.75));

const riceBody = () => {
  const g = riceGeometry(24, 18);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  return g;
};

/** Remah roti: kotak membulat dengan permukaan bergelombang. */
const breadBody = () => mold(28, 20, (v, c) => {
  const box = Math.pow(Math.abs(v.x) ** 3.4 + Math.abs(v.y) ** 3.4 + Math.abs(v.z) ** 3.4, -1 / 3.4);
  const bump = 1 - 0.06 * (1 + Math.sin(v.x * 9 + v.y * 7) * Math.sin(v.z * 8 - v.y * 5));
  v.multiplyScalar(Math.min(box, 1.16) * bump);
  v.y *= 0.88;
  c.set(0xe0a45c);
});

/** Jagung pipil: tumpul di satu ujung, meruncing di ujung lain. */
const cornBody = () => mold(24, 18, (v, c) => {
  const s = v.y > 0 ? 1.12 - 0.1 * v.y : 1.12 + 0.42 * v.y;
  v.set(v.x * s, v.y > 0.75 ? 0.75 + (v.y - 0.75) * 0.5 : v.y, v.z * s);
  c.set(0xffc527);
});

/** Kacang tanah: dua gelembung berpinggang, kulitnya berlekuk seperti jala. */
const peanutBody = () => mold(40, 32, (v, c) => {
  const face = faceOf(v);
  const waist = 1.12 - 0.42 * Math.exp(-((v.y / 0.3) ** 2));
  const around = Math.atan2(v.x, v.z);
  const net = Math.abs(Math.sin(around * 4) * Math.sin(v.y * 11));
  const dent = 1 - 0.07 * (1 - net) * (1 - face);
  // Pinggangnya mengecil ke samping saja di sisi wajah.
  v.set(v.x * waist * dent * 1.06, v.y, v.z * THREE.MathUtils.lerp(waist, 1.02, Math.max(face, 0.35)) * dent);
  c.set(0xd9a05b).lerp(SHADE.set(0xa9692f), (1 - net) * (1 - face) * 0.75);
});

/** Kuaci: runcing di satu ujung, belang hitam putih. */
const seedBody = () => mold(48, 24, (v, c) => {
  const around = Math.atan2(v.x, v.z);
  const s = v.y > 0 ? 1.08 * (1 - 0.62 * v.y ** 1.6) / Math.sqrt(1 - Math.min(0.96, v.y * v.y) * 0.35) : 1.08;
  v.set(v.x * s * 1.08, v.y * 1.06, v.z * (v.y > 0 ? s : 1.04) * 0.98);
  const stripe = Math.abs(around) > 0.72 && Math.sin((Math.abs(around) - 0.72) * 7.4) > 0;
  c.set(stripe ? 0x2c2a30 : 0xf4ecdc);
});

/** Popcorn: gumpalan mekar, bagian lekuknya kuning mentega. */
const PUFFS = [[0, 0.72, 0.1], [0.75, 0.42, 0.1], [-0.75, 0.45, 0], [0.8, -0.35, 0], [-0.8, -0.3, 0.1], [0.05, -0.76, 0], [0.3, 0.3, -0.85], [-0.3, -0.35, -0.85], [0, 0, 0.72]].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize());
const popcornBody = () => mold(44, 32, (v, c) => {
  let near = -1;
  for (const p of PUFFS) near = Math.max(near, v.dot(p));
  const puff = THREE.MathUtils.smoothstep(near, 0.76, 0.98);
  const face = faceOf(v);
  v.multiplyScalar(THREE.MathUtils.lerp(0.74 + 0.48 * Math.sqrt(puff), 1.02, face));
  v.y *= 0.92;
  c.set(0xf6b93b).lerp(SHADE.set(0xfffaea), Math.max(face, THREE.MathUtils.smoothstep(puff, 0.05, 0.55)));
});

/** Cabai rawit: ramping dan bengkok ke ujung, tangkai hijau di pangkal. */
const chiliBody = () => mold(28, 36, (v, c) => {
  const { y } = v;
  const cap = y > 0.72;
  const thin = y < 0 ? 1 - 0.72 * (-y) ** 1.7 : y > 0.86 ? 0.5 : 1.02;
  v.set(v.x * thin + (y < 0 ? -0.5 * y * y : 0), y > 0.86 ? 0.86 + (y - 0.86) * 2.4 : y, v.z * thin);
  if (cap && y <= 0.86) v.set(v.x * 1.14, v.y, v.z * 1.14);
  c.set(cap ? 0x4f9d3a : 0xe0382a);
});

/** Ulat: badan beruas dengan bintik kuning di samping. */
const wormBody = () => mold(36, 48, (v, c) => {
  const { y } = v;
  const ring = Math.abs(Math.cos(y * 7.6));
  const face = faceOf(v);
  // Ujungnya tumpul supaya ruas pertama dan terakhir tetap gembung.
  const full = Math.min(1.25, (1 - y ** 6) ** 0.5 / Math.max(0.2, Math.sqrt(1 - y * y)));
  const s = full * THREE.MathUtils.lerp(0.78 + 0.26 * ring ** 0.6, 1, face * 0.9);
  const spot = ring > 0.8 && Math.abs(Math.abs(Math.atan2(v.x, v.z)) - 1.5) < 0.3;
  v.set(v.x * s, y, v.z * s);
  c.set(0x8ccb4a).lerp(SHADE.set(0x4c8f35), (1 - ring) * (1 - face));
  if (spot) c.set(0xffd23f);
});

const SHADE = new THREE.Color();
const bodies: Record<Food, { geo: THREE.BufferGeometry; glow: number }> = {
  rice: { geo: riceBody(), glow: 0xffffff },
  bread: { geo: breadBody(), glow: 0xe0a45c },
  corn: { geo: cornBody(), glow: 0xffc527 },
  peanut: { geo: peanutBody(), glow: 0xd9a05b },
  seed: { geo: seedBody(), glow: 0x8c867c },
  popcorn: { geo: popcornBody(), glow: 0xfff0c4 },
  chili: { geo: chiliBody(), glow: 0xe0382a },
  worm: { geo: wormBody(), glow: 0x8ccb4a },
};
/** Kulit bertekstur dan kilap tiap makanan. */
const SKINS: Partial<Record<Food, Surface>> = { bread: crust, peanut: shell };
const GLOSS: Record<Food, number> = { rice: 0.4, bread: 0.85, corn: 0.3, peanut: 0.85, seed: 0.5, popcorn: 0.75, chili: 0.2, worm: 0.4 };
export const ball = new THREE.SphereGeometry(1, 16, 12);
const smileGeo = new THREE.TorusGeometry(0.055, 0.013, 6, 12, Math.PI);
const browGeo = new THREE.CapsuleGeometry(0.013, 0.06, 3, 6);
const eyeMat = std(0x10211f, 0.15);
const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
const blush = std(0xf7a08c, 0.9);
const mouthMat = std(0x7a2320, 0.6);
const leafMat = std(0x4f9d3a, 0.55, { side: THREE.DoubleSide });

export type Mood = 'calm' | 'panic' | 'happy' | 'hide';

/** Pengecil butir selama main. Beranda dan adegan dari dekat memakai ukuran penuh supaya wajahnya jelas. */
export const SMALL = 0.63;
/** Setengah ukuran penuh butir makanan dalam satuan dunia. Pemain, teman, dan remah yang berserakan memakai angka yang sama. */
export const GRAIN = new THREE.Vector3(0.088, 0.22, 0.086);
/** Model dibuat lebih besar supaya koordinat wajah mudah dibaca, lalu dikecilkan ke ukuran butir. */
const BUILD = 0.42;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Butir makanan berwajah, tanpa tangan dan kaki. Sumbu panjang di Y lokal, wajah di +Z, atas kepala di +X.
 * Bergerak hanya dengan menggelinding atau jungkir balik sesuai arah lajunya.
 */
function crown(): THREE.Group {
  const g = new THREE.Group();
  const gold = std(0xffc527, 0.35);
  gold.side = THREE.DoubleSide;
  g.add(mesh(new THREE.CylinderGeometry(0.125, 0.11, 0.07, 20, 1, true), gold, 0, 0.035, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * 0.118;
    const z = Math.sin(a) * 0.118;
    g.add(mesh(new THREE.ConeGeometry(0.042, 0.1, 4), gold, x, 0.11, z));
    g.add(mesh(new THREE.SphereGeometry(0.02, 8, 6), std(0xb93224, 0.4), x, 0.17, z));
  }
  return g;
}

const dirtMat = std(0x8a6038, 1);
const heatMat = new THREE.MeshBasicMaterial({ color: 0xf0522b, transparent: true, opacity: 0.38, depthWrite: false });
const huskMat = std(0xffffff, 0.8, { vertexColors: true });

/** Umpan di tanah: seonggok remah roti, atau kulit kuaci kosong. */
export function decoyModel(kind: 'crumbs' | 'husk'): THREE.Group {
  const g = new THREE.Group();
  const n = kind === 'husk' ? 2 : 6;
  for (let i = 0; i < n; i++) {
    const m = mesh(bodies[kind === 'husk' ? 'seed' : 'bread'].geo, huskMat);
    const a = i * 2.4;
    if (kind === 'husk') {
      // Dua belahan kulit yang terbuka.
      m.scale.set(GRAIN.x * 1.15, GRAIN.y * 1.1, 0.028);
      m.position.set(i ? 0.07 : -0.07, 0.07, 0);
      m.rotation.set(-1.1, i ? 0.5 : -0.5, i ? -0.25 : 0.25);
    } else {
      m.scale.setScalar(0.06 + (i % 3) * 0.018);
      m.position.set(Math.cos(a) * 0.05 * i, 0.06, Math.sin(a) * 0.05 * i);
      m.rotation.set(a, a * 2, 0);
    }
    g.add(m);
  }
  return g;
}

export class Buddy {
  readonly root = new THREE.Group();
  /** Karakter yang skillnya sedang berjalan. */
  trick: Food | null = null;
  /** 0 di atas tanah, 1 di dalam tanah. */
  private sunk = 0;
  private hard = 0;
  private heat = 0;
  private readonly model = new THREE.Group();
  private mound: THREE.Mesh | null = null;
  private cloud: THREE.Group | null = null;
  mood: Mood = 'calm';
  /** Jangan berkedip, untuk difoto. */
  awake = false;
  waving = 0;
  /** Besar badan dibanding ukuran penuh. */
  size = 1;
  /** Seberapa mendongak wajahnya saat diam, dalam radian. */
  lean = 0.5;
  private readonly tumble = new THREE.Group();
  private readonly face = new THREE.Group();
  private readonly eyes: THREE.Group[] = [];
  private readonly brows: THREE.Mesh[] = [];
  private readonly smile: THREE.Mesh;
  private readonly gape: THREE.Mesh;
  private readonly sprout: THREE.Group | null = null;
  private readonly crown: THREE.Group | null = null;
  private fold = 0;
  private readonly skin: THREE.Mesh;
  private readonly line: THREE.Mesh;
  private squash = 0;
  private squashV = 0;
  private ground = 0;
  private readonly phase = Math.random() * 10;
  private readonly axis = new THREE.Vector3();
  private readonly toCam = new THREE.Vector3();
  private readonly x = new THREE.Vector3();
  private readonly y = new THREE.Vector3();
  private readonly z = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly m = new THREE.Matrix4();

  constructor(hero: boolean, food: Food) {
    const { model } = this;
    model.scale.setScalar(BUILD);
    const size = GRAIN.clone().divideScalar(BUILD);
    this.skin = mesh(bodies.rice.geo, std(0xffffff, 0.45, { vertexColors: true }));
    (this.skin.material as THREE.Material).onBeforeCompile = edge;
    this.skin.scale.copy(size);
    this.line = mesh(bodies.rice.geo, outlineMat, 0, 0, 0, false);
    this.line.scale.copy(size).addScalar(hero ? 0.026 : 0.017);
    model.add(this.skin, this.line);
    this.wear(food);

    // Wajah dibuat tegak lalu diputar supaya melebar mengikuti badan yang rebah.
    const { face } = this;
    face.rotation.z = -Math.PI / 2;
    face.position.z = 0.014;
    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.set(s * 0.125, 0.045, 0.185);
      const dot = mesh(ball, eyeMat, 0, 0, 0, false);
      dot.scale.set(0.046, 0.06, 0.03);
      const shine = mesh(ball, glint, 0.014, 0.022, 0.024, false);
      shine.scale.setScalar(0.016);
      eye.add(dot, shine);
      const brow = mesh(browGeo, inkMat, s * 0.13, 0.135, 0.158, false);
      const cheek = mesh(ball, blush, s * 0.225, -0.03, 0.17, false);
      cheek.scale.set(0.04, 0.026, 0.02);
      face.add(eye, brow, cheek);
      this.eyes.push(eye);
      this.brows.push(brow);
    }
    this.smile = mesh(smileGeo, inkMat, 0, -0.015, 0.205, false);
    this.smile.rotation.z = Math.PI;
    this.gape = mesh(ball, mouthMat, 0, -0.045, 0.19, false);
    this.gape.scale.set(0.042, 0.052, 0.025);
    face.add(this.smile, this.gape);

    if (hero) {
      // Daun bawang di kepala: penanda mana yang kamu.
      this.sprout = sprout();
      this.sprout.position.set(0, 0.19, 0);
      this.crown = crown();
      this.crown.position.set(0, 0.17, 0);
      this.crown.visible = false;
      face.add(this.sprout, this.crown);
    }
    model.add(face);
    this.tumble.add(model);
    this.root.add(this.tumble);
  }

  /** Mahkota juara, menggantikan daun bawangnya. */
  set crowned(on: boolean) {
    if (this.crown) this.crown.visible = on;
    if (this.sprout) this.sprout.visible = !on;
  }

  /** Wajah untuk potret berdiri: tegak mengikuti sumbu panjang badan dan dirapatkan supaya muat. */
  stand(): void {
    this.face.rotation.z = 0;
    this.face.scale.set(0.72, 1, 1);
  }

  /** Ganti jenis makanan. Ukuran dan wajahnya tetap. */
  wear(food: Food): void {
    const { geo, glow } = bodies[food];
    this.skin.geometry = this.line.geometry = geo;
    const m = this.skin.material as THREE.MeshStandardMaterial;
    const skin = SKINS[food];
    m.normalMap = skin?.normalMap ?? null;
    m.map = skin?.map ?? null;
    if (skin) m.normalScale.copy(skin.normalScale!);
    m.roughness = GLOSS[food];
    m.needsUpdate = true;
    wake(m);
    m.emissive.set(glow);
    m.emissiveIntensity = 0.12;
  }

  /** Beri hentakan pegas, misalnya saat mendarat. */
  poke(v: number): void {
    this.squashV += v;
  }

  /** Pindahkan langsung ke permukaan, tanpa peralihan. */
  drop(ground: number): void {
    this.ground = ground;
  }

  /**
   * `vx`, `vz` laju dalam satuan dunia per detik. `yaw` arah kamera, dipakai supaya wajah
   * menghadap pemain saat berhenti.
   */
  update(dt: number, clock: number, vx: number, vz: number, lift: number, ground: number, yaw: number): void {
    this.root.scale.setScalar(this.size);
    lift /= this.size;
    const speed = Math.hypot(vx, vz);
    const air = lift > 0.01;
    this.ground += (ground - this.ground) * (1 - Math.exp(-dt * 12));

    if (speed > 0.25 || air) {
      // Sumbu putar tegak lurus arah laju. Badan yang searah laju jadi jungkir balik, yang melintang jadi menggelinding.
      if (speed > 0.25) this.axis.set(vz, 0, -vx).divideScalar(speed);
      else this.axis.set(-Math.cos(yaw), 0, -Math.sin(yaw));
      this.tumble.quaternion.premultiply(this.q.setFromAxisAngle(this.axis, (speed / (0.27 * this.size) + (air ? 6 : 0)) * dt));
    } else {
      const { lean } = this;
      const rock = Math.sin((clock + this.phase) * 2.6) * (this.waving > 0 ? 0.5 : 0.1);
      this.toCam.set(-Math.sin(yaw), 0, Math.cos(yaw));
      this.z.copy(this.toCam).multiplyScalar(Math.cos(lean)).addScaledVector(UP, Math.sin(lean));
      this.x.copy(UP).multiplyScalar(Math.cos(lean)).addScaledVector(this.toCam, -Math.sin(lean));
      this.y.crossVectors(this.z, this.x);
      this.q.setFromRotationMatrix(this.m.makeBasis(this.x, this.y, this.z));
      this.q.premultiply(new THREE.Quaternion().setFromAxisAngle(this.z, rock));
      this.tumble.quaternion.slerp(this.q, 1 - Math.exp(-dt * 6));
    }

    // Tinggi pusat elips di atas permukaan untuk kemiringan sekarang, jadi badan naik turun saat terguling.
    this.x.copy(UP).applyQuaternion(this.q.copy(this.tumble.quaternion).invert()).multiply(GRAIN);
    // Dihitung dengan langkah kecil: pada langkah besar (HP lambat, foto kartu) pegasnya meledak dan badannya terjepit terus.
    const steps = Math.ceil(dt * 60);
    for (let i = 0; i < steps; i++) {
      this.squashV += (-this.squash * 260 - this.squashV * 13) * (dt / steps);
      this.squash = THREE.MathUtils.clamp(this.squash + this.squashV * (dt / steps), -0.4, 0.4);
    }
    const sy = 1 + this.squash;
    this.waving = Math.max(0, this.waving - dt);
    const hop = this.waving > 0 && !air ? Math.abs(Math.sin(this.waving * 9)) * 0.09 : 0;
    this.tumble.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    this.tumble.position.y = this.ground + this.x.length() * sy + lift + hop;

    this.perform(dt, clock);

    const panic = this.mood === 'panic';
    const hide = this.mood === 'hide';
    const blink = !this.awake && (clock + this.phase) % 3.4 < 0.11 ? 0.1 : 1;
    for (const e of this.eyes) e.scale.set(panic ? 1.3 : 1.05, hide ? 0.09 : this.mood === 'happy' ? 0.3 : blink * (panic ? 1.35 : 1.05), 1);
    this.brows.forEach((b, i) => {
      b.position.y = panic ? 0.155 : 0.135;
      b.rotation.z = Math.PI / 2 + (i ? -1 : 1) * (panic ? 0.45 : 0.16);
    });
    const open = panic || air || this.waving > 0;
    this.gape.visible = open;
    this.smile.visible = !open && !hide;
    // Daun ikut tiarap waktu ngumpet.
    this.fold += ((hide ? 1 : 0) - this.fold) * (1 - Math.exp(-dt * 14));
    if (this.sprout) this.sprout.scale.set(1 + this.fold * 0.3, 1 - this.fold * 0.75, 1);
    if (this.sprout) this.sprout.rotation.z = Math.sin(clock * 5) * 0.12 + Math.sin(clock * 17) * 0.05 * Math.min(1, speed);
  }

  private perform(dt: number, clock: number): void {
    const ease = 1 - Math.exp(-dt * 16);
    this.sunk += (Number(this.trick === 'worm') - this.sunk) * ease;
    this.hard += (Number(this.trick === 'peanut') - this.hard) * ease;
    this.heat += (Number(this.trick === 'chili') - this.heat) * ease;
    // Beras jadi butir polos, dan kacang menarik wajahnya ke dalam kulit.
    this.face.visible = this.trick !== 'rice' && this.hard < 0.4;
    this.model.scale.setScalar(BUILD * (1 + this.hard * 0.45));
    this.tumble.position.y += this.hard * 0.04 - this.sunk * 0.42;
    this.tumble.visible = this.sunk < 0.9;
    if (this.sunk > 0.02 && !this.mound) this.root.add((this.mound = mesh(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), dirtMat)));
    if (this.mound) {
      this.mound.visible = this.sunk > 0.02;
      this.mound.scale.set(0.26 * this.sunk, (0.13 + Math.sin(clock * 24) * 0.012) * this.sunk, 0.26 * this.sunk);
    }
    if (this.heat > 0.02 && !this.cloud) {
      this.cloud = new THREE.Group();
      for (let i = 0; i < 9; i++) this.cloud.add(mesh(ball, heatMat, 0, 0, 0, false));
      this.root.add(this.cloud);
    }
    if (!this.cloud) return;
    this.cloud.visible = this.heat > 0.02;
    this.cloud.children.forEach((o, i) => {
      const a = i * 0.7 + clock * 1.8;
      const out = (0.45 + (i % 3) * 0.35) * this.heat;
      o.position.set(Math.cos(a) * out, 0.25 + ((clock * 1.3 + i * 0.37) % 1) * 0.6, Math.sin(a) * out);
      o.scale.setScalar((0.15 + (i % 2) * 0.08) * this.heat);
    });
  }

  /** Tinggi pusat badan relatif ke root. */
  get height(): number {
    return this.tumble.position.y * this.size;
  }
}

/** Daun bawang di kepala pemain. */
export function sprout(): THREE.Group {
  const g = new THREE.Group();
  for (const [lean, len] of [[-0.55, 0.24], [0.45, 0.3]]) {
    const leaf = mesh(new THREE.ConeGeometry(0.045, len, 8, 1, true), leafMat);
    leaf.geometry.translate(0, len / 2, 0);
    leaf.rotation.z = lean;
    g.add(leaf);
  }
  return g;
}

/** Segitiga penunjuk di atas pemain, karena ukurannya sama dengan ratusan remah lain. */
export function marker(): THREE.Group {
  const g = new THREE.Group();
  const cone = new THREE.ConeGeometry(0.1, 0.16, 4).rotateX(Math.PI);
  // Digambar paling akhir di atas semuanya, supaya letak pemain ketahuan walau tertutup ayam.
  const top = { depthTest: false, depthWrite: false, transparent: true };
  const line = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, ...top }));
  const fill = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: 0xffa81f, ...top }));
  line.scale.setScalar(1.35);
  line.renderOrder = 10;
  fill.renderOrder = 11;
  g.add(line, fill);
  return g;
}

export function canvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}


/** Kerucut pandang di tanah, sudut dan jangkauannya diskalakan saat dipakai. */
export function fanGeometry(half: number): THREE.BufferGeometry {
  return new THREE.CircleGeometry(1, 36, -half, half * 2).rotateX(-Math.PI / 2);
}

/** Tanda di atas kepala ayam. */
export function emote(text: string, color: string): THREE.Sprite {
  const map = canvasTexture(128, 128, (g) => {
    g.font = '900 118px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 20;
    g.lineJoin = 'round';
    g.strokeStyle = '#173b36';
    g.strokeText(text, 64, 68);
    g.fillStyle = color;
    g.fillText(text, 64, 68);
  });
  return new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }));
}

/** Daun pintu kandang dari papan, engselnya di kiri. */
export function gate(w: number, h: number): THREE.Group {
  const g = new THREE.Group();
  const wood = std(0x9a6a3f, 0.9);
  const dark = std(0x6b4527, 0.9);
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.BoxGeometry(w / 5 - 0.05, h, 0.14), wood, (w / 5) * (i + 0.5), h / 2, 0));
  for (const y of [0.18, 0.82]) g.add(mesh(new THREE.BoxGeometry(w - 0.1, 0.3, 0.1), dark, w / 2, h * y, 0.11));
  const brace = mesh(new THREE.BoxGeometry(Math.hypot(w, h * 0.58), 0.26, 0.09), dark, w / 2, h / 2, 0.1);
  brace.rotation.z = Math.atan2(h * 0.58, w);
  const knob = mesh(new THREE.SphereGeometry(0.12, 14, 10), std(0xf5aa24, 0.4), w * 0.88, h * 0.5, 0.2);
  g.add(brace, knob);
  g.visible = false;
  return g;
}
