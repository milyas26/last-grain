import { createRng } from './rng.ts';
import type { CoverKind } from './yard.ts';

export type SolidKind = 'tree' | 'pot' | 'stone' | 'can' | 'bucket' | 'hay' | 'scarecrow' | 'sack' | 'jar' | 'mortar' | 'palm' | 'umbrella' | 'boat' | 'ball' | 'castle' | 'crate' | 'melon' | 'drum' | 'jug';

/** Besar tiap benda dibanding modelnya, supaya ayam tetap yang paling besar setelah pohon dan kandang. */
export const SOLID_SIZE: Record<SolidKind, number> = {
  tree: 0.78, palm: 0.78, umbrella: 0.75, scarecrow: 0.75, boat: 0.65, hay: 0.65, drum: 0.6, stone: 0.58,
  pot: 0.55, bucket: 0.55, sack: 0.55, jar: 0.55, mortar: 0.55, ball: 0.55, castle: 0.55, crate: 0.55, melon: 0.55, can: 0.5, jug: 0.5,
};

/** Benda keras: menahan badan dan menghalangi pandangan ayam. */
export interface Solid {
  kind: SolidKind;
  x: number;
  y: number;
  r: number;
  /** Pendek, jadi kamera boleh lewat di atasnya. */
  low?: boolean;
}

export const PLACE_NAMES = ['halaman', 'sawah', 'pantai', 'pasar'] as const;
export type PlaceName = (typeof PLACE_NAMES)[number];
/** Pilihan pemain. `acak` berarti tempatnya ganti tiap hari. */
export const PLACE_CHOICES = [...PLACE_NAMES, 'acak'] as const;
export type PlaceChoice = (typeof PLACE_CHOICES)[number];

/**
 * Satu tempat bermain. Ukurannya sama semua (YARD), bedanya letak benda, pintu ayam, dan campuran tempat ngumpet.
 * Bagian tengah kiri dibiarkan lapang: di situ adegan magrib direkam.
 */
export interface Place {
  name: PlaceName;
  solids: readonly Solid[];
  /** Pintu ayam di sisi belakang. */
  coop: { x: number; y: number };
  /** Jumlah tempat ngumpet. Totalnya selalu 16. */
  covers: Record<CoverKind, number>;
}

const sized = (list: readonly Solid[]): Solid[] => list.map((s) => ({ ...s, r: s.r * SOLID_SIZE[s.kind] }));

export const PLACES: Record<PlaceName, Place> = {
  halaman: {
    name: 'halaman',
    solids: sized([
      { kind: 'tree', x: -8.6, y: -4.8, r: 1.35 },
      { kind: 'pot', x: 6.6, y: 4.2, r: 1.1 },
      { kind: 'stone', x: -5.2, y: 3.4, r: 0.85, low: true },
      { kind: 'stone', x: 1.8, y: -1.6, r: 0.75, low: true },
      { kind: 'can', x: 9.6, y: -1.2, r: 0.9 },
      { kind: 'bucket', x: -2.4, y: -6.4, r: 1 },
    ]),
    coop: { x: 6.4, y: -8.3 },
    covers: { leaf: 10, twigs: 4, shell: 2 },
  },
  sawah: {
    name: 'sawah',
    solids: sized([
      { kind: 'hay', x: 7.6, y: -4.4, r: 1.5 },
      { kind: 'scarecrow', x: 2.8, y: -5.8, r: 0.45 },
      { kind: 'sack', x: -9.4, y: 3.4, r: 1.1 },
      { kind: 'jar', x: 8.8, y: 4.4, r: 1 },
      { kind: 'mortar', x: -5.4, y: 2.2, r: 0.8, low: true },
      { kind: 'stone', x: 3, y: 4, r: 0.8, low: true },
    ]),
    coop: { x: -5.6, y: -8.3 },
    covers: { leaf: 8, twigs: 6, shell: 2 },
  },
  pantai: {
    name: 'pantai',
    solids: sized([
      { kind: 'palm', x: -8.4, y: 4.6, r: 0.8 },
      { kind: 'palm', x: 4.2, y: -5.6, r: 0.75 },
      { kind: 'boat', x: -6.4, y: -6, r: 1.6 },
      { kind: 'umbrella', x: 8.4, y: 2.6, r: 0.4 },
      { kind: 'ball', x: 3, y: 4, r: 0.9 },
      { kind: 'castle', x: -4.8, y: 1.9, r: 1.1 },
      { kind: 'stone', x: 9.6, y: -2.6, r: 0.85, low: true },
    ]),
    coop: { x: 8, y: -8.3 },
    covers: { leaf: 8, twigs: 4, shell: 4 },
  },
  pasar: {
    name: 'pasar',
    solids: sized([
      { kind: 'crate', x: 6.2, y: 4.6, r: 1.15 },
      { kind: 'crate', x: 4.6, y: -5, r: 1.15 },
      { kind: 'sack', x: -6.2, y: 2.6, r: 1.1 },
      { kind: 'melon', x: 9.4, y: -0.8, r: 1.15 },
      { kind: 'drum', x: -2.8, y: -7, r: 0.9 },
      { kind: 'jug', x: 1.2, y: 3.6, r: 0.75 },
      { kind: 'jar', x: -10, y: -4.2, r: 0.95 },
    ]),
    coop: { x: -6.8, y: -8.3 },
    covers: { leaf: 9, twigs: 3, shell: 4 },
  },
};

/** Tempat untuk satu hari. Pilihan acak berkeliling semua tempat dulu sebelum mengulang, dan sama untuk seed yang sama. */
export function placeOf(choice: PlaceChoice, seed: number, day: number): PlaceName {
  if (choice !== 'acak') return choice;
  const rng = createRng(seed ^ 0x3a9);
  const tour: PlaceName[] = [...PLACE_NAMES];
  for (let i = tour.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [tour[i], tour[j]] = [tour[j], tour[i]];
  }
  return tour[(day - 1) % tour.length];
}
