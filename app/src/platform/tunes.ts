/**
 * Musik latar, dihitung per sampel saat halaman dibuka supaya tidak ada berkas yang perlu diunduh.
 * Bunyinya bilah bambu, petikan, dan perkusi kecil. Ekor nada di akhir lagu dilipat ke awal, jadi sambungannya tidak terdengar.
 */
export const TUNES = ['home', 'yard', 'rush', 'grip', 'dance', 'feast'] as const;
/**
 * home: beranda dan ruang tunggu. yard: saat main. rush: lapisan di atas yard saat dikejar, panjangnya persis sama.
 * grip: sekali putar selama pemain terjepit sampai ditelan. dance: ayam joget kekenyangan.
 * feast: pesta selamat sampai magrib dan perayaan juara.
 */
export type Tune = (typeof TUNES)[number];
export const TUNE_RATE = 24000;
/** Detik satu ketukan joget. */
export const DANCE_BEAT = 60 / 132;
/** Detik satu ketukan pesta. Lompatan di adegan selamat mendarat tepat di ketukan ini. */
export const FEAST_BEAT = 60 / 140;
/** Panjang musik terjepit. Detik babaknya harus sama dengan LOST di cinema.ts. */
export const GRIP = { toss: 2, snap: 3.5, end: 4.9 };

type Sound = (i: number, t: number) => number;
type Chord = 'C' | 'G' | 'Am' | 'F' | 'Dm' | 'E' | 'Em';

const CHORDS: Record<Chord, [bass: number, fifth: number, ...notes: number[]]> = {
  C: [48, 43, 60, 64, 67], G: [43, 50, 59, 62, 67], Am: [45, 52, 60, 64, 69], F: [41, 48, 60, 65, 69],
  Dm: [50, 45, 62, 65, 69], E: [40, 47, 59, 64, 68], Em: [40, 47, 59, 64, 67],
};
const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Satu baris satu birama: akor, lalu delapan ketukan setengah. Titik berarti diam. */
const HOME: [string, string][] = [
  ['C', 'E5 . G5 E5 . D5 C5 .'], ['G', 'D5 . B4 D5 . . G4 .'], ['Am', 'C5 . E5 A5 . G5 E5 .'], ['F', 'A5 . F5 C5 . . . .'],
  ['C', 'E5 . G5 E5 . D5 C5 .'], ['G', 'D5 . G5 D5 . B4 D5 .'], ['F G', 'F5 E5 C5 . D5 . B4 .'], ['C', 'C5 . . G4 C5 . . .'],
  ['F', 'A5 . A5 G5 F5 . C5 .'], ['C', 'G5 . G5 E5 C5 . . .'], ['F', 'F5 . A5 C6 . A5 F5 .'], ['C', 'G5 . E5 . G5 . . .'],
  ['Dm', 'F5 . F5 E5 D5 . A4 .'], ['G', 'G5 . F5 D5 B4 . . .'], ['F', 'A5 . F5 C5 F5 . A5 .'], ['G', 'G5 G5 . G5 . . . .'],
];
/** Jinjit jenaka: berjingkat, berhenti menoleh, lalu lari kecil. Bagian tengahnya riang, bagian akhirnya bersahutan. */
const YARD: [string, string][] = [
  ['Am', 'A4 . C5 . E5 . D#5 E5'], ['Am', '. . C5 . A4 . . .'], ['Dm', 'D5 . F5 . A5 . G#5 A5'], ['E', '. . E5 . B4 . . .'],
  ['Am', 'A4 . C5 . E5 . D#5 E5'], ['F', 'F5 . E5 . C5 . A4 .'], ['Dm E', 'D5 . F5 . E5 . G#4 .'], ['Am', 'A4 . E5 . A4 . . .'],
  ['C', 'G5 . E5 G5 . E5 C5 .'], ['G', 'D5 . B4 D5 . . G4 .'], ['F', 'A5 . F5 A5 . F5 C5 .'], ['C', 'E5 . C5 E5 . . . .'],
  ['F', 'C5 . F5 . A5 . F5 .'], ['C', 'G5 . E5 . C5 . . .'], ['Dm', 'F5 . D5 F5 . D5 A4 .'], ['G', 'G5 . F5 . D5 . B4 .'],
  ['C', 'C5 E5 G5 . . . . .'], ['G', 'B4 D5 G5 . . . . .'], ['Am', 'A4 C5 E5 . . . . .'], ['F', 'F5 . E5 . C5 . . .'],
  ['Dm', 'D5 F5 A5 . . . . .'], ['Am', 'C5 E5 A5 . . . . .'], ['E', 'B4 . D5 . E5 . G#5 .'], ['E', 'E5 . . . E5 D#5 E5 .'],
];
/** Tiupan rendah yang menyahut saat melodinya diam. */
const REPLY: Record<number, string> = {
  1: '. . . . . . E4 A3', 3: '. . . . . . B3 E4', 7: '. . . . . . E4 A3', 11: '. . . . . G4 E4 C4', 13: '. . . . . G4 E4 C4',
  16: '. . . . G4 . C4 .', 17: '. . . . G4 . D4 .', 18: '. . . . E4 . A3 .', 19: '. . . . . . C4 A3', 20: '. . . . F4 . D4 .', 21: '. . . . E4 . C4 .',
};
const YARD_BEAT = 60 / 116;
const YARD_SWING = 0.13;
/**
 * Joget ayam: "pok pok pok petok" ditiup terompet. Empat birama satu putaran joget, dan ketukan terakhirnya selalu
 * dihentak karena di situ ayamnya membusungkan dada.
 */
