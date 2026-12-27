import { YARD } from '@ayam/game/config';
import type { Solid, SolidKind } from '@ayam/game/places';

/** Kamera main tidak pernah melewati kotak ini, jadi pagar dan kandang selalu ada di depannya atau di bawahnya. */
export const ROOM = { w: YARD.w + 0.4, h: YARD.h + 0.4 };

/** Tinggi benda yang bisa menutupi pemain. Yang tidak disebut cukup pendek. */
const TALL: Partial<Record<SolidKind, number>> = {
  tree: 14, palm: 11.7, umbrella: 7, scarecrow: 4.4, hay: 2.4, pot: 2, drum: 1.7, can: 1.4, castle: 1.6, sack: 1.3, bucket: 1.3, jar: 1.3, melon: 1.3, crate: 1.3, boat: 1.2, jug: 1.2, ball: 1,
};
/** Tajuk yang menaungi: kamera lewat di bawah `under`. `lean` geseran tajuk dari pangkal batangnya. */
const CROWN: Partial<Record<SolidKind, { r: number; under: number; lean: number }>> = {
  tree: { r: 4.4, under: 9, lean: 0 }, palm: { r: 2.9, under: 9.4, lean: 1.55 }, umbrella: { r: 2.4, under: 6, lean: 0 },
};

const BASE = 0.3;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const soft = (v: number, a: number, b: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** Jarak mundur terjauh dari pemain sebelum keluar kotak. */
export function room(at: { x: number; z: number }, turn: number): number {
  const edge = (p: number, b: number, side: number) => (Math.abs(b) < 1e-4 ? Infinity : (side - p * Math.sign(b)) / Math.abs(b));
  return Math.max(0, Math.min(edge(at.x, -Math.sin(turn), ROOM.w), edge(at.z, Math.cos(turn), ROOM.h)));
}

/**
 * Letak kamera di belakang pemain. Arahnya selalu `turn`; kalau di belakang ada batas atau benda,
 * kameranya mendekat dan naik, jadi melihat dari atas dan tidak ada yang perlu ditembus.
 */
export function vantage(at: { x: number; z: number }, turn: number, far: number, angle: number, solids: readonly Solid[]): { x: number; y: number; z: number } {
  const bx = -Math.sin(turn);
  const bz = Math.cos(turn);
  let reach = Math.min(far * Math.cos(angle), room(at, turn));
  const level = far * Math.sin(angle);
  const free = reach;
  for (const s of solids) {
    const tall = TALL[s.kind];
    if (!tall) continue;
    const along = (s.x - at.x) * bx + (s.y - at.z) * bz;
    if (along <= 0) continue;
    const aside = Math.abs((s.x - at.x) * bz - (s.y - at.z) * bx);
    // Berhenti di depannya, atau naik sampai pandangannya lewat di atasnya.
    const gap = Math.max(0.1, along - s.r - 0.3);
    const over = Math.max(gap, (far * gap) / Math.hypot(gap, tall));
    reach = Math.min(reach, mix(Math.min(free, over), free, soft(aside, s.r + 0.2, s.r + 1.1)));
  }
  let y = BASE + Math.max(level, Math.sqrt(Math.max(0, far * far - reach * reach)));
  for (const s of solids) {
    const crown = CROWN[s.kind];
    if (!crown || y <= crown.under) continue;
    const lean = crown.lean * (s.x < 0 ? -1 : 1);
    const cx = s.x + lean - at.x;
    const cz = s.y + lean * 0.3 - at.z;
    // Bagian garis pandang yang setinggi tajuk ke atas.
    const near = Math.min(reach, Math.max((reach * crown.under) / y, cx * bx + cz * bz));
    const off = Math.hypot(cx - bx * near, cz - bz * near);
    y = mix(crown.under, y, soft(off, crown.r, crown.r + 1.6));
  }
  return { x: at.x + bx * reach, y, z: at.z + bz * reach };
}
