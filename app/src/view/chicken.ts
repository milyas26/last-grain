import * as THREE from 'three';
import type { Dance } from './dance';
import { fuse } from './fuse';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '@ayam/game/rng';
import { canvasTexture, mesh, std } from './models';
import { edge } from './glow';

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
  /** Paruh menganga, 0 sampai 1. */
  gape: number;
  dance: Dance | null;
}

interface Plume {
  hackle: number;
  breast: number;
  back: number;
  wing: number;
  flight: number;
  tail: number;
  fluff: number;
  leg: number;
  lobe: number;
}

const PLUMES: Plume[] = [
  // Leghorn putih
  { hackle: 0xf6ecd6, breast: 0xf3ecdf, back: 0xf0e7d6, wing: 0xeee4d1, flight: 0xe6dac4, tail: 0xf0e7d8, fluff: 0xe8decb, leg: 0xe2b04a, lobe: 0xf2ece2 },
  // Ayam merah petelur
  { hackle: 0xc87836, breast: 0xb8693a, back: 0x93481f, wing: 0x98491f, flight: 0x703319, tail: 0x3d2117, fluff: 0xb97a4c, leg: 0xd9ab58, lobe: 0xc23a2c },
  // Hitam berkilau, leher tembaga
  { hackle: 0x7a4220, breast: 0x343036, back: 0x2b2a30, wing: 0x28292f, flight: 0x202329, tail: 0x1b2225, fluff: 0x3c383c, leg: 0x6d6a63, lobe: 0xc23a2c },
  // Kampung cokelat muda
  { hackle: 0xd99b4a, breast: 0xcf9b66, back: 0xa8733f, wing: 0xa06a38, flight: 0x74492a, tail: 0x3a2a22, fluff: 0xd3ab7c, leg: 0xcfae6a, lobe: 0xc23a2c },
];
const JAGO: Plume = { hackle: 0xd9822b, breast: 0x1f2322, back: 0x8f2f17, wing: 0x7c2a16, flight: 0x183b38, tail: 0x12302e, fluff: 0x2a2826, leg: 0xd8b04e, lobe: 0xc23a2c };

const X = new THREE.Vector3(1, 0, 0);
/** Pose di `HenPose` menganggap ujung paruh sejauh ini dari tengah kepala. */
const REACH = 0.93;
const BEAK = 0.72;
/** Tengah paruh, tempat makanan terjepit. */
export const BITE = new THREE.Vector3(0, -0.07, 0.6);

const BODY_Y = 2.25;
const HIP = new THREE.Vector3(0.36, 1.78, 0.02);
const TIBIA = 0.92;
const SHANK = 0.92;
const ANKLE = 0.1;
/** Jarak telapak maju dan mundur dari pinggul. Telapak diam di tanah selama menapak. */
const STEP = 0.56;

/** Bulu dengan batang dan serat, gelap di pangkal supaya susunannya berkedalaman. */
const barbs = canvasTexture(128, 256, (g) => {
  const shade = g.createLinearGradient(0, 256, 0, 0);
  shade.addColorStop(0, '#a9a39c');
  shade.addColorStop(0.45, '#e4e1dc');
  shade.addColorStop(0.86, '#ffffff');
  shade.addColorStop(1, '#efece8');
  g.fillStyle = shade;
  g.fillRect(0, 0, 128, 256);
  g.lineWidth = 1.3;
  for (let y = -60; y < 270; y += 5) {
    g.strokeStyle = y % 15 ? 'rgba(70,58,48,.12)' : 'rgba(255,255,255,.35)';
    g.beginPath();
    g.moveTo(0, y - 34);
    g.quadraticCurveTo(36, y - 6, 64, y + 22);
    g.quadraticCurveTo(92, y - 6, 128, y - 34);
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,250,240,.75)';
  g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(64, 256);
  g.lineTo(64, 24);
  g.stroke();
});

/** Sisik melintang di kaki. */
const scales = canvasTexture(64, 256, (g) => {
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 256);
  for (let y = 0; y < 256; y += 16) {
    const s = g.createLinearGradient(0, y, 0, y + 16);
    s.addColorStop(0, 'rgba(70,45,20,.55)');
    s.addColorStop(0.3, 'rgba(70,45,20,.06)');
    s.addColorStop(1, 'rgba(70,45,20,.14)');
    g.fillStyle = s;
    g.fillRect(0, y, 64, 16);
  }
  g.fillStyle = 'rgba(70,45,20,.25)';
  g.fillRect(0, 0, 2, 256);
  g.fillRect(31, 0, 2, 256);
});

/** Helai bulu sepanjang +Z, muka ke +Y, pangkal di titik nol. `cuts` letak potongannya, `point` 0 membulat, 1 meruncing. */
function featherGeometry(point: number, bend: number, cuts: readonly number[]): THREE.BufferGeometry {
  const rows = cuts.length - 1;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rows; i++) {
    const t = cuts[i];
    const round = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.55) / 0.45) ** 2)) * Math.min(1, 0.5 + t * 1.4);
    const sharp = Math.min(1, 0.6 + t) * (1 - t) ** 0.55;
    const w = 0.5 * (round * (1 - point) + sharp * point);
    for (const s of [-1, 0, 1]) {
      pos.push(s * w, bend * t * (1 - t) * 4 - Math.abs(s) * w * 0.28, t);
      uv.push(0.5 + s * 0.5, t);
    }
    if (i === rows) continue;
    const a = i * 3;
    index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const COVERT = featherGeometry(0, 0.07, [0, 0.5, 0.84, 1]);