const DANCE: [string, string][] = [
  ['C', 'G5 G5 G5 G5 C6 . G5 .'], ['C', 'G5 G5 G5 G5 E6 . C6 .'], ['F', 'A5 C6 F6 C6 A5 C6 F6 .'], ['G', 'D6 . B5 . D6 . G6 .'],
  ['C', 'G5 G5 G5 G5 C6 . G5 .'], ['Am', 'A5 A5 A5 A5 E6 . C6 .'], ['Dm G', 'F6 . D6 . D6 C6 B5 .'], ['C', 'C6 . G5 . C6 . C6 .'],
  ['Am', 'A5 C6 E6 C6 A5 C6 E6 .'], ['E', 'G#5 B5 E6 B5 G#5 B5 E6 .'], ['Am', 'A5 C6 E6 C6 A5 C6 E6 .'], ['F G', 'F6 . E6 . D6 . D6 .'],
  ['F', 'C6 C6 C6 C6 F6 . C6 .'], ['C', 'C6 C6 C6 C6 E6 . C6 .'], ['Dm G', 'D6 F6 D6 A5 B5 D6 F6 .'], ['C G', 'E6 . C6 . G5 A5 B5 .'],
];

/** Pesta kampung: dua birama pertama langsung sorak, karena adegannya cuma sempat memutar beberapa birama. */
const FEAST: [string, string][] = [
  ['C', 'G5 G5 C6 . G5 C6 E6 .'], ['F G', 'F6 . E6 . D6 . B5 .'], ['C', 'G5 G5 C6 . G5 C6 E6 .'], ['G C', 'D6 . F6 D6 C6 . . .'],
  ['F', 'A5 . C6 A5 F6 . C6 .'], ['C', 'G5 . C6 G5 E6 . C6 .'], ['Dm', 'F6 E6 D6 . A5 . D6 .'], ['G', 'G5 . B5 . D6 . G6 .'],
  ['C', 'E6 . E6 D6 C6 . G5 .'], ['Am', 'C6 . C6 B5 A5 . E5 .'], ['F', 'F5 A5 C6 . A5 C6 F6 .'], ['G', 'D6 . B5 . G5 . . .'],
  ['F', 'A5 C6 F6 . E6 . F6 .'], ['C', 'G6 . E6 . C6 . E6 .'], ['F G', 'F6 E6 D6 C6 B5 C6 D6 .'], ['C', 'C6 . G5 . C6 . . .'],
];

