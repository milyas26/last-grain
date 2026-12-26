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
const YARD: [string, string][] = [
  ['Am', 'A4 . C5 . E5 . . .'], ['Am', 'D#5 E5 . C5 . . . .'], ['Dm', 'D5 . F5 . A5 . . .'], ['E', 'G#5 . E5 . B4 . . .'],
  ['Am', 'A4 . C5 . E5 . C5 .'], ['F', 'F5 . E5 C5 . . . .'], ['E', 'B4 . D5 . G#4 . . .'], ['Am', 'A4 . . . . . . .'],
  ['C', 'G5 . E5 . C5 . . .'], ['G', 'D5 . B4 . . . . .'], ['Am', 'C5 . E5 . A5 . . .'], ['Em', 'G5 . . E5 . . . .'],
  ['F', 'A5 . F5 . C5 . . .'], ['Dm', 'F5 . D5 . A4 . . .'], ['E', 'G#4 . B4 . D5 . E5 .'], ['E', '. . . . E5 . D#5 .'],
];
/** Polka minor: riang, tapi akor E dan nada yang terus naik di akhir membuatnya tetap was-was. */
const DANCE: [string, string][] = [
  ['Am', 'A4 C5 E5 C5 A5 . E5 .'], ['E', 'G#5 E5 B4 E5 G#5 . E5 .'], ['Am', 'A5 . G#5 A5 C6 . A5 .'], ['E', 'B5 A5 G#5 F5 E5 . . .'],
  ['Am', 'A4 C5 E5 C5 A5 . E5 .'], ['Dm', 'F5 A5 D6 A5 F5 . D5 .'], ['E', 'E5 F5 G#5 B5 D6 . B5 .'], ['Am', 'A5 . E5 . A5 . . .'],
  ['C', 'G5 . E5 G5 C6 . G5 .'], ['G', 'B5 . G5 B5 D6 . . .'], ['F', 'C6 . A5 F5 A5 . C6 .'], ['C', 'G5 . E5 . C5 . . .'],
  ['Dm', 'D5 F5 A5 F5 D6 . A5 .'], ['Am', 'C6 B5 A5 E5 C5 . E5 .'], ['E', 'E5 . F5 . F#5 . G5 .'], ['E', 'G#5 . B5 . D6 . E6 .'],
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
  const tape = new Tape(rate, 60 / 94, YARD.length * 4);
  if (name === 'yard') {
    melody(tape, YARD, 0.06, 0.42);
    for (let bar = 0; bar < YARD.length; bar++) {
      const [low, fifth, ...notes] = chordAt(YARD, bar, false);
      // Berjingkat: dua langkah, lalu diam mendengarkan.
      tape.pluck(bar * 4, low + 12, 0.5, 0.97);
      tape.pluck(bar * 4 + 1, fifth + 12, 0.36, 0.97);
      tape.pluck(bar * 4 + 2, low + 12, 0.44, 0.97);
      tape.bass(bar * 4, low, 0.2, 9);
      notes.forEach((n, i) => tape.pluck(bar * 4 + 3 + i * 0.03, n, 0.14, 0.975));
      if (bar % 2) tape.block(bar * 4 + 3.5, 0.1, 760);
    }
    return tape.level(0.1);
  }
  for (let bar = 0; bar < YARD.length; bar++) {
    const [low] = chordAt(YARD, bar, false);
    for (let i = 0; i < 8; i++) {
      tape.bass(bar * 4 + i / 2, low + (i % 4 === 3 ? 12 : 0), i % 2 ? 0.3 : 0.42, 11);
      tape.shaker(bar * 4 + i / 2, i % 2 ? 0.16 : 0.09);
      if (i % 2) tape.block(bar * 4 + i / 2, 0.16, i % 4 === 3 ? 1180 : 880);
    }
    tape.drum(bar * 4, 0.7);
    tape.drum(bar * 4 + 2, 0.6);
    tape.drum(bar * 4 + 3.5, 0.4);
  }
  return tape.level(0.12);
}

/** Satu ketukan sama dengan satu detik, supaya pas dengan babak adegannya. */
function grip(rate: number): Float32Array {
  const tape = new Tape(rate, 1, GRIP.end);
  // Dua nada berhimpitan yang makin rapat selama terjepit.
  for (let at = 0.05, n = 0; at < GRIP.toss; at += 0.3 - at * 0.09, n++) {
    tape.pluck(at, n % 2 ? 53 : 52, 0.4 + at * 0.15, 0.97);
    tape.bass(at, n % 2 ? 41 : 40, 0.3 + at * 0.1, 9);
    if (n % 2) tape.block(at, 0.12 + at * 0.05, 760);
  }
  // Terlempar: tangga nada naik sampai paruhnya menutup.
  const steps = 14;
  for (let i = 0; i < steps; i++) {
    const at = GRIP.toss + (i / steps) * (GRIP.snap - GRIP.toss);
    tape.bamboo(at, 64 + i, 0.3 + i * 0.025);
    tape.shaker(at, 0.08 + i * 0.012);
    if (i % 2 === 0) tape.drum(at, 0.3 + i * 0.03);
  }
  tape.drum(GRIP.snap, 1);
  tape.bass(GRIP.snap, 33, 0.7, 5);
  // Hening selama menelan, lalu tiga ketukan aba-aba.
  for (let i = 3; i > 0; i--) tape.block(GRIP.end - i * (DANCE_BEAT / 2), 0.4, i === 1 ? 1180 : 880);
  return tape.level(0.13);
}

function polka(rate: number): Float32Array {
  const tape = new Tape(rate, DANCE_BEAT, DANCE.length * 4);
  melody(tape, DANCE, 0, 0.42);
  for (let bar = 0; bar < DANCE.length; bar++) {
    const [low, fifth, ...notes] = chordAt(DANCE, bar, false);
    const last = bar >= DANCE.length - 2;
    for (let i = 0; i < 4; i++) {
      const at = bar * 4 + i;
      tape.drum(at, i % 2 ? 0.4 : 0.65);
      if (i % 2) notes.forEach((n, j) => tape.pluck(at + j * 0.02, n, 0.3, 0.975));
      else tape.bass(at, i ? fifth : low, 0.42, 7);
      tape.pluck(at + 0.5, low + 12, 0.22, 0.96);
      tape.block(at + 0.5, 0.13, i === 3 ? 1180 : 880);
      for (let j = 0; j < 4; j++) tape.shaker(at + j / 4, (j % 2 ? 0.05 : 0.09) + (last ? (at % 8) * 0.014 : 0));
    }
  }
  return tape.level(0.12);
}

function feast(rate: number): Float32Array {
  const tape = new Tape(rate, FEAST_BEAT, FEAST.length * 4);
  melody(tape, FEAST, 0, 0.4);
  FEAST.forEach(([, line], bar) => {
    const notes = line.split(' ');
    notes.forEach((n, i) => {
      if (n === '.') return;
      let rest = 1;
      while (i + rest < 8 && notes[i + rest] === '.') rest++;
      tape.horn(bar * 4 + i / 2, midi(n) - 12, 0.3, Math.min(rest, 3) * FEAST_BEAT * 0.5 * 0.85);
    });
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
  });
  tape.squash(0.3);
  return tape.level(0.17);
}
