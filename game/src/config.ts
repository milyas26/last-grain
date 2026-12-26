export const HZ = 60;
export const DT = 1 / HZ;
export const ticks = (seconds: number) => Math.round(seconds * HZ);

/** Semua jarak dalam satuan dunia. Satu butir makanan panjangnya sekitar 0,44. */
export const YARD = { w: 12, h: 9 };
export const PREP = ticks(2);
const FIRST_DAY = 60;
const LONGER = 15;
/** Lama hari dalam detik sampai ayam masuk kandang: 60, 75, 90, dan seterusnya. */
export const roundOf = (day: number): number => FIRST_DAY + (day - 1) * LONGER;
/** Jumlah detik semua hari sebelum `day`. */
export const before = (day: number): number => ((day - 1) * (FIRST_DAY + roundOf(day - 1))) / 2;
export const DUSK = 15;

export const PLAYER = {
  startX: -2,
  startY: 5.5,
  r: 0.16,
  // Butir menggelinding: berat saat mulai, meluncur sedikit saat berhenti.
  speed: 2.9,
  accel: 2.9 / 0.22,
  brake: 2.9 / 0.3,
  lives: 3,
  moving: 0.45,
  /** Kebal setelah kepatuk, supaya sempat kabur. */
  mercy: ticks(3),
  fling: 5.5,
};

export const JUMP = { duration: 0.48, height: 0.5, boost: 1.35, cooldown: ticks(1.2), buffer: ticks(0.1) };

export interface Solid {
  kind: 'tree' | 'pot' | 'stone' | 'can' | 'bucket';
  x: number;
  y: number;
  r: number;
}
/** Benda keras: menahan badan dan menghalangi pandangan ayam. */
export const SOLIDS: Solid[] = [
  { kind: 'tree', x: -8.6, y: -4.8, r: 1.35 },
  { kind: 'pot', x: 6.6, y: 4.2, r: 1.1 },
  { kind: 'stone', x: -5.2, y: 3.4, r: 0.85 },
  { kind: 'stone', x: 1.8, y: -1.6, r: 0.75 },
  { kind: 'can', x: 9.6, y: -1.2, r: 0.9 },
  { kind: 'bucket', x: -2.4, y: -6.4, r: 1 },
];
/** Pintu kandang di pagar belakang. */
export const COOP = { x: 6.4, y: -8.3 };

export const COVER = {
  leaf: { count: 10, r: 0.95, windup: 1.25 },
  twigs: { count: 4, r: 0.9, windup: 1.6 },
  shell: { count: 2, r: 0.8, windup: 2.2 },
  gap: 2.3,
  fly: ticks(0.8),
  /** Terlalu lama di sekitar tempat yang sama mengundang ayam, tersembunyi atau tidak. */
  stale: ticks(5),
  smelled: ticks(7),
  stayR: 1.1,
};

export const CRUMBS = { total: 280, clusters: 7, perCluster: 30, hideRadius: 0.75, hideCount: 8, bite: 0.45, biteMax: 5 };

export const HEN = {
  body: 0.95,
  walk: 1.55,
  curious: 2.3,
  chase: 3.35,
  rooster: 3.8,
  turn: 2.6,
  turnChase: 4.2,
  /** Jangkauan paruh dari tengah badan. Lebih dekat dari minimum berarti kamu di kolongnya. */
  reachMin: 1.1,
  reachMax: 2.35,
  view: 7.8,
  viewAngle: 0.8,
  chaseView: 9,
  chaseAngle: 1.7,
  /** Detik sampai yakin, untuk sasaran bergerak dan diam di tempat terbuka. */
  noticeMoving: 0.62,
  noticeStill: 2.5,
  calm: 0.23,
  tell: 0.54,
  strike: ticks(0.12),
  recover: 0.58,
  full: 1.7,
  hit: 0.44,
  lead: 0.95,
  /** Sedekat ini, menyamar di antara remah tidak mempan lagi. */
  sniff: 2.5,
  /** Peluang tujuan jalan berikutnya ada di sekitar pemain. */
  drift: 0.45,
  hear: 8.5,
  /** Pemain lain harus sedekat ini dibanding sasaran lama supaya ayam berpaling. */
  tempted: 0.6,
};

/** Detik kemunculan ayam tiap hari. Yang bertanda jago lebih cepat. */
export const DAYS: { at: number; rooster?: boolean }[][] = [
  [{ at: 0 }, { at: 20 }],
  [{ at: 0 }, { at: 15 }, { at: 50, rooster: true }],
  [{ at: 0 }, { at: 8 }, { at: 42 }, { at: 68, rooster: true }],
  [{ at: 0 }, { at: 8 }, { at: 38 }, { at: 66, rooster: true }, { at: 88 }],
];

interface Arrival {
  at: number;
  rooster?: boolean;
}

/** Angka untuk ronde bersama. */
export const CREW = {
  max: 10,
  /** Lebih dari ini terlalu berat digambar di HP. Setelah mentok, ayamnya yang makin ganas. */
  hens: 8,
  /** Ayam terakhir datang sebelum bagian hari ini lewat. */
  lastArrival: 0.6,
  /** Kecepatan, kewaspadaan, dan patukan ayam naik segini tiap hari. Disetel supaya permainan tamat sekitar hari kelima. */
  fury: 0.2,
  furyMax: 2.5,
  rest: ticks(10),
};

/** Jadwal ayam. `crew` 0 berarti ronde sendirian. */
export function flock(day: number, crew: number): Arrival[] {
  if (!crew) {
    // Setelah hari terakhir di daftar, ayam datang makin cepat.
    const rush = 1 + Math.max(0, day - DAYS.length) * 0.25;
    return DAYS[Math.min(day, DAYS.length) - 1].map((h) => ({ ...h, at: h.at / rush }));
  }
  const n = Math.min(CREW.hens, 1 + day + Math.round(crew / 5));
  return Array.from({ length: n }, (_, i) => ({ at: ((CREW.lastArrival * roundOf(day)) / n) * i, rooster: day > 1 && i % 4 === 2 }));
}

export const fury = (day: number, shared: boolean): number => (shared ? Math.min(CREW.furyMax, 1 + (day - 1) * CREW.fury) : 1);

export const FRIEND = { gap: 0.36, speed: 3.4, touch: 0.6, call: 3 };
export const CALL_COOLDOWN = ticks(2.5);
/** Mode santai: ayam lebih lambat sadar dan ancang-ancangnya lebih panjang. */
export const RELAXED = { notice: 0.65, tell: 1.35 };
