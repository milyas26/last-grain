import * as THREE from 'three';
import { YARD } from '@ayam/game/config';
import type { Hen } from '@ayam/game/hens';
import type { Place } from '@ayam/game/places';
import type { Simulation } from '@ayam/game/simulation';
import { FEAST_BEAT } from '../platform/tunes';
import { grassy } from './ground';

const { lerp, clamp, smoothstep } = THREE.MathUtils;

/** Detik tiap babak setelah dimakan: terjepit, dilempar, dilihat dari atas, ditelan, lalu ayamnya joget sementara daunnya turun. */
export const LOST = { cut: 0.22, dip: 1.65, toss: 2, over: 2.8, snap: 3.5, swallowed: 4.4, dance: 4.9, landed: 6.4, end: 10.4 };
/** Detik tiap babak setelah selamat: patukan yang tertahan bedug, ayamnya mengamuk, pintu kandang dibanting, mengintip, lalu pesta. */
export const WON = { stop: 0.4, rage: 1.6, door: 3.7, peek: 6, sure: 6.6, party: 7, end: 11 };

/** Perayaan juara memakai babak pesta yang sama, mulai dari saat dia celingukan. */
export const CHAMPION = { from: WON.peek, crowned: WON.party + 1.8, end: WON.party + 6, again: FEAST_BEAT * 8 };

/** Foto di kartu hasil: `pose` detik yang difoto, terjepit di paruh atau di tengah konfeti. Diambil pada detik `at`, saat gambar berpindah sudut, supaya pose fotonya tidak kelihatan di adegannya. */
export const POSE = { lost: { pose: 1.5, at: LOST.over }, won: { pose: WON.party + 2.3, at: WON.party + 2.3 } };

export const endOf = (won: boolean) => (won ? WON : LOST).end;

export interface Shot {
  eye: THREE.Vector3;
  look: THREE.Vector3;
  fov: number;
}

