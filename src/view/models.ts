import * as THREE from 'three';
import { COOP, SOLIDS, YARD } from '../game/config';
import type { Food } from '../game/friends';
import { createRng } from '../game/rng';
import type { CoverKind } from '../game/yard';

export const INK = 0x173b36;

const std = (color: number, roughness = 0.6, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra });

const inkMat = std(INK, 0.5);
const outlineMat = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, shadow = true): THREE.Mesh {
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

/** Remah roti: kotak membulat dengan permukaan bergelombang. */
function breadGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 28, 20);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const box = Math.pow(Math.abs(v.x) ** 3.4 + Math.abs(v.y) ** 3.4 + Math.abs(v.z) ** 3.4, -1 / 3.4);
    const bump = 1 - 0.06 * (1 + Math.sin(v.x * 9 + v.y * 7) * Math.sin(v.z * 8 - v.y * 5));
    v.multiplyScalar(Math.min(box, 1.16) * bump);
    p.setXYZ(i, v.x, v.y * 0.88, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Jagung pipil: tumpul di satu ujung, meruncing di ujung lain. */
function cornGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 24, 18);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const s = y > 0 ? 1.12 - 0.1 * y : 1.12 + 0.42 * y;
    p.setXYZ(i, p.getX(i) * s, y > 0.75 ? 0.75 + (y - 0.75) * 0.5 : y, p.getZ(i) * s);
  }
  g.computeVertexNormals();
  return g;
}

const bodies: Record<Food, { geo: THREE.BufferGeometry; tint: number }> = {
  rice: { geo: riceGeometry(24, 18), tint: 0xffffff },
  bread: { geo: breadGeometry(), tint: 0xe0a45c },
  corn: { geo: cornGeometry(), tint: 0xffc527 },
};
export const ball = new THREE.SphereGeometry(1, 16, 12);
const smileGeo = new THREE.TorusGeometry(0.055, 0.013, 6, 12, Math.PI);
const browGeo = new THREE.CapsuleGeometry(0.013, 0.06, 3, 6);
const eyeMat = std(0x10211f, 0.15);
const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });
const blush = std(0xf7a08c, 0.9);
const mouthMat = std(0x7a2320, 0.6);
const leafMat = std(0x4f9d3a, 0.55, { side: THREE.DoubleSide });

export type Mood = 'calm' | 'panic' | 'happy' | 'hide';

/** Setengah ukuran butir makanan dalam satuan dunia. Pemain, teman, dan remah yang berserakan memakai angka yang sama. */
export const GRAIN = new THREE.Vector3(0.088, 0.22, 0.086);
/** Model dibuat lebih besar supaya koordinat wajah mudah dibaca, lalu dikecilkan ke ukuran butir. */
const BUILD = 0.42;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Butir makanan berwajah, tanpa tangan dan kaki. Sumbu panjang di Y lokal, wajah di +Z, atas kepala di +X.
 * Bergerak hanya dengan menggelinding atau jungkir balik sesuai arah lajunya.
 */
export class Buddy {
  readonly root = new THREE.Group();
  mood: Mood = 'calm';
  waving = 0;
  private readonly tumble = new THREE.Group();
  private readonly eyes: THREE.Group[] = [];
  private readonly brows: THREE.Mesh[] = [];
  private readonly smile: THREE.Mesh;
  private readonly gape: THREE.Mesh;
  private readonly sprout: THREE.Group | null = null;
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
    const model = new THREE.Group();
    model.scale.setScalar(BUILD);
    const size = GRAIN.clone().divideScalar(BUILD);
    this.skin = mesh(bodies.rice.geo, std(0xffffff, 0.45));
    this.skin.scale.copy(size);
    this.line = mesh(bodies.rice.geo, outlineMat, 0, 0, 0, false);
    this.line.scale.copy(size).addScalar(hero ? 0.026 : 0.017);
    model.add(this.skin, this.line);
    this.wear(food);