const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function midi(name: string): number {
  return STEPS[name[0]] + (name.includes('#') ? 1 : 0) + (Number(name[name.length - 1]) + 1) * 12;
}

/** Acak yang selalu sama, supaya lagunya juga selalu sama. */
function noise(seed: number): () => number {
  let a = seed;
  return () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 2 ** 31) - 1;
}

/** Satu putaran gelombang terompet, dibaca dari tabel supaya ringan di HP. */
const WAVE = 2048;
const wave = (parts: readonly number[]) => Float32Array.from({ length: WAVE }, (_, i) => parts.reduce((s, v, k) => s + v * Math.sin((2 * Math.PI * (k + 1) * i) / WAVE), 0));
const ROUND = wave([1]);
const BRASS = wave([0, 0.7, 0.5, 0.32, 0.2, 0.12]);

export class Tape {
  readonly samples: Float32Array;
  private readonly hiss = noise(7);

  private readonly rate: number;
  /** Lama satu ketukan dalam detik. */
  private readonly beat: number;

  constructor(rate: number, beat: number, beats: number) {
    this.rate = rate;
    this.beat = beat;
    this.samples = new Float32Array(Math.round(beats * beat * rate));
  }

  /** Bilah bambu: nada dasar bulat dengan ketukan kayu pendek di atasnya. */
  bamboo(at: number, note: number, volume: number): void {
    const w = 2 * Math.PI * hertz(note);
    this.add(at, 0.7, volume, (_, t) => Math.sin(w * t) * Math.exp(-t * 7) + 0.3 * Math.sin(w * 2.76 * t) * Math.exp(-t * 28) + 0.16 * Math.sin(w * 5.4 * t) * Math.exp(-t * 60));
  }

  /** Senar dipetik (Karplus-Strong). Panjang senarnya bulat, jadi dibaca sedikit lebih cepat atau lambat supaya nadanya tepat. */
  pluck(at: number, note: number, volume: number, ring = 0.985): void {
    const period = this.rate / hertz(note);
    const n = Math.floor(period);
    const speed = (n + 0.5) / period;
    const string = new Float32Array(Math.ceil(0.8 * this.rate * speed) + n + 2);
    let soft = 0;
    for (let i = 0; i < n; i++) string[i] = soft += (this.hiss() - soft) * 0.45;
    for (let i = n; i < string.length; i++) string[i] = (string[i - n] + (string[i - n - 1] ?? 0)) * 0.5 * ring;
    this.add(at, 0.8, volume, (i, t) => {
      const k = Math.floor(i * speed);
      const part = i * speed - k;
      return (string[k] * (1 - part) + string[k + 1] * part) * Math.min(1, (0.8 - t) * 8);
    });
  }

  /** Tiupan kayu pendek, seperti fagot yang ikut mengendap-endap. */
  reed(at: number, note: number, volume: number): void {
    const w = 2 * Math.PI * hertz(note);
    this.add(at, 0.24, volume, (_, t) => (Math.sin(w * t) + 0.55 * Math.sin(2 * w * t) + 0.5 * Math.sin(3 * w * t) + 0.22 * Math.sin(5 * w * t)) * Math.min(1, t * 90) * Math.exp(-t * 7) * Math.min(1, (0.24 - t) * 25));
  }

  bass(at: number, note: number, volume: number, long = 6): void {
    const w = 2 * Math.PI * hertz(note);
    // Nada kedua dan ketiga membuat bas tetap terdengar di pengeras suara HP.
    this.add(at, 0.6, volume, (_, t) => (Math.sin(w * t) + 0.45 * Math.sin(2 * w * t) + 0.2 * Math.sin(3 * w * t)) * Math.exp(-t * long));
  }

  shaker(at: number, volume: number): void {
    let last = 0;
    this.add(at, 0.07, volume, (_, t) => {
      const now = this.hiss();
      const high = now - last;
      last = now;
      return high * Math.exp(-t * 60);
    });
  }

  block(at: number, volume: number, pitch = 940): void {
    this.add(at, 0.09, volume, (_, t) => Math.sin(2 * Math.PI * pitch * t) * Math.exp(-t * 55));
  }

