/**
 * Musik latar, dihitung per sampel saat halaman dibuka supaya tidak ada berkas yang perlu diunduh.
 * Bunyinya bilah bambu, petikan, dan perkusi kecil. Ekor nada di akhir lagu dilipat ke awal, jadi sambungannya tidak terdengar.
 */
export const TUNES = ['home', 'yard', 'rush'] as const;
/** home: beranda dan ruang tunggu. yard: saat main. rush: lapisan di atas yard saat dikejar, panjangnya persis sama. */
export type Tune = (typeof TUNES)[number];
export const TUNE_RATE = 24000;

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

const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function midi(name: string): number {
  return STEPS[name[0]] + (name.includes('#') ? 1 : 0) + (Number(name[name.length - 1]) + 1) * 12;
}

/** Acak yang selalu sama, supaya lagunya juga selalu sama. */
function noise(seed: number): () => number {
  let a = seed;
  return () => ((a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 2 ** 31) - 1;
}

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