    // Wajah dibuat tegak lalu diputar supaya melebar mengikuti badan yang rebah.
    const face = new THREE.Group();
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
      this.sprout = new THREE.Group();
      this.sprout.position.set(0, 0.19, 0);
      for (const [lean, len] of [[-0.55, 0.24], [0.45, 0.3]]) {
        const leaf = mesh(new THREE.ConeGeometry(0.045, len, 8, 1, true), leafMat);
        leaf.geometry.translate(0, len / 2, 0);
        leaf.rotation.z = lean;
        this.sprout.add(leaf);
      }
      face.add(this.sprout);
    }
    model.add(face);
    this.tumble.add(model);
    this.root.add(this.tumble);
  }

  /** Ganti jenis makanan. Ukuran dan wajahnya tetap. */
  wear(food: Food): void {
    const { geo, tint } = bodies[food];
    this.skin.geometry = this.line.geometry = geo;
    const m = this.skin.material as THREE.MeshStandardMaterial;
    m.color.set(tint);
    m.emissive.set(tint);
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
    const speed = Math.hypot(vx, vz);
    const air = lift > 0.01;
    this.ground += (ground - this.ground) * (1 - Math.exp(-dt * 12));

    if (speed > 0.25 || air) {
      // Sumbu putar tegak lurus arah laju. Badan yang searah laju jadi jungkir balik, yang melintang jadi menggelinding.
      if (speed > 0.25) this.axis.set(vz, 0, -vx).divideScalar(speed);
      else this.axis.set(-Math.cos(yaw), 0, -Math.sin(yaw));
      this.tumble.quaternion.premultiply(this.q.setFromAxisAngle(this.axis, (speed / 0.27 + (air ? 6 : 0)) * dt));
    } else {
      const lean = 0.5;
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
    this.squashV += (-this.squash * 260 - this.squashV * 13) * dt;
    this.squash = THREE.MathUtils.clamp(this.squash + this.squashV * dt, -0.4, 0.4);
    const sy = 1 + this.squash;
    this.waving = Math.max(0, this.waving - dt);
    const hop = this.waving > 0 && !air ? Math.abs(Math.sin(this.waving * 9)) * 0.09 : 0;
    this.tumble.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
    this.tumble.position.y = this.ground + this.x.length() * sy + lift + hop;

    const panic = this.mood === 'panic';
    const hide = this.mood === 'hide';
    const blink = (clock + this.phase) % 3.4 < 0.11 ? 0.1 : 1;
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

  /** Tinggi pusat badan relatif ke root. */
  get height(): number {
    return this.tumble.position.y;
  }
}

/** Segitiga penunjuk di atas pemain, karena ukurannya sama dengan ratusan remah lain. */
export function marker(): THREE.Group {
  const g = new THREE.Group();
  const cone = new THREE.ConeGeometry(0.07, 0.12, 4).rotateX(Math.PI);
  const line = new THREE.Mesh(cone, outlineMat);
  line.scale.setScalar(1.35);
  g.add(new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: 0xffa81f })), line);
  return g;
}

function canvasTexture(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}


const rng = createRng(77);
const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];

/** Daun kering melengkung seperti tenda, jadi ada ruang di bawahnya. */
function leafGeometry(len: number, wide: number, arch: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1, 18, 12);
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

const veins = canvasTexture(256, 256, (g) => {
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(70,30,10,.42)';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(0, 128);
  g.lineTo(256, 128);
  g.stroke();
  g.lineWidth = 2.5;
  for (let x = 14; x < 240; x += 26) {
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(x, 128);
      g.quadraticCurveTo(x + 24, 128 + s * 44, x + 52, 128 + s * 118);
      g.stroke();
    }
  }
});

const LEAF_TINTS = [0xc8752c, 0xd99a35, 0xa9552a, 0x9a9a3c, 0xb8432a];
const bark = std(0x7a5236, 0.9);

