import { roundOf } from './config.ts';
import { FRIENDS } from './friends.ts';
import { FOODS, type FoodName } from './protocol.ts';
import { PLACE_NAMES, type PlaceName } from './places.ts';

/** Semua yang menentukan susunan satu ronde. Ronde yang sama berarti halaman dan ayam yang sama. */
export interface Round {
  /** Nomor tantangan harian, atau null untuk ronde biasa. */
  daily: number | null;
  seed: number;
  day: number;
  relaxed: boolean;
  place: PlaceName;
}

export interface Score {
  /** Persepuluh detik, dibulatkan ke bawah, jadi hanya yang selamat yang mencapai penuh. */
  time: number;
  friends: number;
}

export interface Challenge {
  round: Round;
  score: Score;
  /** Karakter penantang. Tautan lama tidak menyebutnya. */
  food?: FoodName;
}

const DAY_MS = 86_400_000;
/** Tantangan nomor 1 jatuh pada 26 Desember 2026. Hari berganti tengah malam WIB untuk semua orang. */
const FIRST = Date.UTC(2026, 11, 26) / DAY_MS - 1;
/** Susunan ayam hari kedua: sudah ada jago, jadi yang menang tidak terlalu banyak. */
const DAILY_DAY = 2;
/** Huruf tempat di tautan. Halaman belakang tanpa huruf, supaya tautan lama tetap berlaku. */
const LETTER: Record<PlaceName, string> = { halaman: '', sawah: 'w', pantai: 'b', pasar: 'm' };
/** Skor waktu kalau selamat sampai magrib di hari itu. */
export const fullOf = (day: number): number => roundOf(day) * 10;
/** Dulu semua hari 120 detik. Tautan lama yang lebih lama dari harinya sekarang dianggap selamat. */
const OLD_FULL = 1200;

export const dailyNumber = (now: number): number => Math.max(1, Math.floor((now + 7 * 3_600_000) / DAY_MS) - FIRST);

export const dailyRound = (n: number): Round => ({ daily: n, seed: Math.imul(n, 0x9e3779b1) >>> 0, day: DAILY_DAY, relaxed: false, place: PLACE_NAMES[(n - 1) % PLACE_NAMES.length] });

export const toScore = (r: { won: boolean; day: number; time: number; friends: number }): Score => ({ time: r.won ? fullOf(r.day) : Math.min(fullOf(r.day) - 1, Math.floor(r.time * 10)), friends: r.friends });

/** Positif kalau `a` lebih bagus. Waktu dulu, lalu jumlah teman. */
export const compare = (a: Score, b: Score): number => a.time - b.time || a.friends - b.friends;

/** Contoh: `h12-523-2` untuk harian nomor 12, `s1x9k.3-1200-1` untuk ronde biasa hari 3, `r` di belakang hari untuk mode santai, lalu huruf tempatnya. Karakternya satu huruf di ujung, `a` untuk yang pertama di FOODS. */
export function encode({ round, score, food }: Challenge): string {
  const id = round.daily ? `h${round.daily}` : `s${round.seed.toString(36)}.${round.day}${round.relaxed ? 'r' : ''}${LETTER[round.place]}`;
  return `${id}-${score.time}-${score.friends}${food ? String.fromCharCode(97 + FOODS.indexOf(food)) : ''}`;
}

/** Tautan bisa diketik siapa saja, jadi apa pun yang tidak masuk akal ditolak. */
export function decode(code: string | null, today: number): Challenge | null {
  const m = /^(?:h(\d{1,5})|s([0-9a-z]{1,7})\.(\d{1,3})(r?)([wbm]?))-(\d{1,5})-(\d)([a-h]?)$/.exec(code ?? '');
  if (!m) return null;
  const n = Number(m[1]);
  const round: Round = m[1] ? dailyRound(n) : { daily: null, seed: parseInt(m[2], 36), day: Number(m[3]), relaxed: !!m[4], place: PLACE_NAMES.find((p) => LETTER[p] === m[5])! };
  if (m[1] ? n < 1 || n > today : round.seed >= 2 ** 32 || round.day < 1) return null;
  const full = fullOf(round.day);
  const time = Number(m[6]);
  const friends = Number(m[7]);
  if (time > Math.max(full, OLD_FULL) || friends > FRIENDS.length) return null;
  return { round, score: { time: Math.min(full, time), friends }, ...(m[8] && { food: FOODS[m[8].charCodeAt(0) - 97] }) };
}