  drum(at: number, volume: number): void {
    this.add(at, 0.3, volume, (_, t) => Math.sin(2 * Math.PI * (70 * t - 3.2 * Math.exp(-t * 22))) * Math.exp(-t * 14));
  }

  /** Terompet: nadanya tebal dan sedikit bergetar. `long` dalam detik. */
  horn(at: number, note: number, volume: number, long: number): void {
    const cycles = hertz(note) * WAVE;
    this.add(at, long + 0.08, volume, (_, t) => {
      const p = (cycles * t + 39 * Math.sin(34 * t) * Math.min(1, t * 4) + WAVE) & (WAVE - 1);
      // Nada tingginya menyusul sesaat, seperti tiupan.
      const bright = Math.min(1, t * 22) * (0.55 + 0.45 * Math.exp(-t * 5));
      return (ROUND[p] + bright * BRASS[p]) * 0.5 * Math.min(1, t * 70) * Math.min(1, Math.max(0, (long + 0.08 - t) * 14));
    });
  }

  /** Trombon yang nadanya diseret dari `note` ke `to`. */
  slide(at: number, note: number, to: number, volume: number, long: number): void {
    const bend = ((to - note) / 12) * Math.LN2 / long;
    const base = (hertz(note) * WAVE) / bend;
    this.add(at, long + 0.05, volume, (_, t) => {
      const p = Math.floor(base * (Math.exp(bend * t) - 1)) & (WAVE - 1);
      return (ROUND[p] + BRASS[p]) * 0.5 * Math.min(1, t * 60) * Math.min(1, Math.max(0, (long + 0.05 - t) * 20));
    });
  }

  /** Tepuk tangan ramai: beberapa tangan yang tidak persis bersamaan. */
  clap(at: number, volume: number): void {
    let low = 0;
    let band = 0;
    this.add(at, 0.2, volume, (_, t) => {
      const v = this.hiss();
      low += (v - low) * 0.5;
      band += (low - band) * 0.16;
      const hands = Math.exp(-t * 26) * 0.5 + [0, 0.011, 0.024].reduce((s, d) => s + (t >= d ? Math.exp(-(t - d) * 190) : 0), 0);
      return (low - band) * hands;
    });
  }

  cymbal(at: number, volume: number, long = 1.5): void {
    let last = 0;
    this.add(at, long, volume, (_, t) => {
      const now = this.hiss();
      const high = now - last;
      last = now;
      return high * Math.exp((-t * 5) / long) * Math.min(1, (long - t) * 8);
    });
  }

  /** Kendang: bunyi "tung" yang melengkung naik. */
  kendang(at: number, volume: number, pitch: number): void {
    this.add(at, 0.24, volume, (_, t) => Math.sin(2 * Math.PI * pitch * (t + 0.9 * t * t)) * Math.exp(-t * 15) + 0.4 * this.hiss() * Math.exp(-t * 220));
  }

  /** Padatkan hentakannya supaya keseluruhan lagunya bisa lebih keras. */
  squash(drive: number): void {
    const { samples } = this;
    const k = drive / Math.sqrt(samples.reduce((s, v) => s + v * v, 0) / samples.length);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.tanh(samples[i] * k);
  }

  /** Samakan kerasnya, dengan puncak yang tidak pernah pecah. */
  level(rms: number): Float32Array {
    const { samples } = this;
    let sum = 0;
    let top = 0;
    for (const v of samples) {
      sum += v * v;
      top = Math.max(top, Math.abs(v));
    }
    const k = Math.min(rms / Math.sqrt(sum / samples.length), 0.9 / top);
    for (let i = 0; i < samples.length; i++) samples[i] *= k;
    return samples;
  }

  private add(beat: number, seconds: number, volume: number, sound: Sound): void {
    const { samples, rate } = this;
    const from = Math.round(beat * this.beat * rate);
    const n = Math.floor(seconds * rate);
    for (let i = 0; i < n; i++) samples[(from + i) % samples.length] += sound(i, i / rate) * volume * Math.min(1, i / 40);
  }
}