/** Bahan dibuat per benda supaya hanya tempat ngumpet pemain yang menerawang. */
export function cover(kind: CoverKind, r: number, id: number): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'leaf') {
    const m = mesh(leafGeometry(r * 1.32, r * 0.98, 0.62), std(LEAF_TINTS[id % LEAF_TINTS.length], 0.75, { map: veins, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    const stem = tube([[r * 1.25, 0.15, 0], [r * 1.5, 0.12, 0.05], [r * 1.75, 0.3, 0.15]], 0.035, std(0x7a4a22, 0.8));
    g.add(m, stem);
  } else if (kind === 'twigs') {
    const mat = std(0x7d5638, 0.9);
    const green = std(0x7f9a3e, 0.7, { side: THREE.DoubleSide });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI + (i % 2) * 0.25;
      const x = Math.cos(a) * r * 1.35;
      const z = Math.sin(a) * r * 1.35;
      const top = 0.5 + (i % 3) * 0.07;
      g.add(tube([[-x, 0.05, -z], [-x * 0.3, top, -z * 0.35], [x * 0.35, top - 0.05, z * 0.3], [x, 0.05, z]], 0.05 + (i % 3) * 0.015, mat));
      const leaf = mesh(leafGeometry(0.3, 0.17, 0.08), green, x * 0.4, top, z * 0.4);
      leaf.rotation.set(0.3, a * 2, 0.2);
      g.add(leaf);
    }
  } else {
    const shell = mesh(new THREE.SphereGeometry(r * 1.08, 28, 14, 0, Math.PI * 1.72, 0, Math.PI / 2), std(0x6b4529, 0.85, { side: THREE.DoubleSide }));
    shell.scale.y = 0.85;
    const rim = mesh(new THREE.TorusGeometry(r * 1.06, 0.05, 6, 36, Math.PI * 1.72), std(0xf1e4c8, 0.6), 0, 0.03, 0);
    rim.rotation.set(-Math.PI / 2, 0, Math.PI);
    g.add(shell, rim);
  }
  return g;
}

function tube(points: number[][], r: number, mat: THREE.Material): THREE.Mesh {
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 12, r, 7), mat);
}

const beakMat = std(0xf2a32c, 0.45);
const combMat = std(0xd8362a, 0.5);
const legMat = std(0xe8a53a, 0.6);
const PLUMES = [
  { body: 0xfaf3e6, wing: 0xe9dcc3, tail: 0xfffaf0 },
  { body: 0xb5652e, wing: 0x8f4a22, tail: 0x4c2c1c },
  { body: 0x4a4548, wing: 0x35323a, tail: 0x26242b },
  { body: 0xe0b071, wing: 0xc58f50, tail: 0x8a5a2e },
];
const JAGO = { body: 0xc4531f, wing: 0x7c2d17, tail: 0x174f4a };
const Z = new THREE.Vector3(0, 0, 1);

/** Pose yang diminta tampilan untuk satu frame. Titik kepala dalam koordinat badan, +Z depan. */
export interface HenPose {
  head: THREE.Vector3;
  /** 1 menunduk lurus ke bawah. */
  down: number;
  look: number;
  speed: number;
  kick: boolean;
  angry: number;
  snap: number;
}

/** Ayam raksasa dilihat dari tanah: kaki setinggi pohon kecil, kepala turun naik di ujung leher. */
export class Chicken {
  readonly root = new THREE.Group();
  readonly head = new THREE.Group();
  readonly headAt = new THREE.Vector3(0, 4.1, 1.35);
  private readonly body = new THREE.Group();
  private readonly neck: THREE.Mesh;
  private readonly legs: { hip: THREE.Group; foot: THREE.Group }[] = [];
  private readonly wings: THREE.Mesh[] = [];
  private readonly lids: THREE.Mesh[] = [];
  private readonly jaw: THREE.Mesh;
  private readonly mats: THREE.MeshStandardMaterial[];
  private stride = 0;
  private down = 0;
  private flap = 0;
  private readonly v = new THREE.Vector3();
  private readonly base = new THREE.Vector3();

