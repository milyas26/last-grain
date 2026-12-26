import { ROUND } from './config.ts';
import { FRIENDS } from './friends.ts';

/** Semua yang menentukan susunan satu ronde. Ronde yang sama berarti halaman dan ayam yang sama. */
export interface Round {
  /** Nomor tantangan harian, atau null untuk ronde biasa. */
  daily: number | null;
  seed: number;
  day: number;
  relaxed: boolean;
}

export interface Score {
  /** Persepuluh detik, dibulatkan ke bawah, jadi hanya yang selamat yang mencapai penuh. */
  time: number;
  friends: number;
}

export interface Challenge {
  round: Round;
  score: Score;
}

const DAY_MS = 86_400_000;
/** Tantangan nomor 1 jatuh pada 26 Desember 2026. Hari berganti tengah malam WIB untuk semua orang. */
const FIRST = Date.UTC(2026, 11, 26) / DAY_MS - 1;
/** Susunan ayam hari kedua: sudah ada jago, jadi yang menang tidak terlalu banyak. */
const DAILY_DAY = 2;
export const FULL = ROUND * 10;

export const dailyNumber = (now: number): number => Math.max(1, Math.floor((now + 7 * 3_600_000) / DAY_MS) - FIRST);

export const dailyRound = (n: number): Round => ({ daily: n, seed: Math.imul(n, 0x9e3779b1) >>> 0, day: DAILY_DAY, relaxed: false });

export const toScore = (r: { won: boolean; time: number; friends: number }): Score => ({ time: r.won ? FULL : Math.min(FULL - 1, Math.floor(r.time * 10)), friends: r.friends });

/** Positif kalau `a` lebih bagus. Waktu dulu, lalu jumlah teman. */
export const compare = (a: Score, b: Score): number => a.time - b.time || a.friends - b.friends;

/** Contoh: `h12-523-2` untuk harian nomor 12, `s1x9k.3-1200-1` untuk ronde biasa hari 3, `r` di belakang hari untuk mode santai. */
export function encode({ round, score }: Challenge): string {
  const id = round.daily ? `h${round.daily}` : `s${round.seed.toString(36)}.${round.day}${round.relaxed ? 'r' : ''}`;
  return `${id}-${score.time}-${score.friends}`;
}

/** Tautan bisa diketik siapa saja, jadi apa pun yang tidak masuk akal ditolak. */
export function decode(code: string | null, today: number): Challenge | null {
  const m = /^(?:h(\d{1,5})|s([0-9a-z]{1,7})\.(\d{1,3})(r?))-(\d{1,4})-(\d)$/.exec(code ?? '');
  if (!m) return null;
  const score = { time: Number(m[5]), friends: Number(m[6]) };
  if (score.time > FULL || score.friends > FRIENDS.length) return null;
  if (m[1]) {
    const n = Number(m[1]);
    return n >= 1 && n <= today ? { round: dailyRound(n), score } : null;
  }
  const seed = parseInt(m[2], 36);
  const day = Number(m[3]);
  return seed < 2 ** 32 && day >= 1 ? { round: { daily: null, seed, day, relaxed: !!m[4] }, score } : null;
}