/** Ayam penelan boleh berputar saat kamera berpindah, supaya semua sudut kamera bebas dari pagar dan benda. */
export interface LossPlan {
  x: number;
  z: number;
  dir: number;
  side: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Seberapa jauh sebuah titik kamera menabrak pagar atau benda. 0 berarti bebas. */
export function blocked(place: Place, x: number, z: number, room = 0.5): number {
  let bad = Math.max(0, Math.abs(x) - YARD.w - 0.9) + Math.max(0, Math.abs(z) - YARD.h - 0.9);
  for (const s of place.solids) bad += Math.max(0, s.r + room - Math.hypot(x - s.x, z - s.y));
  return bad;
}

/** Titik kamera dan daun terhadap ayam: jarak ke depan, lalu ke samping. */
export const LOSS_SPOTS = [[3.3, 1.4], [3.7, 1.9], [1.7, 2.8]] as const;
export const LEAF_SPOTS = [[4.9, 1.5], [4, 1], [3.2, 0.5]] as const;

export function planLoss(place: Place, hen: Pick<Hen, 'x' | 'y' | 'dir'>): LossPlan {
  let best: LossPlan = { x: hen.x, z: hen.y, dir: hen.dir, side: 1 };
  let min = Infinity;
  for (let i = 0; i < 32; i++) {
    for (const side of [1, -1]) {
      const plan = { x: hen.x, z: hen.y, dir: wrap(hen.dir + (i / 32) * Math.PI * 2), side };
      let cost = Math.abs(wrap(plan.dir - hen.dir)) * 0.05;
      for (const [f, s] of LOSS_SPOTS) {
        const p = fromHen(plan, f, s);
        cost += blocked(place, p.x, p.z) * 10 + blocked(place, (p.x + hen.x) / 2, (p.z + hen.y) / 2) * 5;
      }
      if (cost < min) {
        min = cost;
        best = plan;
      }
    }
  }
  return best;
}

/** Tempat babak daun: tanah gundul, supaya rumput tidak menutupi kamera yang rendah. */
export function planLeaf(place: Place): LossPlan {
  let best: LossPlan = { x: 0, z: 0, dir: 0, side: 1 };
  let min = Infinity;
  for (let x = -8; x <= 8; x++) {
    for (let z = -5; z <= 5; z++) {
      for (let i = 0; i < 16; i++) {
        const plan = { x, z, dir: (i / 16) * Math.PI * 2, side: 1 };
        let cost = blocked(place, x, z, 1.3) * 10;
        for (const [f, s] of LEAF_SPOTS) {
          const p = fromHen(plan, f, s);
          cost += blocked(place, p.x, p.z, 1) * 10 + grassy(place.name, p.x, p.z) * 3;
        }
        if (cost < min) {
          min = cost;
          best = plan;
        }
      }
    }
  }
  return best;
}

export function fromHen(p: LossPlan, forward: number, side: number, y = 0, out = new THREE.Vector3()): THREE.Vector3 {
  const c = Math.cos(p.dir);
  const s = Math.sin(p.dir);
  return out.set(p.x + c * forward - s * side * p.side, y, p.z + s * forward + c * side * p.side);
}

/** Tempat pesta: lapang, dekat pemain, dan kamera bisa mengitarinya. */
export function planWin(sim: Simulation): { x: number; z: number } {
  const { place } = sim;
  let best = { x: 0, z: 0 };
  let min = Infinity;
  for (let x = -8; x <= 8; x++) {
    for (let z = -5; z <= 5; z++) {
      let cost = Math.hypot(x - sim.player.x, z - sim.player.y) * 0.1 + blocked(place, x, z) * 20 + grassy(place.name, x, z + 1.2) * 2;
      for (const az of [-0.5, 0, 0.5]) {
        for (const far of [1.2, 2.2, 3.2]) cost += blocked(place, x + Math.sin(az) * far, z + Math.cos(az) * far, 1) * 20;
      }
      for (const c of sim.covers.list) cost += Math.max(0, c.r + 1.3 - Math.hypot(x - c.x, z - c.y)) * 3;
      for (let i = 0; i < sim.crumbs.x.length; i++) {
        if (!sim.crumbs.eaten[i] && Math.hypot(sim.crumbs.x[i] - x, sim.crumbs.y[i] - z) < 1) cost += 0.25;
      }
      if (cost < min) {
        min = cost;
        best = { x, z };
      }
    }
  }
  return best;
}

/** `bite` ujung paruh, `hero` butir pemain, `top` titik lepas saat dilempar. */
export function lossShot(t: number, p: LossPlan, bite: THREE.Vector3, hero: THREE.Vector3, top: THREE.Vector3, leaf: THREE.Vector3, narrow: boolean, out: Shot): void {
  const { eye, look } = out;
  if (t < LOST.toss) {
    // Muka panik dari dekat, kamera merapat pelan.
    const near = lerp(1, 0.72, smoothstep(t, LOST.cut, LOST.toss));
    fromHen(p, 1.45 * near, 1.05 * near, 0, eye).sub(look.set(p.x, 0, p.z)).add(bite);
    eye.y = bite.y - 0.12;
    look.copy(bite);
    look.y += 0.03;
    out.fov = 46;
  } else if (t < LOST.over) {
    // Dari bawah, terlempar ke langit.
    fromHen(p, 3.7, 1.9, 2.5, eye);
    look.lerpVectors(bite, hero, 0.6);
    out.fov = 46;
  } else if (t < LOST.snap) {
    // Dari atas, jatuh ke paruh yang menganga.
    fromHen(p, 0.3, 0.1, 0, eye).sub(look.set(p.x, 0, p.z)).add(look.lerpVectors(top, bite, 0.7));
    eye.y = top.y + 4.7;
    look.copy(bite);
    out.fov = 44;
  } else if (t < LOST.dance) {
    // Leher dari samping, gumpalannya kelihatan turun.
    const near = lerp(1, 0.9, smoothstep(t, LOST.snap, LOST.dance));
    fromHen(p, 1.7, 2.8 * near, 3.9, eye);
    fromHen(p, 0.95, 0, 4.1, look);
    out.fov = 50;
  } else {
    // Dari tanah: daunnya mendarat, lalu kamera mendekat dan berayun menonton ayamnya joget.
    const k = smoothstep(t, LOST.dance, LOST.landed + 0.6);
    const sway = Math.sin((t - LOST.dance) * 0.9) * k;
    fromHen(p, lerp(4.9, 4.25, k), lerp(1.5, 1, k) + sway * 0.45, lerp(0.3, 0.55, k), eye);
    fromHen(p, lerp(1.5, 0.3, k), lerp(0.25, 0, k), lerp(1.3 + leaf.y * 0.15, 2.35, k), look);
    out.fov = lerp(70, narrow ? 66 : 80, k);
  }
}

/** Tempat pemain dan kawan menonton matahari tenggelam. */
export const SUNSET = { x: 2.4, z: 0.5 };

export function winShot(t: number, stage: { x: number; z: number }, coopX: number, lift: number, narrow: boolean, out: Shot): void {
  const { eye, look } = out;
  if (t < WON.rage) {
    // Dari tanah di belakang pemain: paruh menganga berhenti tepat di atasnya.
    const near = lerp(1, 0.8, smoothstep(t, 0, WON.rage));
    eye.set(SUNSET.x + 2.1 * near, 0.55, SUNSET.z + 2 * near);
    look.set(SUNSET.x - 0.5, narrow ? 1.25 : 1.1, SUNSET.z - 0.2);
    out.fov = 52;
  } else if (t < WON.door) {
    // Rendah dari depan, merapat pelan ke ayam yang mengentak-entak.
    const near = lerp(1, 0.86, smoothstep(t, WON.rage, WON.door));
    eye.set(SUNSET.x - 3.15 + (narrow ? 6.6 : 5.6) * near, 0.75, SUNSET.z + 2.6 * near);
    look.set(SUNSET.x - 2.6, narrow ? 2.9 : 3.15, SUNSET.z - 0.25);
    out.fov = narrow ? 54 : 66;
  } else if (t < WON.peek) {
    const k = smoothstep(t, WON.door, WON.peek);
    eye.set(coopX + 0.9, 1.5, -YARD.h + lerp(5.1, 4.5, k) + (narrow ? 0.6 : 0));
    look.set(coopX, 2.35, -YARD.h - 0.7);
    out.fov = 52;
  } else if (t < WON.party) {
    const near = lerp(1.35, 1.05, smoothstep(t, WON.peek, WON.party));
    eye.set(stage.x + 0.2, 0.42, stage.z + near);
    look.set(stage.x, 0.2, stage.z);
    out.fov = 42;
  } else {
    const a = t - WON.party;
    const az = Math.sin(a * 0.35) * 0.5;
    const far = lerp(1.7, narrow ? 2.7 : 2.05, smoothstep(a, 0, 1.8));
    eye.set(stage.x + Math.sin(az) * far, lerp(0.35, 0.8, smoothstep(a, 0, 2.5)), stage.z + Math.cos(az) * far);
    look.set(stage.x, 0.3 + lift * 0.5, stage.z);
    out.fov = 52;
  }
}

/** Jarak titik di tanah ke garis pandang kamera, untuk menyingkirkan benda yang menghalangi. */
export function offLine(x: number, z: number, a: THREE.Vector3, b: THREE.Vector3): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const k = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(x - a.x - dx * k, z - a.z - dz * k);
}