/** Ketukan setengah sedikit terlambat, supaya mengayun. */
const swung = (half: number, swing: number) => Math.floor(half / 2) + (half % 2 ? 0.5 + swing : 0);

function melody(tape: Tape, song: [string, string][], swing: number, volume: number): void {
  song.forEach(([, line], bar) => line.split(' ').forEach((n, i) => {
    if (n !== '.') tape.bamboo(bar * 4 + swung(i, swing), midi(n), volume * (i % 4 ? 0.85 : 1));
  }));
}

/** Akor yang berlaku di tiap setengah birama. */
const chordAt = (song: [string, string][], bar: number, second: boolean) => {
  const [a, b = a] = song[bar][0].split(' ');
  return CHORDS[(second ? b : a) as Chord];
};

export function tune(name: Tune, rate = TUNE_RATE): Float32Array {
  if (name === 'home') {
    const swing = 0.12;
    const tape = new Tape(rate, 60 / 108, HOME.length * 4);
    melody(tape, HOME, swing, 0.5);
    for (let bar = 0; bar < HOME.length; bar++) for (const half of [0, 1]) {
      const [low, fifth, ...notes] = chordAt(HOME, bar, half === 1);
      const at = bar * 4 + half * 2;
      tape.bass(at, half && !HOME[bar][0].includes(' ') ? fifth : low, 0.36);
      notes.forEach((n, i) => tape.pluck(at + 1 + i * 0.025, n, 0.3));
      if (half) notes.forEach((n, i) => tape.pluck(at + swung(3, swing) + (2 - i) * 0.025, n, 0.18));
      tape.block(at + 1, 0.12);
      for (let i = 0; i < 4; i++) tape.shaker(at + swung(i, swing), i % 2 ? 0.07 : 0.04);
    }
    return tape.level(0.12);
  }
  if (name === 'grip') return grip(rate);
  if (name === 'dance') return polka(rate);
  if (name === 'feast') return feast(rate);
  const tape = new Tape(rate, YARD_BEAT, YARD.length * 4);
  if (name === 'yard') {
    melody(tape, YARD, YARD_SWING, 0.42);
    for (let bar = 0; bar < YARD.length; bar++) {
      const at = bar * 4;
      const merry = bar > 7 && bar < 16;
      for (const half of [0, 1]) {
        const [low, fifth, ...notes] = chordAt(YARD, bar, half === 1);
        // Langkah jinjit di ketukan, petikan kecil di selanya.
        tape.pluck(at + half * 2, (half && !YARD[bar][0].includes(' ') ? fifth : low) + 12, 0.46, 0.97);
        tape.bass(at + half * 2, low, 0.2, 9);
        notes.forEach((n, i) => tape.pluck(at + half * 2 + 1 + i * 0.02, n, 0.2, 0.972));
        if (merry) notes.forEach((n, i) => tape.pluck(at + half * 2 + swung(3, YARD_SWING) + i * 0.02, n, 0.12, 0.972));
      }
      for (let i = 0; i < 8; i++) if (i % 2 || merry) tape.shaker(at + swung(i, YARD_SWING), i % 2 ? 0.06 : 0.03);
      tape.block(at + 1, 0.08, 760);
      tape.block(at + 3, 0.09, 980);
      if (bar % 4 === 3) tape.block(at + swung(7, YARD_SWING), 0.1, 1180);
      REPLY[bar]?.split(' ').forEach((n, i) => {
        if (n !== '.') tape.reed(at + swung(i, YARD_SWING), midi(n), 0.2);
      });
    }
    return tape.level(0.1);
  }
  for (let bar = 0; bar < YARD.length; bar++) {
    const at = bar * 4;
    for (let i = 0; i < 8; i++) {
      const [low] = chordAt(YARD, bar, i > 3);
      const beat = at + swung(i, YARD_SWING);
      tape.bass(beat, low + (i % 4 === 3 ? 12 : 0), i % 2 ? 0.3 : 0.42, 11);
      tape.shaker(beat, i % 2 ? 0.16 : 0.09);
      if (i % 2) tape.kendang(beat, 0.24, i % 4 === 3 ? 330 : 240);
    }
    tape.drum(at, 0.7);
    tape.drum(at + 2, 0.6);
    tape.drum(at + swung(7, YARD_SWING), 0.4);
  }
  return tape.level(0.12);
}