  constructor(id: number, rooster: boolean) {
    const c = rooster ? JAGO : PLUMES[id % PLUMES.length];
    const coat = std(c.body, 0.85);
    const wing = std(c.wing, 0.85);
    const tail = std(c.tail, 0.7);
    this.mats = [coat, wing, tail];

    const trunk = mesh(new THREE.SphereGeometry(1, 28, 20), coat);
    trunk.scale.set(0.98, 0.95, 1.32);
    const chest = mesh(ball, coat, 0, 0.12, 0.72);
    chest.scale.set(0.8, 0.85, 0.75);
    this.body.add(trunk, chest);
    for (const s of [-1, 1]) {
      const w = mesh(ball, wing, s * 0.86, 0.12, -0.1);
      w.scale.set(0.24, 0.6, 0.95);
      this.body.add(w);
      this.wings.push(w);
    }
    const n = rooster ? 9 : 5;
    for (let i = 0; i < n; i++) {
      const side = i - (n - 1) / 2;
      const f = rooster
        ? tube([[side * 0.08, 0.3, -1], [side * 0.18, 1.35, -1.7], [side * 0.26, 1.2, -2.5], [side * 0.3, 0.25, -2.75]], 0.13, tail)
        : mesh(ball, tail, side * 0.17, 0.72, -1.32);
      if (!rooster) {
        f.scale.set(0.13, 0.62, 0.3);
        f.rotation.set(-0.55, 0, -side * 0.16);
      }
      this.body.add(f);
    }
    this.body.position.y = 2.25;

    this.neck = mesh(new THREE.CylinderGeometry(0.33, 0.62, 1, 16).translate(0, 0.5, 0).rotateX(Math.PI / 2), coat);
    const skull = mesh(ball, coat);
    skull.scale.set(0.46, 0.48, 0.5);
    const beak = mesh(new THREE.ConeGeometry(0.2, 0.55, 10).rotateX(Math.PI / 2), beakMat, 0, -0.02, 0.66);
    beak.scale.y = 0.62;
    this.jaw = mesh(new THREE.ConeGeometry(0.15, 0.4, 10).rotateX(Math.PI / 2), beakMat, 0, -0.14, 0.58);
    this.jaw.scale.y = 0.45;
    this.head.add(skull, beak, this.jaw);
    const big = rooster ? 1.5 : 1;
    [[0.3, 0.17], [0.06, 0.23], [-0.2, 0.17]].forEach(([z, r]) => {
      const bump = mesh(ball, combMat, 0, 0.44 + r * 0.5 * big, z);
      bump.scale.set(0.09, r * big, r * 0.85);
      this.head.add(bump);
    });
    for (const s of [-1, 1]) {
      const wattle = mesh(ball, combMat, s * 0.1, -0.36 * big, 0.42);
      wattle.scale.set(0.09, 0.19 * big, 0.1);
      const white = mesh(ball, std(0xffffff, 0.25), s * 0.33, 0.12, 0.27, false);
      white.scale.setScalar(0.19);
      const pupil = mesh(ball, eyeMat, s * 0.42, 0.12, 0.38, false);
      pupil.scale.setScalar(0.095);
      const lid = mesh(new THREE.SphereGeometry(0.205, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), coat, s * 0.33, 0.12, 0.27, false);
      this.head.add(wattle, white, pupil, lid);
      this.lids.push(lid);
    }

    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 0.42, 1.65, -0.05);
      const thigh = mesh(ball, coat, 0, -0.08, 0);
      thigh.scale.set(0.3, 0.46, 0.36);
      const shin = mesh(new THREE.CylinderGeometry(0.085, 0.1, 1.45, 8), legMat, 0, -0.85, 0);
      const foot = new THREE.Group();
      foot.position.y = -1.58;
      for (const a of [-0.55, 0, 0.55, Math.PI]) {
        const len = a === Math.PI ? 0.35 : 0.7;
        const toe = mesh(new THREE.CapsuleGeometry(0.075, len, 4, 8).rotateX(Math.PI / 2), legMat, Math.sin(a) * len * 0.55, 0.02, Math.cos(a) * len * 0.55);
        toe.rotation.y = a;
        foot.add(toe);
      }
      hip.add(thigh, shin, foot);
      this.root.add(hip);
      this.legs.push({ hip, foot });
    }
    this.root.add(this.body, this.neck, this.head);
  }

  /** Menerawang kalau badannya menutupi kamera. */
  fade(k: number): void {
    for (const m of this.mats) {
      const see = k < 0.98;
      if (m.transparent !== see) {
        m.transparent = see;
        m.needsUpdate = true;
      }
      m.opacity = k;
      m.depthWrite = !see;
    }
  }

  cheer(): void {
    this.flap = 0.9;
  }

  update(dt: number, clock: number, p: HenPose): void {
    const k = 1 - Math.exp(-dt * p.snap);
    this.stride += p.speed * dt * 2.6;
    const step = Math.sin(this.stride);
    const go = Math.min(1, p.speed / 1.2);
    // Kepala ayam maju patah-patah mengikuti langkah.
    this.v.copy(p.head);
    this.v.z += Math.sin(this.stride * 2) * 0.14 * go;
    this.headAt.lerp(this.v, k);
    this.down += (p.down - this.down) * k;
    const tilt = this.down * 0.34;
    this.body.rotation.x = tilt;
    this.body.position.y = 2.25 + Math.abs(step) * 0.08 * go + Math.sin(clock * 2) * 0.015;
    this.body.rotation.z = step * 0.05 * go;
    this.head.position.copy(this.headAt);
    this.head.rotation.set(this.down * 1.35 + (1 - this.down) * 0.12, p.look * (1 - this.down), 0, 'YXZ');
    this.base.set(0, 2.55 - tilt * 0.9, 0.82);
    this.neck.position.copy(this.base);
    this.v.copy(this.headAt).sub(this.base);
    this.neck.scale.set(1, 1, this.v.length());
    this.neck.quaternion.setFromUnitVectors(Z, this.v.normalize());
    this.legs.forEach(({ hip, foot }, i) => {
      const s = i ? -step : step;
      const scrape = p.kick && i === (Math.sin(clock * 2.6) > 0 ? 1 : 0) ? Math.sin(clock * 17) : 0;
      hip.rotation.x = s * 0.55 * go + scrape * 0.5;
      foot.rotation.x = -hip.rotation.x;
      hip.position.y = 1.65 + Math.max(0, -Math.cos(this.stride + (i ? Math.PI : 0))) * 0.14 * go;
    });
    this.flap = Math.max(0, this.flap - dt);
    const f = this.flap > 0 || p.angry > 0.95 ? Math.abs(Math.sin(clock * 16)) * (this.flap > 0 ? 1 : 0.45) : 0;
    this.wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * f * 0.9));
    this.lids.forEach((l, i) => (l.rotation.set(-0.9 + p.angry * 0.75, 0, (i ? 1 : -1) * p.angry * 0.55)));
    this.jaw.rotation.x = p.angry > 0.95 ? 0.2 + Math.abs(Math.sin(clock * 9)) * 0.3 : 0;
  }
}