const HACKLE = featherGeometry(1, 0.05, [0, 0.36, 0.74, 1]);
const QUILL = featherGeometry(0.12, 0.06, [0, 0.2, 0.4, 0.6, 0.8, 1]);

/** Penampang badan dari dada ke pangkal ekor: z, setengah lebar, atas, bawah. */
const HULL = [
  [1.3, 0.04, 0.32, 0.18],
  [1.2, 0.4, 0.62, -0.28],
  [0.92, 0.72, 0.92, -0.66],
  [0.45, 0.93, 0.98, -0.95],
  [-0.1, 0.99, 0.86, -1.0],
  [-0.62, 0.9, 0.82, -0.84],
  [-1.05, 0.68, 0.93, -0.5],
  [-1.42, 0.38, 1.06, 0.12],
  [-1.6, 0.05, 1.05, 0.8],
];

function hull(u: number, a: number, out: THREE.Vector3): THREE.Vector3 {
  const f = THREE.MathUtils.clamp(u, 0, 0.9999) * (HULL.length - 1);
  const i = Math.floor(f);
  const t = f - i;
  const at = (k: number, c: number) => HULL[THREE.MathUtils.clamp(k, 0, HULL.length - 1)][c];
  const c = (n: number) => {
    const [p0, p1, p2, p3] = [at(i - 1, n), at(i, n), at(i + 1, n), at(i + 2, n)];
    return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  };
  const top = c(2);
  const low = c(3);
  // a = 0 di punggung, PI di perut.
  return out.set(Math.sin(a) * Math.max(0.01, c(1)), (top + low) / 2 + (Math.cos(a) * (top - low)) / 2, c(0));
}