/** Satu ketukan sama dengan satu detik, supaya pas dengan babak adegannya. */
function grip(rate: number): Float32Array {
  const tape = new Tape(rate, 1, GRIP.end);
  // Dua nada berhimpitan yang makin rapat selama terjepit, dengan kendang dan sentakan terompet.
  for (let at = 0.05, n = 0; at < GRIP.toss - 0.05; at += 0.3 - at * 0.09, n++) {
    const up = at / GRIP.toss;
    tape.pluck(at, n % 2 ? 53 : 52, 0.4 + up * 0.3, 0.97);
    tape.bass(at, n % 2 ? 41 : 40, 0.35 + up * 0.2, 9);
    tape.horn(at, n % 2 ? 53 : 52, 0.14 + up * 0.16, 0.08);
    tape.kendang(at, 0.24 + up * 0.2, n % 2 ? 330 : 240);
    if (n % 2) tape.clap(at, 0.3 + up * 0.4);
    else tape.drum(at, 0.6 + up * 0.3);
  }
  // Terlempar: tangga nada naik diiringi gulungan drum sampai paruhnya menutup.
  const steps = 14;
  const rise = GRIP.snap - GRIP.toss;
  for (let i = 0; i < steps; i++) {
    const at = GRIP.toss + (i / steps) * rise;
    tape.bamboo(at, 64 + i, 0.3 + i * 0.025);
    tape.horn(at, 52 + i, 0.16 + i * 0.014, 0.07);
    tape.kendang(at, 0.2 + i * 0.022, 230 + i * 14);
    tape.kendang(at + rise / steps / 2, 0.14 + i * 0.022, 230 + i * 14);
    tape.shaker(at, 0.1 + i * 0.014);
    if (i % 2 === 0) tape.drum(at, 0.4 + i * 0.035);
  }
  tape.drum(GRIP.snap, 1.2);
  tape.bass(GRIP.snap, 33, 0.7, 5);
  tape.cymbal(GRIP.snap, 0.55, 0.9);
  for (const n of [45, 52, 57]) tape.horn(GRIP.snap, n, 0.2, 0.12);
  // Menelan: dua seretan trombon mengejek, lalu aba-aba naik ke lagu joget.
  tape.slide(GRIP.snap + 0.24, 58, 55, 0.36, 0.16);
  tape.slide(GRIP.snap + 0.47, 56, 50, 0.4, 0.2);
  [55, 57, 59].forEach((n, i) => {
    const at = GRIP.end - (3 - i) * (DANCE_BEAT / 2);
    tape.horn(at, n, 0.3 + i * 0.05, 0.11);
    tape.bamboo(at, n + 12, 0.2);
    tape.clap(at, 0.55 + i * 0.12);
    tape.kendang(at, 0.35, 240 + i * 50);
  });
  tape.squash(0.26);
  return tape.level(0.16);
}

/** Terompet yang meniup lagunya satu oktaf di bawah bambu. */
function brass(tape: Tape, song: [string, string][], beat: number, volume: number): void {
  song.forEach(([, line], bar) => {
    const notes = line.split(' ');
    notes.forEach((n, i) => {
      if (n === '.') return;
      let rest = 1;
      while (i + rest < 8 && notes[i + rest] === '.') rest++;
      tape.horn(bar * 4 + i / 2, midi(n) - 12, volume, Math.min(rest, 3) * beat * 0.5 * 0.85);
    });
  });
}