/** Kerucut pandang di tanah, sudut dan jangkauannya diskalakan saat dipakai. */
export function fanGeometry(half: number): THREE.BufferGeometry {
  return new THREE.CircleGeometry(1, 36, -half, half * 2).rotateX(-Math.PI / 2);
}

function soil(): THREE.Mesh {
  const tex = canvasTexture(512, 512, (g) => {
    g.fillStyle = '#f2f2f2';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      const v = 175 + rng() * 80;
      g.fillStyle = `rgba(${v},${v - 6},${v - 18},.7)`;
      const r = 1 + rng() * 3.4;
      g.beginPath();
      g.ellipse(rng() * 512, rng() * 512, r, r * 0.6, rng() * 3, 0, 7);
      g.fill();
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  const geo = new THREE.PlaneGeometry(70, 70, 140, 140).rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const colors = new Float32Array(p.count * 3);
  const dirt = new THREE.Color(0xc99a66);
  const grass = new THREE.Color(0x86a84a);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    c.lerpColors(dirt, grass, grassy(x, z));
    c.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const m = new THREE.Mesh(geo, std(0xffffff, 0.95, { map: tex, vertexColors: true }));
  m.receiveShadow = true;
  return m;
}

/** 0 tanah gundul, 1 rumput. Tengah halaman gundul karena sering dikais. */
function grassy(x: number, z: number): number {
  const n = Math.sin(x * 0.7 + 1) * Math.cos(z * 0.8) + Math.sin(x * 0.33 - z * 0.45 + 2) * 0.9;
  const rim = Math.max(Math.abs(x) / YARD.w, Math.abs(z) / YARD.h);
  return THREE.MathUtils.clamp(0.25 + n * 0.55 + (rim - 0.6) * 1.9, 0, 1);
}

function meadow(): THREE.InstancedMesh {
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, -0.022, 0.5, 0.05, 0.022, 0.5, 0.05, 0, 1, 0.2], 3));
  blade.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  const n = 5200;
  const m = new THREE.InstancedMesh(blade, std(0xffffff, 0.8, { side: THREE.DoubleSide }), n);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  for (let i = 0; i < n; ) {
    // Rumpun: beberapa helai dari satu titik.
    const x = (rng() * 2 - 1) * (YARD.w + 1.5);
    const z = (rng() * 2 - 1) * (YARD.h + 1.5);
    const out = Math.abs(x) > YARD.w - 0.2 || Math.abs(z) > YARD.h - 0.2;
    if (rng() > grassy(x, z) ** 1.6 + (out ? 0.4 : 0)) continue;
    const tall = out ? 1.1 : 0.32;
    for (let k = 0; k < 7 && i < n; k++, i++) {
      o.position.set(x + (rng() - 0.5) * 0.3, 0, z + (rng() - 0.5) * 0.3);
      o.rotation.set((rng() - 0.5) * 0.5, rng() * 6.3, (rng() - 0.5) * 0.5);
      o.scale.set(1 + rng(), tall * (0.55 + rng() * 0.7), 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.setHSL(0.22 + rng() * 0.06, 0.48, 0.32 + rng() * 0.16));
    }
  }
  m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
}

