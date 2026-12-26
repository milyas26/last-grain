import { before, roundOf } from './config.ts';
import type { FoodName } from './protocol.ts';

/** Nilai di papan peringkat: persepuluh detik dari semua hari yang sudah dilewati, ditambah hari ini. Lolos hari 3 sama dengan baru mulai hari 4. */
export const pointsOf = (day: number, time: number): number => before(day) * 10 + Math.min(roundOf(day) * 10, time);

/** Kebalikannya: hari yang sedang dijalani dan persepuluh detik di hari itu. */
export function spotOf(points: number): { day: number; time: number } {
  let day = 1;
  while (before(day + 1) * 10 <= points) day++;
  return { day, time: points - before(day) * 10 };
}

export const BOARDS = ['today', 'ever'] as const;
export type BoardName = (typeof BOARDS)[number];

export interface Row {
  place: number;
  name: string;
  food: FoodName;
  points: number;
  me: boolean;
}

export interface Board {
  top: Row[];
  /** Baris milik HP ini, juga kalau di luar daftar teratas. */
  mine: Row | null;
}
export type Boards = Record<BoardName, Board>;

/** Jawaban setelah mengirim skor. Tempatnya null kalau belum memakai nama. */
export interface Placed {
  today: number | null;
  ever: number | null;
  /** Bukti lolos, dibutuhkan untuk memulai hari berikutnya. */
  pass: string | null;
}
