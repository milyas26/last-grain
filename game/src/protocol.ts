import { CREW, ticks } from './config.ts';
import type { DayState, Snap, WireEvent } from './mirror.ts';
import type { PlaceChoice } from './places.ts';
import type { Phase, Standing } from './match.ts';

/** Angka yang harus disepakati HP dan server. */
export const NET = {
  /** Server mengirim posisi tiap sekian tick (20 kali per detik). */
  snapEvery: 3,
  /** Tempat pemain yang terputus ditahan selama ini. */
  hold: ticks(20),
  /** Paling banyak tombol dalam satu pesan, dan yang boleh mengantre di server. */
  batch: 12,
  queue: 8,
  nameMax: 12,
  minPlayers: 2,
  maxMembers: CREW.max,
};

/** Karakter yang bisa dipilih. Bedanya tampilan dan skill (lihat skills.ts). */
export const FOODS = ['rice', 'bread', 'corn', 'peanut', 'seed', 'popcorn', 'chili', 'worm'] as const;
export type FoodName = (typeof FOODS)[number];

/** Satu tick tombol: arah x, arah y, lalu bit tombol. */
export type Press = [x: number, y: number, buttons: number];
export const JUMP_BIT = 1;
export const CALL_BIT = 2;
export const SKILL_BIT = 4;

export type ClientMessage =
  | { t: 'create'; name: string; food: FoodName; place: PlaceChoice }
  | { t: 'join'; code: string; name: string; food: FoodName }
  /** Masuk lagi ke tempat yang sama setelah terputus. */
  | { t: 'back'; code: string; key: string }
  /** Ganti karakter selama tidak sedang main. */
  | { t: 'wear'; food: FoodName }
  /** Tuan rumah memilih tempat selama tidak sedang main. */
  | { t: 'place'; place: PlaceChoice }
  /** Minta izin masuk ruang suara. Hanya di ruang tunggu. */
  | { t: 'voice' }
  | { t: 'start' }
  /** `seq` milik tombol pertama. Satu tombol per tick, berurutan. */
  | { t: 'input'; seq: number; a: Press[] }
  | { t: 'ping'; n: number }
  | { t: 'leave' };

export interface MemberInfo {
  id: number;
  name: string;
  food: FoodName;
  /** false selama terputus dan tempatnya masih ditahan. */
  on: boolean;
}

export type RoomPhase = 'lobby' | Phase;

export type Refusal = 'tidak-ada' | 'penuh' | 'server-penuh' | 'bukan-tuan-rumah' | 'kurang-orang' | 'sedang-main' | 'kunci-salah' | 'pesan-salah';

export type ServerMessage =
  /** `voice` ada kalau server ini punya server suara. */
  | { t: 'hello'; you: number; key: string; voice?: true }
  | { t: 'voice'; url: string; token: string }
  /** Dikirim utuh tiap kali ada yang berubah. */
  | { t: 'room'; code: string; phase: RoomPhase; host: number; place: PlaceChoice; members: MemberInfo[]; rest: number; standings: (Standing & { name: string; food: FoodName })[] }
  | ({ t: 'day' } & DayState)
  /** `ack` adalah seq tombol terakhir yang sudah dipakai server untuk penerimanya. */
  | ({ t: 'snap'; ack: number } & Snap)
  | { t: 'ev'; e: WireEvent[]; eaten: number[] }
  | { t: 'pong'; n: number }
  | { t: 'no'; why: Refusal };