export const PARTY = [0xf5aa24, 0xb93224, 0x3f9a7c, 0xfff6e2, 0xffc527];

/** Serpihan melayang: konfeti saat selamat, bulu ayam saat ditelan. Letaknya fungsi umur, jadi adegan boleh dilompati. */
export class Flakes {
  readonly mesh: THREE.InstancedMesh;
  private readonly seeds: { v: THREE.Vector3; spin: number; size: number }[] = [];
  private readonly o = new THREE.Object3D();

  constructor(private readonly n: number) {
    this.mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 8).scale(1, 0.45, 1), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.7 }), n);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const out = Math.random();
      this.seeds.push({ v: new THREE.Vector3(Math.cos(a) * out, 0.35 + Math.random() * 0.65, Math.sin(a) * out), spin: 2 + Math.random() * 5, size: 0.6 + Math.random() * 0.6 });
    }
    this.paint(PARTY);
  }

  paint(tints: readonly number[]): void {
    const c = new THREE.Color();
    for (let i = 0; i < this.n; i++) this.mesh.setColorAt(i, c.set(tints[i % tints.length]));
    this.mesh.instanceColor!.needsUpdate = true;
  }

  /** `age` detik sejak meletus di `x, y, z`. */
  draw(age: number, x: number, y: number, z: number, wide: number, high: number, size: number): void {
    this.mesh.visible = age > 0 && age < 7;
    if (!this.mesh.visible) return;
    const go = 1 - Math.exp(-age * 2.6);
    const { o } = this;
    this.seeds.forEach((s, i) => {
      const sway = Math.sin(age * 2 + i) * 0.12;
      const top = y + s.v.y * high * go;
      o.position.set(x + s.v.x * wide * go + sway, Math.max(0.03, top - age * age * 0.12 - age * 0.22 * s.size), z + s.v.z * wide * go + sway * 0.6);
      const still = o.position.y <= 0.03;
      o.rotation.set(still ? -Math.PI / 2 : age * s.spin, still ? 0 : age * s.spin * 0.7, i);
      o.scale.setScalar(size * s.size);
      o.updateMatrix();
      this.mesh.setMatrixAt(i, o.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Bulatan cahaya lembut untuk kunang-kunang dan matahari. */
function glow(core: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(core, 'rgba(255,255,255,1)');
  r.addColorStop(core + 0.04, 'rgba(255,255,255,.4)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export class Dusk {
  readonly root = new THREE.Group();
  private readonly sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(0.42), color: 0xffd98a, fog: false, depthWrite: false }));
  private readonly flies: THREE.Points;
  private readonly n = 34;

  constructor() {
    this.sun.scale.setScalar(26);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 3), 3));
    this.flies = new THREE.Points(geo, new THREE.PointsMaterial({ map: glow(0.12), color: 0xffe07a, size: 0.13, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.flies.frustumCulled = false;
    this.root.add(this.sun, this.flies);
    this.root.visible = false;
  }

  draw(t: number, stage: { x: number; z: number }): void {
    this.sun.visible = t < WON.door;
    this.sun.position.set(-56, lerp(19, 8, smoothstep(t, 0, WON.door + 0.4)), -6);
    this.flies.visible = t > WON.party;
    (this.flies.material as THREE.PointsMaterial).opacity = smoothstep(t, WON.party + 0.6, WON.party + 3);
    const p = this.flies.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < this.n; i++) {
      const a = i * 2.4 + t * 0.1 * (i % 2 ? 1 : -1);
      const r = 0.9 + (i % 9) * 0.42;
      p.setXYZ(i, stage.x + Math.cos(a) * r, 0.35 + ((i * 0.37) % 1.9) + Math.sin(t * 0.9 + i) * 0.16, stage.z - 0.6 + Math.sin(a) * r);
    }
    p.needsUpdate = true;
  }
}
