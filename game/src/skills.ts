import { ticks } from './config.ts';
import type { FoodName } from './protocol.ts';

/** Angka tiap skill. `lasts` 0 berarti efeknya langsung selesai atau berupa umpan. */
export const SKILLS: Record<FoodName, { cooldown: number; lasts: number }> = {
  /** Diam dan tampak seperti beras biasa. */
  rice: { cooldown: ticks(16), lasts: ticks(5) },
  /** Lempar remah yang didatangi ayam. */
  bread: { cooldown: ticks(15), lasts: 0 },
  /** Meluncur kencang, susah belok. */
  corn: { cooldown: ticks(15), lasts: ticks(1) },
  /** Menahan satu patukan. */
  peanut: { cooldown: ticks(25), lasts: ticks(2) },
  /** Tinggalkan kulit yang dikira dirinya, lalu lari lebih kencang sebentar. */
  seed: { cooldown: ticks(20), lasts: ticks(1.5) },
  /** Lompat tinggi dan jauh, mendaratnya berisik. */
  popcorn: { cooldown: ticks(16), lasts: ticks(0.9) },
  /** Ayam pertama yang mendekat kepedasan dan kabur. */
  chili: { cooldown: ticks(30), lasts: ticks(1.2) },
  /** Masuk tanah. */
  worm: { cooldown: ticks(25), lasts: ticks(2) },
};

export const SKILL = {
  /** Beras membeku dulu sebentar, supaya jempol yang masih menekan arah tidak membatalkannya. */
  freeze: ticks(0.4),
  roll: 6,
  /** Radian per detik. */
  rollTurn: 1.6,
  leap: 4.6,
  leapHeight: 2,
  dig: 0.45,
  light: 1.4,
  toss: 5.5,
  tossTime: ticks(0.4),
  crumbs: ticks(8),
  husk: ticks(6),
  /** Jarak kepedasan terasa, dan lama ayamnya kabur (detik). */
  heat: 2.4,
  flee: 2.5,
  /** Kebal sebentar setelah kulit kacang menahan patukan. */
  blocked: ticks(1),
};

/** Umpan di tanah: remah roti untuk semua ayam yang santai, kulit kuaci untuk satu ayam. */
export interface Decoy {
  id: number;
  kind: 'crumbs' | 'husk';
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  landAt: number;
  until: number;
}