/** Daun kecil, kerikil, dan patahan ranting. Hiasan saja, terlalu kecil untuk ngumpet. */
function litter(): THREE.Group {
  const g = new THREE.Group();
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  const scatter = (geo: THREE.BufferGeometry, n: number, y: number, size: [number, number], tints: number[], extra: THREE.MeshStandardMaterialParameters = {}) => {
    const m = new THREE.InstancedMesh(geo, std(0xffffff, 0.85, extra), n);
    for (let i = 0; i < n; i++) {
      const s = size[0] + rng() * (size[1] - size[0]);
      o.position.set((rng() * 2 - 1) * (YARD.w + 1), y, (rng() * 2 - 1) * (YARD.h + 1));
      o.rotation.set((rng() - 0.5) * 0.35, rng() * 6.3, (rng() - 0.5) * 0.35);
      o.scale.setScalar(s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.set(pick(tints)));
    }
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    g.add(m);
  };
  scatter(leafGeometry(1, 0.55, 0.22), 230, 0.03, [0.16, 0.36], [...LEAF_TINTS, 0x8aa040], { map: veins, side: THREE.DoubleSide });
  scatter(new THREE.DodecahedronGeometry(1, 0), 150, 0.02, [0.04, 0.13], [0xa7a196, 0x8b867d, 0xc4b9a4]);
  scatter(new THREE.CylinderGeometry(0.045, 0.06, 1, 5).rotateZ(Math.PI / 2), 90, 0.04, [0.4, 1.3], [0x7a5236, 0x94694a, 0x5f4029]);
  return g;
}

function solids(): THREE.Group {
  const g = new THREE.Group();
  for (const s of SOLIDS) {
    const o = new THREE.Group();
    o.position.set(s.x, 0, s.y);
    if (s.kind === 'tree') {
      const trunk = mesh(new THREE.CylinderGeometry(0.95, 1.3, 14, 18, 6), bark, 0, 7, 0);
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
      for (const [x, y, z, r] of [[0, 14, 0, 4.2], [3, 12.6, 1.5, 2.8], [-2.8, 13, -1, 3], [1, 12.4, -3, 2.6]]) o.add(mesh(new THREE.IcosahedronGeometry(r, 2), std(0x5c8a34, 0.9), x, y, z));
    } else if (s.kind === 'pot') {
      const clay = std(0xc8683c, 0.8);
      o.add(mesh(new THREE.CylinderGeometry(1.1, 0.8, 1.7, 28), clay, 0, 0.85, 0), mesh(new THREE.CylinderGeometry(1.22, 1.22, 0.36, 28), clay, 0, 1.75, 0));
      o.add(mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.05, 24), std(0x4d3425, 1), 0, 1.93, 0));
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7;
        const leaf = mesh(leafGeometry(1.15, 0.24, 0.25), std(i % 2 ? 0x4f8f3f : 0x6aa84c, 0.6, { side: THREE.DoubleSide }), Math.cos(a) * 0.75, 2.6, Math.sin(a) * 0.75);
        leaf.rotation.set(0, -a, 0.85, 'YXZ');
        o.add(leaf);
      }
    } else if (s.kind === 'stone') {
      const rock = mesh(new THREE.IcosahedronGeometry(s.r * 1.05, 2), std(0x9c978c, 0.95));
      const p = rock.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const k = 1 + 0.1 * Math.sin(p.getX(i) * 5 + s.x) * Math.cos(p.getZ(i) * 4);
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k);
      }
      rock.geometry.computeVertexNormals();
      rock.position.y = s.r * 0.3;
      o.add(rock);
    } else if (s.kind === 'can') {
      const tin = std(0x3f8f8a, 0.35, { metalness: 0.2 });
      o.add(mesh(new THREE.CylinderGeometry(0.8, 0.88, 1.9, 28), tin, 0, 0.95, 0));
      o.add(tube([[-0.7, 0.4, 0], [-1.5, 1.1, 0], [-2, 2.1, 0]], 0.13, tin), tube([[0.6, 1.7, 0], [1.4, 2.2, 0], [1.5, 1.1, 0], [0.8, 0.5, 0]], 0.09, tin));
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
      o.add(lip, water);
    }
    o.traverse((m) => (m.receiveShadow = true));
    g.add(o);
  }
  return g;
}