function polka(rate: number): Float32Array {
  const tape = new Tape(rate, DANCE_BEAT, DANCE.length * 4);
  melody(tape, DANCE, 0, 0.42);
  brass(tape, DANCE, DANCE_BEAT, 0.3);
  for (let bar = 0; bar < DANCE.length; bar++) {
    // Sama dengan babak di dance.ts: maju mundur, goyang pantat, putar, tendang.
    const part = bar % 4;
    for (let i = 0; i < 4; i++) {
      const at = bar * 4 + i;
      const [low, fifth, ...notes] = chordAt(DANCE, bar, i > 1);
      const split = DANCE[bar][0].includes(' ');
      // Um-pah: tuba di ketukan, akor terompet di sela.
      tape.drum(at, i % 2 ? 0.6 : 1);
      tape.bass(at, i % 2 && !split ? fifth : low, 0.46, 7);
      tape.horn(at, (i % 2 && !split ? fifth : low) - (low > 47 ? 12 : 0), 0.2, 0.15);
      notes.forEach((n, j) => {
        tape.horn(at + 0.5, n, 0.09, 0.1);
        tape.pluck(at + 0.5 + j * 0.02, n + 12, 0.22, 0.975);
      });
      if (i % 2) tape.clap(at, 1);
      if (part === 1) tape.clap(at + 0.5, 0.45);
      for (let j = 0; j < 4; j++) tape.shaker(at + j / 4, (j === 2 ? 0.17 : 0.08) + (part === 2 ? (i * 4 + j) * 0.006 : 0));
      if (part === 3 && i > 1) for (let j = 0; j < 4; j++) tape.kendang(at + j / 4, 0.34 + ((i - 2) * 4 + j) * 0.03, 400 - ((i - 2) * 4 + j) * 24);
      else {
        tape.kendang(at + 0.5, 0.28, i % 2 ? 330 : 240);
        tape.kendang(at + 0.75, 0.34, i % 2 ? 230 : 320);
        tape.block(at + 0.25, 0.1, i % 2 ? 1180 : 880);
      }
    }
    if (part === 0 || part === 2) tape.cymbal(bar * 4, part ? 0.32 : 0.46);
    if (part === 3) {
      tape.cymbal(bar * 4 + 3, 0.4, 0.8);
      tape.clap(bar * 4 + 3.5, 0.8);
    }
  }
  tape.squash(0.3);
  return tape.level(0.17);
}

function feast(rate: number): Float32Array {
  const tape = new Tape(rate, FEAST_BEAT, FEAST.length * 4);
  melody(tape, FEAST, 0, 0.4);
  brass(tape, FEAST, FEAST_BEAT, 0.3);
  for (let bar = 0; bar < FEAST.length; bar++) {
    const fill = bar % 4 === 3;
    for (let i = 0; i < 4; i++) {
      const at = bar * 4 + i;
      const [low, fifth, ...chord] = chordAt(FEAST, bar, i > 1);
      tape.drum(at, i % 2 ? 0.55 : 0.95);
      tape.bass(at, i % 2 && !FEAST[bar][0].includes(' ') ? fifth : low, 0.4, 7);
      tape.bass(at + 0.5, low + 12, 0.2, 10);
      if (i % 2) tape.clap(at, 0.95);
      // Akor pendek di sela ketukan membuat lagunya melonjak.
      chord.forEach((n, j) => {
        tape.horn(at + 0.5, n, 0.085, 0.11);
        tape.pluck(at + 0.5 + j * 0.02, n + 12, 0.24, 0.975);
      });
      for (let j = 0; j < 4; j++) tape.shaker(at + j / 4, j === 2 ? 0.17 : 0.08);
      if (!fill || i < 2) {
        tape.kendang(at + 0.5, 0.26, i % 2 ? 330 : 240);
        tape.kendang(at + 0.75, 0.34, i % 2 ? 230 : 320);
      } else for (let j = 0; j < 4; j++) tape.kendang(at + j / 4, 0.36 + ((i - 2) * 4 + j) * 0.035, 380 - ((i - 2) * 4 + j) * 24);
    }
    if (fill) for (const k of [3, 3.5]) tape.clap(bar * 4 + k, 0.8);
    if (bar % 4 === 0) tape.cymbal(bar * 4, 0.42);
  }
  tape.squash(0.3);
  return tape.level(0.17);
}
