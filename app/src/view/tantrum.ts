import { MathUtils, Vector3 } from 'three';
import { YARD } from '@ayam/game/config';
import type { Hen } from '@ayam/game/hens';
import type { Simulation } from '@ayam/game/simulation';
import type { HenPose } from './chicken';
import { SUNSET, WON } from './cinema';
import type { Dance } from './dance';

const { lerp, smoothstep, clamp } = MathUtils;

/** Letak dan arah badan ayam di satu detik adegan. */
export interface Spot {
  x: number;
  z: number;
  dir: number;
  hop: number;
}

/** Paruhnya berhenti sejengkal dari pemain. Ayamnya menghadap ke kanan. */
export const MISS = { x: SUNSET.x - 2.85, z: SUNSET.z - 0.12 };
/** Ambang pintu kandang, dari letak pintu di `Place.coop`. */
export const DOOR = { z: -YARD.h - 0.55, w: 2.72, h: 3.72 };
/** Detik lemparan pintu, dihitung dari awal babak kandang. */
export const SLAM = 1.5;

const limbs = (): Dance => ({ side: 0, hop: 0, turn: 0, squat: 0, roll: 0, wag: 0, wings: [0, 0], lift: [0, 0], kick: [0, 0] });

/** Ayam yang gagal makan: patukan terakhir yang tertahan, mengamuk, lalu mengancam dari pintu kandang dan membantingnya. */
export function fury(t: number, coopX: number, p: HenPose): Spot {
  const d = limbs();
  Object.assign(p, { down: 0, look: 0, speed: 0, kick: false, angry: 1, snap: 18, gape: 0, dance: d });
  if (t < WON.rage) {
    // Menyambar, lalu membeku sambil gemetar menahan diri.
    const go = smoothstep(t, 0.12, WON.stop);
    const shiver = t > WON.stop ? Math.sin(t * 55) * 0.035 : 0;
    const back = smoothstep(t, WON.rage - 0.3, WON.rage);
    p.head.set(shiver, lerp(lerp(4.3, 1.28, go), 3.2, back), lerp(lerp(0.9, 1.95, go), 1.4, back));
    p.down = 0.5 * go * (1 - back);
    p.gape = 0.85 * (1 - back);
    p.snap = 30;
    d.wings = [0.5 * go, 0.5 * go];
    return { ...MISS, dir: 0, hop: 0 };
  }
  if (t < WON.door) {
    // Mengambil napas, lalu mengentak-entak sambil menjerit.
    const u = t - WON.rage;
    // Badannya berputar ke arah kamera.
    const dir = 0.42 * smoothstep(u, 0, 0.3);
    if (u < 0.3) {
      p.head.set(0, 3.5, 0.9);
      p.down = -0.15;
      d.squat = 0.3;
      return { ...MISS, dir, hop: 0 };
    }
    const beat = (u - 0.3) * 5;
    const odd = Math.floor(beat) % 2;
    const up = Math.sin((beat % 1) * Math.PI);
    d.lift[odd] = up * 0.8;
    d.roll = (odd ? 1 : -1) * up * 0.16;
    const flap = 0.45 + Math.abs(Math.sin(u * 15)) * 0.55;
    d.wings = [flap, flap];
    p.head.set(Math.sin(u * 17) * 0.3, 4.25 + up * 0.15, 1.15);
    p.look = Math.sin(u * 17) * 0.35;
    p.down = 0.1;
    p.gape = 0.65 + up * 0.35;
    return { ...MISS, dir, hop: up * 0.22 };
  }
  // Kepala menyembul dari pintu, melotot, lalu dia mundur dan membanting pintunya.
  const s = t - WON.door;
  const out = smoothstep(s, 0.05, 0.35);
  const yank = smoothstep(s, SLAM - 0.24, SLAM - 0.04);
  const nod = Math.sin(clamp((s - 0.45) / 0.9, 0, 1) * Math.PI * 6);
  p.head.set(nod * 0.1, 2.9 + nod * 0.1, 1.6);
  p.gape = 0.35 + Math.max(0, nod) * 0.55;
  d.squat = 0.35;
  return { x: coopX, z: DOOR.z + 0.1 - (1 - out) * 1.6 - yank * 2.5, dir: Math.PI / 2, hop: 0 };
}

/** Sudut daun pintu: 0 tertutup. Terbanting, memantul sekali, lalu diam. */
export function swing(t: number): number {
  const s = t - WON.door - SLAM;
  if (s < 0) return 1.9 * (1 - smoothstep(s, -0.16, 0) ** 2);
  return Math.abs(Math.sin(s * 13)) * 0.16 * Math.exp(-s * 7);
}

/** Titik di dekat kepala ayam yang mengamuk, tempat balon katanya. */
export const crown = (s: Spot, p: HenPose, out: Vector3) =>
  out.set(s.x + Math.cos(s.dir) * p.head.z, s.hop + p.head.y + 0.55, s.z + Math.sin(s.dir) * p.head.z);

/** Yang mengamuk: ayam yang paling dekat dengan pemain. */
export function nearest({ hens, player }: Simulation): Hen | null {
  const far = (h: Hen) => Math.hypot(h.x - player.x, h.y - player.y);
  return hens.list.reduce<Hen | null>((a, b) => (a && far(a) <= far(b) ? a : b), null);
}