function trunkGeometry(): THREE.BufferGeometry {
  const nu = 28;
  const na = 24;
  const pos: number[] = [];
  const index: number[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i <= nu; i++) {
    for (let j = 0; j <= na; j++) {
      hull(i / nu, (j / na) * Math.PI * 2, v);
      pos.push(v.x, v.y, v.z);
      if (i === nu || j === na) continue;
      const a = i * (na + 1) + j;
      index.push(a, a + 1, a + na + 1, a + 1, a + na + 2, a + na + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Kumpulan helai yang nanti menjadi satu panggilan gambar. */
class Coat {
  private readonly m: THREE.Matrix4[] = [];
  private readonly c: THREE.Color[] = [];
  private readonly x = new THREE.Vector3();
  private readonly y = new THREE.Vector3();
  private readonly z = new THREE.Vector3();

  constructor(private readonly rng: () => number) {}

  /** Satu helai di `at`, mengarah ke `along`, muka ke `up`, ujung terangkat `lift` radian. */
  add(at: THREE.Vector3, along: THREE.Vector3, up: THREE.Vector3, long: number, wide: number, lift: number, color: THREE.Color): void {
    this.y.copy(up).normalize();
    this.z.copy(along).addScaledVector(this.y, -along.dot(this.y)).normalize();
    this.z.multiplyScalar(Math.cos(lift)).addScaledVector(this.y, Math.sin(lift)).normalize();
    this.x.crossVectors(this.y, this.z).normalize();
    this.y.crossVectors(this.z, this.x);
    const k = 0.9 + this.rng() * 0.2;
    this.m.push(new THREE.Matrix4().makeBasis(this.x.multiplyScalar(wide * k), this.y.multiplyScalar(long), this.z.multiplyScalar(long * k)).setPosition(at));
    this.c.push(color.clone().offsetHSL((this.rng() - 0.5) * 0.012, (this.rng() - 0.5) * 0.06, (this.rng() - 0.5) * 0.05));
  }

  build(geo: THREE.BufferGeometry, mat: THREE.Material, shadow = false): THREE.InstancedMesh {
    const out = new THREE.InstancedMesh(geo, mat, this.m.length);
    this.m.forEach((m, i) => out.setMatrixAt(i, m));
    this.c.forEach((c, i) => out.setColorAt(i, c));
    out.castShadow = shadow;
    out.receiveShadow = true;
    out.frustumCulled = false;
    return out;
  }
}

/** Jengger tunggal pipih bergerigi. */
function combGeometry(big: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0.3, 0.12);
  const teeth = [[0.24, 0.3], [0.12, 0.42], [-0.02, 0.47], [-0.16, 0.42], [-0.3, 0.32]];
  s.quadraticCurveTo(0.32, 0.22, 0.27, 0.12 + (teeth[0][1] - 0.12) * big);
  teeth.forEach(([x, y], i) => {
    if (i) s.quadraticCurveTo(x + 0.035, 0.14 + (y - 0.12) * big * 0.75, x + 0.02, 0.12 + (y - 0.12) * big);
    s.quadraticCurveTo(x - 0.03, 0.13 + (y - 0.12) * big, x - 0.065, 0.12 + (y - 0.12) * big * 0.5);
  });
  s.quadraticCurveTo(-0.42, 0.14, -0.3, 0.04);
  s.lineTo(0.3, 0.12);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.02, bevelSegments: 3, curveSegments: 6 });
  // Bidang bentuk XY menjadi ZY: hidung ke +Z.
  g.translate(0, 0, -0.015).rotateY(-Math.PI / 2);
  return g;
}

/** Paruh melengkung dengan ujung menunduk. */
function beakGeometry(len: number, high: number, hook: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(0.012, 1, 1, 14, 8).translate(0, 0.5, 0).rotateX(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp(p.getZ(i), 0, 1);
    const full = (1 - t ** 1.7) / Math.max(0.05, 1 - t);
    p.setXYZ(i, p.getX(i) * 0.125 * full, p.getY(i) * high * full - hook * t * t, t * len);
  }
  g.computeVertexNormals();
  return g;
}

const ball = new THREE.SphereGeometry(1, 16, 11);
const comb = std(0xc4251f, 0.55);
const face = std(0xc8443a, 0.75);
const horn = std(0xd9a04a, 0.42);
const claw = std(0x6b5237, 0.5);
const iris = std(0xd97a1c, 0.25);
const pupil = std(0x0c0b0b, 0.08);

/**
 * Tembus pandang dengan menyaring piksel, bukan mencampur warna: bulu yang bertumpuk memakai saringan
 * yang sama, jadi badan setebal apa pun tetap tembus.
 */
function sift(m: THREE.Material, left: { value: number }): void {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.sieve = left;
    edge(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform float sieve;
float sift2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
void main() {
  if (sift2(0.5 * gl_FragCoord.xy) * 0.25 + sift2(gl_FragCoord.xy) >= sieve) discard;`);
  };
}

const RINGS = 12;
const SIDES = 14;

/** Ayam raksasa dilihat dari tanah: kaki setinggi pohon kecil, kepala turun naik di ujung leher. */
export class Chicken {
  readonly root = new THREE.Group();
  readonly head = new THREE.Group();
  /** Besar badannya. Pose dan `headAt` tetap memakai ukuran model. */
  size = 1;
  readonly headAt = new THREE.Vector3(0, 4.1, 1.35);
  /** Letak gumpalan yang sedang ditelan: 1 di kepala, 0 di bahu, 9 tidak ada. */
  lump = 9;
  private readonly body = new THREE.Group();
  private readonly tail = new THREE.Group();
  private squat = 0;
  private readonly raise = [0, 0];
  private readonly neck: THREE.Mesh;
  private readonly hackles: THREE.InstancedMesh;
  private readonly hackleAt: { s: number; a: number; long: number; wide: number }[] = [];
  private readonly legs: { tibia: THREE.Group; shank: THREE.Group; foot: THREE.Group; toes: THREE.Group[]; side: number }[] = [];
  private readonly wings: THREE.Group[] = [];
  private readonly lids: THREE.Mesh[] = [];
  private readonly jaw: THREE.Group;
  /** Bagian badan yang terlihat, 0 sampai 1. */
  private readonly left = { value: 1 };
  private stride = 0;
  private down = 0;
  private flap = 0;
  private spread = 0;
  /** Kepala ayam berpindah dengan sentakan, lalu diam. */
  private nextGlance = 0;
  private readonly glance = new THREE.Vector2();
  private readonly glanceTo = new THREE.Vector2();
  private readonly v = new THREE.Vector3();
  private readonly p = [0, 1, 2, 3].map(() => new THREE.Vector3());
  private readonly at = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly nor = new THREE.Vector3();
  private readonly out = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();

  constructor(id: number, private readonly rooster: boolean) {
    const c = rooster ? JAGO : PLUMES[id % PLUMES.length];
    const rng = createRng(900 + id * 17 + (rooster ? 5 : 0));
    const skin = std(c.back, 0.95);
    const under = std(c.hackle, 0.95);
    const soft = std(0xffffff, 0.82, { map: barbs, side: THREE.DoubleSide });
    // Bulu ekor dan sayap lebih licin, jadi kilaunya terlihat pada ayam gelap.
    const slick = std(0xffffff, 0.48, { map: barbs, side: THREE.DoubleSide });

    const trunk = mesh(trunkGeometry(), skin);
    trunk.receiveShadow = true;
    this.body.add(trunk, this.plumage(c, rng, soft));
    for (const s of [-1, 1]) this.body.add(this.wing(s, c, rng, soft, slick));
    this.buildTail(c, rng, slick);
    this.body.add(this.tail);
    this.body.position.y = BODY_Y;

    const neckGeo = new THREE.BufferGeometry();
    neckGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((RINGS + 1) * (SIDES + 1) * 3), 3));
    neckGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((RINGS + 1) * (SIDES + 1) * 3), 3));
    const index: number[] = [];
    for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) {
      const a = i * (SIDES + 1) + j;
      index.push(a, a + SIDES + 1, a + 1, a + 1, a + SIDES + 1, a + SIDES + 2);
    }
    neckGeo.setIndex(index);
    this.neck = mesh(neckGeo, under);
    this.neck.frustumCulled = false;

    const tint = new THREE.Color();
    const rows = 13;
    for (let r = 0; r < rows; r++) {
      const s = 0.02 + (r / (rows - 1)) * 0.93;
      const n = Math.round(15 - s * 5);
      for (let i = 0; i < n; i++) this.hackleAt.push({ s, a: ((i + (r % 2) / 2 + rng() * 0.3) / n) * Math.PI * 2, long: (rooster ? 0.72 : 0.5) * (1.15 - s * 0.6), wide: 0.25 - s * 0.08 });
    }
    this.hackles = new THREE.InstancedMesh(HACKLE, soft, this.hackleAt.length);
    this.hackleAt.forEach((h, i) => {
      tint.set(c.hackle).lerp(this.v3color(c.breast), Math.max(0, 0.45 - h.s * 1.6));
      this.hackles.setColorAt(i, tint.offsetHSL((rng() - 0.5) * 0.015, 0, (rng() - 0.5) * 0.07));
    });
    this.hackles.receiveShadow = true;
    this.hackles.frustumCulled = false;

    this.jaw = this.buildHead(c, rng, soft, under);
    for (const s of [-1, 1]) this.buildLeg(s, c, rng, soft, skin);
    this.slim(this.head);
    this.root.add(this.body, this.neck, this.hackles, this.head);
    // Kaki tetap utuh supaya pemain tahu ayamnya berdiri di mana.
    const own = new Map<THREE.Material, THREE.Material>();
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.material === claw || o.material.map === scales) return;
      const shared: THREE.Material = o.material;
      if (!own.has(shared)) {
        const mine = shared.clone();
        sift(mine, this.left);
        own.set(shared, mine);
      }
      o.material = own.get(shared)!;
    });
  }

  /** Gabungkan bagian kepala yang tidak bergerak sendiri: yang kusam jadi satu, yang mengilap jadi satu. */
  private slim(head: THREE.Group): void {
    const lots: THREE.Mesh[][] = [[], []];
    head.updateMatrixWorld(true);
    const home = head.matrixWorld.clone().invert();
    for (const o of head.children.flatMap((c) => (c instanceof THREE.Mesh ? [c] : c === this.jaw ? [] : c.children))) {
      if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || this.lids.includes(o)) continue;
      const flat = new THREE.Mesh(o.geometry, o.material);
      this.m.multiplyMatrices(home, o.matrixWorld).decompose(flat.position, flat.quaternion, flat.scale);
      flat.castShadow = o.castShadow;
      lots[o.material.roughness < 0.5 ? 1 : 0].push(flat);
    }
    const gone: THREE.Object3D[] = [];
    head.traverse((o) => void (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh) && !this.lids.includes(o) && o.parent !== this.jaw && gone.push(o)));
    for (const o of gone) o.removeFromParent();
    head.add(fuse(lots[0], std(0xffffff, 0.75)), fuse(lots[1], std(0xffffff, 0.25)));
  }

  private v3color(hex: number): THREE.Color {
    return new THREE.Color(hex);
  }

  /** Bulu penutup badan, tersusun seperti genting dari dada ke ekor. */
  private plumage(c: Plume, rng: () => number, mat: THREE.Material): THREE.InstancedMesh {
    const coat = new Coat(rng);
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    const r = new THREE.Vector3();
    const n = new THREE.Vector3();
    const along = new THREE.Vector3();
    const color = new THREE.Color();
    const [breast, back, fluff, hackle] = [c.breast, c.back, c.fluff, c.hackle].map((h) => new THREE.Color(h));
    const rows = 21;
    for (let i = 0; i < rows; i++) {
      const u = 0.012 + (i / (rows - 1)) * 0.918;
      const count = Math.round(9 + 23 * Math.sin(Math.PI * Math.min(1, u * 1.05)) ** 0.7);
      for (let j = 0; j < count; j++) {
        const a = ((j + (i % 2) / 2 + (rng() - 0.5) * 0.35) / count) * Math.PI * 2;
        hull(u, a, p);
        hull(u + 0.02, a, q);
        hull(u, a + 0.05, r);
        along.subVectors(q, p);
        n.crossVectors(along, r.sub(p)).normalize();
        if (n.x * p.x + n.y * (p.y - 0.05) < 0) n.negate();
        const low = (1 - Math.cos(a)) / 2;
        // Rusuk jatuh ke bawah belakang, perut belakang mengembang.
        along.normalize();
        // Di ujung dada semua bulu turun ke bawah, bukan memancar dari satu titik.
        along.y -= 0.35 * Math.sin(low * Math.PI) + 2.2 * (1 - THREE.MathUtils.smoothstep(u, 0.02, 0.3));
        const puff = THREE.MathUtils.smoothstep(u, 0.55, 0.8) * THREE.MathUtils.smoothstep(low, 0.45, 0.8);
        color.copy(back).lerp(breast, THREE.MathUtils.smoothstep(low + (0.5 - u) * 0.9, 0.35, 0.75)).lerp(fluff, puff);
        // Bulu pelana jago emas seperti lehernya.
        if (this.rooster && u > 0.6 && low < 0.45) color.lerp(hackle, 0.75);
        const size = 0.34 + 0.14 * u + puff * 0.1;
        p.addScaledVector(n, -0.015);
        coat.add(p, along, n, size, size * 0.86, 0.1 + puff * 0.22 + rng() * 0.05, color);
      }
    }
    return coat.build(COVERT, mat);
  }

  /** Sayap terlipat: penutup kecil di bahu, lalu dua lapis bulu panjang ke belakang. */
  private wing(s: number, c: Plume, rng: () => number, soft: THREE.Material, slick: THREE.Material): THREE.Group {
    const g = new THREE.Group();
    const small = new Coat(rng);
    const long = new Coat(rng);
    const at = new THREE.Vector3();
    const along = new THREE.Vector3();
    const up = new THREE.Vector3();
    const color = new THREE.Color();
    const cover = new THREE.Color(c.wing);
    const flight = new THREE.Color(c.flight);
    // Titik nol di bahu. Sayap membujur ke -Z dan sedikit turun.
    for (let layer = 0; layer < 2; layer++) {
      const n = layer ? 9 : 8;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        at.set(s * (0.13 - t * 0.02 + layer * 0.035), 0.2 - t * 0.72, -0.28 - t * 0.1 + layer * 0.16);
        along.set(-s * 0.16, -0.16 + t * 0.2, -1);
        up.set(s, 0.24 - t * 0.35, 0.05);
        long.add(at, along, up, (layer ? 0.88 : 1.36) - t * 0.18, 0.27, 0.015, layer ? color.copy(cover).lerp(flight, 0.45) : flight);
      }
    }
    for (let r = 0; r < 7; r++) {
      const n = 5 + Math.min(2, r);
      for (let i = 0; i < n; i++) {
        const t = (i + (r % 2) * 0.5) / n;
        at.set(s * (0.1 + Math.min(r, 2) * 0.045 - Math.abs(t - 0.45) * 0.16), 0.26 - t * 0.82, 0.36 - r * 0.125 - Math.abs(t - 0.4) * 0.2);
        along.set(-s * 0.08, -0.22 + t * 0.12, -1);
        up.set(s, 0.35 - t * 0.7, 0.1);
        small.add(at, along, up, 0.36 + r * 0.02, 0.27, 0.05, cover);
      }
    }
    const pad = mesh(ball, soft, s * 0.02, -0.12, -0.2);
    pad.material = std(c.back, 0.95);
    pad.scale.set(0.1, 0.34, 0.4);
    g.add(pad, long.build(QUILL, slick, true), small.build(COVERT, soft));
    g.position.set(s * 0.86, 0.38, 0.42);
    this.wings.push(g);
    return g;
  }

  private buildTail(c: Plume, rng: () => number, mat: THREE.Material): void {
    const coat = new Coat(rng);
    const at = new THREE.Vector3();
    const along = new THREE.Vector3();
    const up = new THREE.Vector3();
    const color = new THREE.Color(c.tail);
    // Dua sisi yang bertemu di atas seperti atap, khas ekor ayam.
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
      const t = i / 6;
      at.set(s * (0.05 + t * 0.1), 0.05 - t * 0.3, 0.12);
      along.set(s * (0.05 + t * 0.32), 1.0 - t * 0.75, -1);
      up.set(s, 0.35 + t * 0.3, 0.35);
      coat.add(at, along, up, 1.12 - t * 0.22, 0.34, 0, color);
      if (i % 2 === 0) {
        at.x += s * 0.05;
        coat.add(at, along, up, 0.66, 0.32, 0.06, color.clone().lerp(new THREE.Color(c.back), 0.5));
      }
    }
    this.tail.add(coat.build(QUILL, mat, true));
    if (this.rooster) {
      const long = [-1, 1].flatMap((s) => [0, 1, 2, 3, 4, 5].map((i) => this.sickle(s, i, c.tail, mat as THREE.MeshStandardMaterial)));
      this.tail.add(mesh(mergeGeometries(long.map((o) => o.geometry)), long[0].material as THREE.Material));
    }
    this.tail.position.set(0, 0.92, -1.36);
  }

  /** Bulu ekor jago yang panjang melengkung. */
  private sickle(s: number, i: number, tint: number, mat: THREE.MeshStandardMaterial): THREE.Mesh {
    const k = 1 - i * 0.13;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.03, -0.05 - i * 0.05, 0.15),
      new THREE.Vector3(s * (0.1 + i * 0.05), 0.95 * k, -0.35),
      new THREE.Vector3(s * (0.16 + i * 0.07), 1.3 * k, -1.05 * k),
      new THREE.Vector3(s * (0.22 + i * 0.08), 0.85 * k, -1.75 * k),
      new THREE.Vector3(s * (0.26 + i * 0.09), 0.05, -2.0 * k),
    ]);
    const n = 18;
    const pos: number[] = [];
    const uv: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    const c = new THREE.Color(tint).offsetHSL(0, 0, i * 0.01);
    for (let r = 0; r <= n; r++) {
      const t = r / n;
      const p = curve.getPoint(t);
      const d = curve.getTangent(t);
      const w = 0.15 * Math.min(1, 0.35 + t * 2) * (1 - t ** 5);
      // Lebar bulu searah lengkungnya, jadi terlihat penuh dari samping.
      const wide = new THREE.Vector3(0, d.z, -d.y).normalize();
      for (const e of [-1, 0, 1]) {
        pos.push(p.x + (e ? 0 : s * 0.035), p.y + wide.y * w * e, p.z + wide.z * w * e);
        uv.push(0.5 + e * 0.5, 0.2 + t * 0.8);
        color.push(c.r, c.g, c.b);
      }
      if (r === n) continue;
      const a = r * 3;
      index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const own = mat.clone();
    own.vertexColors = true;
    return mesh(g, own);
  }

  private buildHead(c: Plume, rng: () => number, soft: THREE.Material, under: THREE.Material): THREE.Group {
    const big = this.rooster ? 1.55 : 1;
    const skull = mesh(ball, under, 0, 0, -0.02);
    skull.scale.set(0.235, 0.26, 0.33);
    // Muka gundul merah di sekitar mata.
    const bare = mesh(ball, face, 0, -0.02, 0.1);
    bare.scale.set(0.222, 0.2, 0.245);
    const top = mesh(combGeometry(big), comb, 0, 0.07, 0.06);
    this.head.add(skull, bare, top);

    const coat = new Coat(rng);
    const at = new THREE.Vector3();
    const n = new THREE.Vector3();
    const back = new THREE.Vector3(0, -0.25, -1);
    const color = new THREE.Color(c.hackle);
    for (let i = 0; i < 74; i++) {
      // Sebaran merata di tempurung, dilewati di bagian muka.
      const y = 1 - ((i + 0.5) / 74) * 2;
      const a = i * 2.39996;
      n.set(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
      if (n.z > 0.32 || (n.z > -0.15 && Math.abs(n.y) < 0.55)) continue;
      at.set(n.x * 0.232, n.y * 0.255, n.z * 0.32 - 0.02);
      coat.add(at, back, n, 0.17, 0.11, 0.08, color);
    }
    this.head.add(coat.build(COVERT, soft));

    const beak = mesh(beakGeometry(0.42, 0.1, 0.085), horn, 0, 0.0, 0.3);
    const jaw = new THREE.Group();
    jaw.position.set(0, -0.055, 0.28);
    jaw.add(mesh(beakGeometry(0.33, 0.055, 0.0), horn));
    this.head.add(beak, jaw);

    for (const s of [-1, 1]) {
      const nostril = mesh(ball, claw, s * 0.075, 0.045, 0.42, false);
      nostril.scale.set(0.012, 0.014, 0.034);
      const wattle = mesh(ball, comb, s * 0.075, -0.2 - 0.13 * big, 0.25);
      wattle.scale.set(0.035, 0.17 * big, 0.095 * Math.sqrt(big));
      wattle.rotation.z = s * 0.12;
      const lobe = mesh(ball, std(c.lobe, 0.8), s * 0.2, -0.13, -0.04);
      lobe.scale.set(0.035, 0.085, 0.06);
      // Mata di samping kepala, sedikit ke depan.
      const eye = new THREE.Group();
      eye.position.set(s * 0.192, 0.055, 0.17);
      eye.rotation.y = s * 1.22;
      const ringed = mesh(ball, face, 0, 0, -0.005, false);
      ringed.scale.set(0.088, 0.08, 0.035);
      const amber = mesh(ball, iris, 0, 0, 0.004, false);
      amber.scale.set(0.064, 0.064, 0.044);
      const dot = mesh(ball, pupil, 0, 0, 0.024, false);
      dot.scale.set(0.036, 0.036, 0.029);
      const shine = mesh(ball, std(0xffffff, 0.1), 0.014, 0.022, 0.05, false);
      shine.scale.setScalar(0.0085);
      const lid = mesh(new THREE.SphereGeometry(0.076, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), face, 0, 0, 0, false);
      lid.scale.z = 0.8;
      eye.add(ringed, amber, dot, shine, lid);
      this.lids.push(lid);
      this.head.add(nostril, wattle, lobe, eye);
    }
    return jaw;
  }

  private buildLeg(s: number, c: Plume, rng: () => number, soft: THREE.Material, skin: THREE.Material): void {
    const hide = std(c.leg, 0.62, { map: scales });
    const tibia = new THREE.Group();
    const thigh = mesh(new THREE.CylinderGeometry(0.36, 0.1, TIBIA * 0.95, 16, 5).translate(0, -TIBIA * 0.42, 0), skin);
    const coat = new Coat(rng);
    const at = new THREE.Vector3();
    const n = new THREE.Vector3();
    const down = new THREE.Vector3(0, -1, 0);
    const color = new THREE.Color(c.fluff).lerp(new THREE.Color(c.breast), 0.4);
    for (let r = 0; r < 7; r++) {
      const t = r / 6;
      const radius = 0.35 - t * 0.23;
      const count = 13 - r;
      for (let i = 0; i < count; i++) {
        const a = ((i + (r % 2) / 2) / count) * Math.PI * 2;
        n.set(Math.cos(a), 0.35, Math.sin(a));
        at.set(Math.cos(a) * radius, 0.02 - t * TIBIA * 0.8, Math.sin(a) * radius);
        coat.add(at, down, n, 0.32 - t * 0.08, 0.26 - t * 0.08, -0.12, color);
      }
    }
    tibia.add(thigh, coat.build(COVERT, soft));

    const shank = new THREE.Group();
    shank.position.y = -TIBIA;
    const hock = mesh(ball, hide);
    hock.scale.set(0.095, 0.11, 0.105);
    const bones = [hock, mesh(new THREE.CylinderGeometry(0.075, 0.072, SHANK, 12).translate(0, -SHANK / 2, 0), hide)];
    if (this.rooster) {
      const spur = mesh(beakGeometry(0.26, 0.05, -0.08), claw, -s * 0.03, -SHANK * 0.62, -0.05);
      spur.rotation.y = Math.PI + s * 0.4;
      bones.push(spur);
    }
    shank.add(fuse(bones, hide));

    const foot = new THREE.Group();
    foot.position.y = -SHANK;
    const palm = mesh(ball, hide, 0, -0.02, 0.02);
    palm.scale.set(0.105, 0.075, 0.12);
    foot.add(fuse([palm], hide));
    const toes: THREE.Group[] = [];
    // Tiga jari ke depan, satu jempol pendek ke belakang.
    for (const [a, len] of [[-0.6, 0.62], [0, 0.78], [0.6, 0.62], [Math.PI - s * 0.35, 0.34]]) {
      const toe = new THREE.Group();
      toe.rotation.set(0, a, 0, 'YXZ');
      const joints = len > 0.5 ? 3 : 2;
      const part = len / joints;
      const parts: THREE.BufferGeometry[] = [];
      for (let j = 0; j < joints; j++) {
        const r = 0.066 - j * 0.011;
        parts.push(new THREE.CylinderGeometry(r * 0.86, r, part, 10).rotateX(Math.PI / 2).translate(0, -0.035 - j * 0.004, 0.06 + part * (j + 0.5)));
        parts.push(new THREE.SphereGeometry(1, 10, 8).scale(r * 1.08, r * 1.02, r * 1.15).translate(0, -0.035, 0.06 + part * (j + 1)));
      }
      const digit = mesh(mergeGeometries(parts), hide);
      const nail = mesh(beakGeometry(0.17, 0.034, 0.05), claw, 0, -0.03, 0.07 + len, false);
      nail.scale.x = 0.3;
      toe.add(fuse([digit, nail], hide));
      foot.add(toe);
      toes.push(toe);
    }
    shank.add(foot);
    tibia.add(shank);
    this.root.add(tibia);
    this.legs.push({ tibia, shank, foot, toes, side: s });
  }

  /** Menerawang kalau badannya menutupi kamera. */
  fade(k: number): void {
    this.left.value = k;
  }

  cheer(): void {
    this.flap = 0.9;
  }

  update(dt: number, clock: number, p: HenPose): void {
    const k = 1 - Math.exp(-dt * p.snap);
    this.root.scale.setScalar(this.size);
    this.stride += (p.speed * dt * Math.PI) / (2 * STEP * this.size);
    const step = Math.sin(this.stride);
    const go = Math.min(1, p.speed / 0.8);
    this.down += (p.down - this.down) * k;
    const up = 1 - Math.min(1, Math.abs(this.down));

    // Kepala tertahan di tempat sementara badan maju, lalu menyentak ke depan. Dua kali tiap putaran langkah.
    const beat = (this.stride / Math.PI) % 1;
    const bob = beat < 0.68 ? 0.2 - (0.4 * beat) / 0.68 : -0.2 + 0.4 * THREE.MathUtils.smoothstep(beat, 0.68, 1);
    this.v.copy(p.head);
    this.headAt.lerp(this.v, k);
    if (dt > 0 && clock > this.nextGlance) {
      this.nextGlance = clock + 0.5 + Math.random() * 1.5;
      const calm = p.angry > 0.3 ? 0.25 : 1;
      this.glanceTo.set((Math.random() - 0.5) * 0.55 * calm, (Math.random() - 0.5) * 0.5 * calm);
    }
    this.glance.lerp(this.glanceTo, 1 - Math.exp(-dt * 22));

    const tilt = this.down * 0.36;
    this.body.rotation.x = tilt;
    this.body.rotation.z = -step * 0.045 * go;
    this.body.position.y = BODY_Y - Math.abs(step) * 0.05 * go + Math.sin(clock * 2.1) * 0.012;
    this.body.scale.x = 1 + Math.sin(clock * 2.1) * 0.008;
    this.tail.rotation.x = -this.down * 0.12 + Math.sin(clock * 1.3) * 0.02 + step * 0.03 * go;
    const { dance } = p;
    this.squat += ((dance?.squat ?? 0) - this.squat) * k;
    this.body.position.y -= this.squat;
    this.body.rotation.z += dance?.roll ?? 0;
    this.tail.rotation.y = dance?.wag ?? 0;

    this.head.rotation.set(this.down * 1.35 + up * 0.08, (p.look + this.glance.x) * up, this.glance.y * up, 'YXZ');
    this.head.position.copy(this.headAt);
    this.head.position.z += bob * go * up;
    // Paruh asli lebih pendek dari anggapan pose, jadi kepala maju sedikit supaya ujungnya tetap kena sasaran.
    this.dir.set(0, 0, 1).applyEuler(this.head.rotation);
    this.head.position.addScaledVector(this.dir, REACH - BEAK);
    this.bendNeck();

    this.legs.forEach((leg, i) => this.walk(leg, i, clock, p.kick, go, dance));

    this.flap = Math.max(0, this.flap - dt);
    const mad = p.angry > 0.95;
    this.spread += ((this.flap > 0 ? 1 : mad ? 0.4 : 0) - this.spread) * (1 - Math.exp(-dt * 12));
    const beatWing = this.spread * (0.45 + Math.abs(Math.sin(clock * 17)) * 0.75);
    this.wings.forEach((w, i) => {
      const s = i ? 1 : -1;
      this.raise[i] += ((dance?.wings[i] ?? 0) - this.raise[i]) * k;
      const open = Math.max(beatWing, this.raise[i] * 1.7);
      // Saat joget ujung sayapnya direntangkan ke samping, supaya terlihat dari depan.
      w.rotation.set(0, -s * (beatWing * 0.35 + this.raise[i]), s * open);
    });
    // Kedip singkat, dan kelopak turun saat marah.
    const blink = (clock + this.legs[0].side) % 3.7 < 0.11 ? 1 : 0;
    this.lids.forEach((l) => (l.rotation.x = -0.55 + Math.max(blink * 1.9, p.angry * 0.75)));
    this.jaw.rotation.x = Math.max(p.gape * 0.75, mad ? 0.12 + Math.abs(Math.sin(clock * 9)) * 0.34 : 0);
  }

  /** Kulit leher dan bulunya mengikuti lengkung S dari bahu ke tengkuk. */
  private bendNeck(): void {
    const [a, b, c, d] = this.p;
    const lean = this.body.rotation.x;
    const local = (v: THREE.Vector3, y: number, z: number) => v.set(0, y * Math.cos(lean) - z * Math.sin(lean), y * Math.sin(lean) + z * Math.cos(lean));
    local(a, 0.3, 0.62).add(this.body.position);
    d.set(0, -0.04, -0.12).applyEuler(this.head.rotation).add(this.head.position);
    const len = a.distanceTo(d);
    local(b, 0.8, 0.6).multiplyScalar(len * 0.42).add(a);
    c.set(0, -0.85, -0.42).applyEuler(this.head.rotation).multiplyScalar(len * 0.36).add(d);

    const pos = this.neck.geometry.attributes.position as THREE.BufferAttribute;
    const nor = this.neck.geometry.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i <= RINGS; i++) {
      const r = this.frame(i / RINGS);
      for (let j = 0; j <= SIDES; j++) {
        const t = (j / SIDES) * Math.PI * 2;
        this.out.copy(this.nor).multiplyScalar(Math.cos(t)).addScaledVector(this.side, Math.sin(t));
        const n = i * (SIDES + 1) + j;
        nor.setXYZ(n, this.out.x, this.out.y, this.out.z);
        this.out.multiplyScalar(r).add(this.at);
        pos.setXYZ(n, this.out.x, this.out.y, this.out.z);
      }
    }
    pos.needsUpdate = nor.needsUpdate = true;

    const e = this.m.elements;
    this.hackleAt.forEach((h, i) => {
      const r = this.frame(h.s);
      const o = this.out.copy(this.nor).multiplyScalar(Math.cos(h.a)).addScaledVector(this.side, Math.sin(h.a));
      // Helai menjuntai dari kepala ke bahu dan melebar ke luar di pangkal leher.
      const flare = 0.16 + (1 - h.s) * 0.16;
      const z = this.v.copy(this.dir).multiplyScalar(-1).addScaledVector(o, flare).normalize();
      const x = this.p5.crossVectors(o, z).normalize();
      const y = this.p6.crossVectors(z, x);
      const { long, wide } = h;
      e[0] = x.x * wide; e[1] = x.y * wide; e[2] = x.z * wide;
      e[4] = y.x * long; e[5] = y.y * long; e[6] = y.z * long;
      e[8] = z.x * long; e[9] = z.y * long; e[10] = z.z * long;
      e[12] = this.at.x + o.x * r; e[13] = this.at.y + o.y * r; e[14] = this.at.z + o.z * r;
      this.hackles.setMatrixAt(i, this.m);
    });
    this.hackles.instanceMatrix.needsUpdate = true;
  }
  private readonly p5 = new THREE.Vector3();
  private readonly p6 = new THREE.Vector3();

  /** Titik, arah, dan kerangka leher di `s`. Mengembalikan jari-jarinya. */
  private frame(s: number): number {
    const [a, b, c, d] = this.p;
    const q = 1 - s;
    this.at.set(0, 0, 0).addScaledVector(a, q * q * q).addScaledVector(b, 3 * q * q * s).addScaledVector(c, 3 * q * s * s).addScaledVector(d, s * s * s);
    this.dir.set(0, 0, 0).addScaledVector(b, 3 * q * q).addScaledVector(a, -3 * q * q).addScaledVector(c, 6 * q * s).addScaledVector(b, -6 * q * s).addScaledVector(d, 3 * s * s).addScaledVector(c, -3 * s * s).normalize();
    this.nor.crossVectors(this.dir, X).normalize();
    this.side.crossVectors(this.nor, this.dir);
    return 0.2 + 0.46 * q ** 1.9 + 0.23 * Math.exp(-(((s - this.lump) / 0.09) ** 2));
  }

  /** Telapak menapak diam saat badan lewat, lalu terangkat dengan jari menguncup. */
  private walk(leg: (typeof this.legs)[number], i: number, clock: number, kick: boolean, go: number, dance: Dance | null): void {
    const turn = ((this.stride / (Math.PI * 2) + i * 0.5) % 1 + 1) % 1;
    const swing = turn > 0.5 ? (turn - 0.5) * 2 : 0;
    let z = (turn <= 0.5 ? 1 - turn * 4 : -1 + 2 * THREE.MathUtils.smoothstep(swing, 0, 1)) * STEP * go;
    let y = Math.sin(swing * Math.PI) * 0.42 * go;
    let curl = Math.sin(swing * Math.PI) * go;
    if (kick && i === (Math.sin(clock * 2.6) > 0 ? 1 : 0)) {
      const rake = (clock * 2.7) % 1;
      z = rake < 0.35 ? THREE.MathUtils.lerp(-0.5, 0.6, rake / 0.35) : THREE.MathUtils.lerp(0.6, -0.5, (rake - 0.35) / 0.65);
      y = rake < 0.35 ? Math.sin((rake / 0.35) * Math.PI) * 0.4 : 0.03;
      curl = y;
    }
    if (dance) {
      z += dance.kick[i];
      y += dance.lift[i];
      curl = Math.min(1, dance.lift[i] * 1.6);
    }
    const hipY = HIP.y + (this.body.position.y - BODY_Y);
    leg.tibia.position.set(leg.side * HIP.x, hipY, HIP.z);
    const dy = ANKLE + y - hipY;
    const dz = z + 0.06 - HIP.z;
    const d = Math.min(Math.hypot(dy, dz), TIBIA + SHANK - 0.01);
    const aim = Math.atan2(-dz, -dy);
    const cos = (TIBIA * TIBIA + d * d - SHANK * SHANK) / (2 * TIBIA * d);
    // Lutut yang terlihat pada ayam sebenarnya tumit, jadi menekuk ke belakang.
    const open = Math.acos(THREE.MathUtils.clamp(cos, -1, 1));
    const knee = Math.acos(THREE.MathUtils.clamp((TIBIA * TIBIA + SHANK * SHANK - d * d) / (2 * TIBIA * SHANK), -1, 1));
    leg.tibia.rotation.x = aim + open;
    leg.shank.rotation.x = knee - Math.PI;
    leg.foot.rotation.x = -(leg.tibia.rotation.x + leg.shank.rotation.x) + curl * 0.7;
    leg.toes.forEach((t, j) => (t.rotation.x = curl * (j < 3 ? 0.8 : 0.5)));
  }
}