function fence(): THREE.Group {
  const g = new THREE.Group();
  const slat = new THREE.BoxGeometry(0.95, 4.6, 0.16);
  const spots: [number, number, number][] = [];
  const w = YARD.w + 1.6;
  const h = YARD.h + 1.6;
  for (let x = -w; x <= w; x += 1.08) {
    if (Math.abs(x - COOP.x) > 2.7) spots.push([x, -h, 0]);
    spots.push([x, h, 0]);
  }
  for (let z = -h; z <= h; z += 1.08) spots.push([-w, z, Math.PI / 2], [w, z, Math.PI / 2]);
  const m = new THREE.InstancedMesh(slat, std(0xffffff, 0.85), spots.length);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  spots.forEach(([x, z, a], i) => {
    o.position.set(x, 2.1 + rng() * 0.35, z);
    o.rotation.set(0, a, (rng() - 0.5) * 0.05);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    m.setColorAt(i, c.setHSL(0.09, 0.32 + rng() * 0.1, 0.5 + rng() * 0.12));
  });
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  return g;
}

function coop(): THREE.Group {
  const g = new THREE.Group();
  const wall = std(0xb8492f, 0.8);
  const trim = std(0xf3e6cc, 0.8);
  g.position.set(COOP.x, 0, COOP.y - 2.6);
  // Dinding depan disusun mengelilingi pintu supaya ayam benar-benar keluar dari lubang.
  g.add(
    mesh(new THREE.BoxGeometry(1, 5, 0.2), wall, -2.2, 2.5, 1.5), mesh(new THREE.BoxGeometry(1, 5, 0.2), wall, 2.2, 2.5, 1.5),
    mesh(new THREE.BoxGeometry(3.4, 0.6, 0.2), wall, 0, 4.9, 1.5), mesh(new THREE.BoxGeometry(5.4, 5.2, 0.2), std(0x3a221a, 1), 0, 2.6, -1.8),
    mesh(new THREE.BoxGeometry(0.2, 5.2, 3.4), wall, -2.6, 2.6, -0.1), mesh(new THREE.BoxGeometry(0.2, 5.2, 3.4), wall, 2.6, 2.6, -0.1),
    mesh(new THREE.BoxGeometry(0.22, 4.7, 0.3), trim, -1.75, 2.35, 1.6), mesh(new THREE.BoxGeometry(0.22, 4.7, 0.3), trim, 1.75, 2.35, 1.6), mesh(new THREE.BoxGeometry(3.7, 0.24, 0.3), trim, 0, 4.7, 1.6),
  );
  for (const s of [-1, 1]) {
    const roof = mesh(new THREE.BoxGeometry(3.7, 0.24, 4.6), std(0x6d4a3a, 0.9), s * 1.5, 6.1, 0);
    roof.rotation.z = -s * 0.6;
    g.add(roof);
  }
  const ramp = mesh(new THREE.BoxGeometry(2.6, 0.06, 1.6), std(0xa87c50, 0.9), 0, 0.03, 2.4);
  g.add(ramp);
  return g;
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

export function yard(): THREE.Group {
  const g = new THREE.Group();
  g.add(soil(), meadow(), litter(), solids(), fence(), coop(), laundry());
  const wall = mesh(new THREE.BoxGeometry(46, 16, 1), std(0xf0dcb4, 0.9), 0, 8, -24, false);
  g.add(wall);
  for (const x of [-12, 2, 14]) {
    g.add(mesh(new THREE.BoxGeometry(5, 5.6, 0.4), std(0x3f8f8a, 0.7), x, 9, -23.4, false), mesh(new THREE.BoxGeometry(4.2, 4.8, 0.5), std(0x4a5f66, 0.2), x, 9, -23.35, false));
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.3;
    const z = Math.sin(a) * 21;
    if (z < -10) continue;
    g.add(mesh(new THREE.IcosahedronGeometry(3 + rng() * 2.2, 2), std(pick([0x5f8f3a, 0x739f45, 0x4f7f36]), 0.95), Math.cos(a) * 24, 1.5 + rng() * 2, z, false));
  }
  return g;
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
