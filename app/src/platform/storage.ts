import { compare, type Score } from '@ayam/game/challenge';
import type { Food } from '@ayam/game/friends';
import { PLACE_CHOICES, type PlaceChoice } from '@ayam/game/places';
import { FOODS } from '@ayam/game/protocol';

export interface Settings {
  sound: boolean;
  music: boolean;
  shake: boolean;
  lefty: boolean;
  relaxed: boolean;
}
export type Toggle = keyof Settings;

export interface Best {
  time: number;
  wins: number;
  friends: number;
  /** Hari terjauh yang berhasil dilewati. */
  day: number;
}

/** Tantangan harian terakhir yang dimainkan. */
export interface Daily extends Score {
  n: number;
  tries: number;
}

export type Mode = 'normal' | 'relaxed';

interface Saved {
  v: 1;
  settings: Settings;
  food: Food;
  place: PlaceChoice;
  /** Rekor versi halaman belakang, terpisah dari rekor versi lama. */
  yard: Record<Mode, Best>;
  daily: Daily;
  /** Nama untuk main bareng dan papan peringkat. */
  name: string;
  /** Pemainnya sudah setuju namanya tampil di papan peringkat. */
  signed: boolean;
  /** Kunci acak pengganti login: skor dengan kunci yang sama milik HP ini. */
  key: string;
  /** Kapan saran memasang terakhir ditutup, dalam milidetik. */
  nudged: number;
}

/** Nama lama sengaja dipertahankan supaya rekor pemain tidak hilang. */
const KEY = 'last-grain';

function defaults(): Saved {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const none = () => ({ time: 0, wins: 0, friends: 0, day: 0 });
  return { v: 1, settings: { sound: true, music: true, shake: !calm, lefty: false, relaxed: false }, food: 'rice', place: 'halaman', yard: { normal: none(), relaxed: none() }, daily: { n: 0, tries: 0, time: 0, friends: 0 }, name: '', signed: false, key: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''), nudged: 0 };
}

/** Kalau penyimpanan ditolak, data hanya hidup selama tab terbuka. */
export class Store {
  private readonly data = defaults();

  constructor() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null;
      if (raw?.v !== 1) return;
      for (const k of Object.keys(this.data.settings) as (keyof Settings)[]) {
        const value = raw.settings?.[k];
        if (typeof value === 'boolean') this.data.settings[k] = value;
      }
      if (raw.food && FOODS.includes(raw.food)) this.data.food = raw.food;
      if (raw.place && PLACE_CHOICES.includes(raw.place)) this.data.place = raw.place;
      if (typeof raw.name === 'string') this.data.name = raw.name.slice(0, 40);
      if (typeof raw.signed === 'boolean') this.data.signed = raw.signed;
      if (/^[0-9a-f]{32}$/.test(raw.key ?? '')) this.data.key = raw.key!;
      if (typeof raw.nudged === 'number' && Number.isFinite(raw.nudged)) this.data.nudged = raw.nudged;
      for (const mode of ['normal', 'relaxed'] as const) {
        for (const k of ['time', 'wins', 'friends', 'day'] as const) {
          const value = raw.yard?.[mode]?.[k];
          if (typeof value === 'number' && Number.isFinite(value) && value >= 0) this.data.yard[mode][k] = value;
        }
      }
      for (const k of ['n', 'tries', 'time', 'friends'] as const) {
        const value = raw.daily?.[k];
        if (Number.isInteger(value) && value! >= 0) this.data.daily[k] = value!;
      }
    } catch {
      // Data rusak atau akses ditolak: pakai nilai awal.
    }
  }

  get settings(): Settings {
    return this.data.settings;
  }

  get food(): Food {
    return this.data.food;
  }

  wear(food: Food): void {
    this.data.food = food;
    this.save();
  }

  get place(): PlaceChoice {
    return this.data.place;
  }

  travel(place: PlaceChoice): void {
    this.data.place = place;
    this.save();
  }

  get name(): string {
    return this.data.name;
  }

  call(name: string): void {
    this.data.name = name;
    this.save();
  }

  get signed(): boolean {
    return this.data.signed && !!this.data.name;
  }

  get key(): string {
    return this.data.key;
  }

  /** Pakai nama ini di papan peringkat. Kuncinya ikut tersimpan. */
  sign(name: string): void {
    this.data.signed = true;
    this.call(name);
  }

  get nudged(): number {
    return this.data.nudged;
  }

  /** Saran memasang ditutup, jangan muncul dulu. */
  hush(now: number): void {
    this.data.nudged = now;
    this.save();
  }

  best(mode: Mode): Best {
    return this.data.yard[mode];
  }

  set(key: Toggle, value: boolean): void {
    this.data.settings[key] = value;
    this.save();
  }

  /** Mengembalikan true kalau hari terjauh, atau waktu sebelum pernah menang, jadi rekor baru. */
  record(mode: Mode, day: number, time: number, won: boolean, friends: number): boolean {
    const b = this.data.yard[mode];
    const fresh = won ? day > b.day : !b.wins && time > b.time;
    b.time = Math.max(b.time, time);
    if (won) {
      b.wins++;
      b.day = Math.max(b.day, day);
      b.friends = Math.max(b.friends, friends);
    }
    this.save();
    return fresh;
  }

  /** Hasil terbaik untuk tantangan nomor `n`, atau null kalau belum dimainkan. */
  daily(n: number): Daily | null {
    return this.data.daily.n === n ? this.data.daily : null;
  }

  recordDaily(n: number, score: Score): void {
    const d = this.daily(n);
    if (!d) this.data.daily = { n, tries: 1, ...score };
    else {
      d.tries++;
      if (compare(score, d) > 0) Object.assign(d, score);
    }
    this.save();
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Tetap jalan dari memori.
    }
  }
}
