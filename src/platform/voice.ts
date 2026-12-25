/**
 * Suara cadangan kalau rekaman ayam gagal dimuat. Dihitung per sampel: denyut pita suara yang tidak rata, desah, lalu tiga resonansi
 * paruh yang ikut membuka dan menutup. Hasilnya sampel mono dengan puncak 0,9.
 */
export const CALLS = ['cluck', 'petok', 'angry', 'wonder', 'croon', 'squawk', 'crow'] as const;
export type Call = (typeof CALLS)[number];

/** Titik kontur: posisi 0 sampai 1 di dalam suku kata, lalu nilainya. */
type Curve = [number, number][];

interface Syllable {
  at: number;
  length: number;
  /** Nada dasar dalam Hz. */
  pitch: Curve;
  /** Bukaan paruh: 0 tertutup "o", 1 terbuka lebar "a". */
  beak: Curve;
  volume: number;
  /** Serak: 0 bersih, 1 pecah. */
  rough: number;
  breath: number;
  /** Letupan "p" di awal dan penutupan mendadak "k" di akhir. */
  pop?: number;
  stop?: boolean;
  /** Getar "krrr" dalam Hz. */
  trill?: number;
}

type Rng = () => number;

const between = (rng: Rng, a: number, b: number) => a + (b - a) * rng();

function sample(curve: Curve, t: number): number {
  for (let i = 1; i < curve.length; i++) {
    const [t1, v1] = curve[i];
    if (t > t1) continue;
    const [t0, v0] = curve[i - 1];
    const k = (t - t0) / Math.max(1e-6, t1 - t0);
    return v0 + (v1 - v0) * k * k * (3 - 2 * k);
  }
  return curve[curve.length - 1][1];
}

/** "Pok": pendek, nada jatuh, paruh membuka lalu menutup. */
function pok(rng: Rng, at: number, volume: number, pitch: number, hard: number): Syllable {
  const p = pitch * between(rng, 0.94, 1.06);
  return {
    at,
    length: between(rng, 0.07, 0.095),
    pitch: [[0, p * 0.86], [0.25, p * 1.12], [1, p * 0.68]],
    beak: [[0, 0.05], [0.35, 0.3 + hard * 0.25], [1, 0.05]],
    volume: volume * between(rng, 0.85, 1),
    rough: 0.2 + hard * 0.35,
    breath: 0.12 + hard * 0.1,
    pop: 0.35 + hard * 0.5,
    stop: true,
  };
}

/** "Pe-TOOOK": suku pendek, lalu nada melompat tinggi dan pecah. */
function petok(rng: Rng, at: number, length: number, peak: number, rough: number): Syllable[] {
  const p = peak * between(rng, 0.94, 1.06);
  const gap = between(rng, 0.085, 0.105);
  return [
    { at, length: 0.065, pitch: [[0, p * 0.55], [1, p * 0.68]], beak: [[0, 0.2], [1, 0.45]], volume: 0.6, rough: 0.35, breath: 0.2, pop: 0.7 },
    {
      at: at + gap,
      length,
      pitch: [[0, p * 0.72], [0.1, p], [0.45, p * 0.93], [0.8, p * 0.76], [1, p * 0.5]],
      beak: [[0, 0.25], [0.18, 1], [0.6, 0.75], [1, 0.1]],
      volume: 1,
      rough,
      breath: 0.22,
      pop: 0.9,
      stop: true,
    },
  ];
}

function phrase(call: Call, rng: Rng): Syllable[] {
  const notes: Syllable[] = [];
  let at = 0;
  if (call === 'cluck') {
    for (let i = 0, n = 1 + Math.floor(rng() * 3); i < n; i++, at += between(rng, 0.2, 0.38)) notes.push(pok(rng, at, 0.8, 390, 0));
  } else if (call === 'croon') {
    const length = between(rng, 0.45, 0.8);
    notes.push({ at, length, pitch: [[0, 300], [0.4, 355], [1, 270]], beak: [[0, 0], [0.5, 0.18], [1, 0]], volume: 1, rough: 0.8, breath: 0.12, trill: between(rng, 19, 24) });
  } else if (call === 'wonder') {
    notes.push(pok(rng, 0, 0.7, 420, 0.2));
    notes.push({ at: 0.19, length: between(rng, 0.32, 0.45), pitch: [[0, 390], [0.5, 470], [1, 640]], beak: [[0, 0.1], [0.7, 0.5], [1, 0.3]], volume: 1, rough: 0.45, breath: 0.15, pop: 0.4 });
  } else if (call === 'petok') {
    for (let i = 0; i < 3; i++, at += between(rng, 0.13, 0.17)) notes.push(pok(rng, at, 0.55 + i * 0.08, 440 + i * 25, 0.5));
    notes.push(...petok(rng, at + 0.02, between(rng, 0.42, 0.55), 900, 0.5));
  } else if (call === 'angry') {
    for (let i = 0, n = 2 + Math.floor(rng() * 2); i < n; i++, at += between(rng, 0.14, 0.18)) notes.push(pok(rng, at, 0.8, 510, 1));
    notes.push(...petok(rng, at + 0.01, between(rng, 0.2, 0.3), 820, 0.9));
  } else if (call === 'squawk') {
    const p = between(rng, 780, 960);
    notes.push({ at, length: between(rng, 0.26, 0.4), pitch: [[0, p * 0.7], [0.12, p], [0.6, p * 0.88], [1, p * 0.55]], beak: [[0, 0.3], [0.15, 1], [0.7, 0.9], [1, 0.2]], volume: 1, rough: 1, breath: 0.4, pop: 1, stop: true });
  } else {
    // "Ku-ku-ru-yuuuuk"
    notes.push({ at: 0, length: 0.17, pitch: [[0, 430], [0.4, 560], [1, 520]], beak: [[0, 0.1], [0.5, 0.45], [1, 0.2]], volume: 0.75, rough: 0.35, breath: 0.12, pop: 0.6 });
    notes.push({ at: 0.23, length: 0.13, pitch: [[0, 600], [1, 680]], beak: [[0, 0.2], [0.5, 0.55], [1, 0.3]], volume: 0.8, rough: 0.3, breath: 0.12, pop: 0.6 });
    notes.push({ at: 0.4, length: 0.26, pitch: [[0, 700], [0.4, 860], [1, 800]], beak: [[0, 0.3], [0.5, 0.9], [1, 0.5]], volume: 0.95, rough: 0.35, breath: 0.12 });
    notes.push({ at: 0.69, length: between(rng, 0.9, 1.15), pitch: [[0, 780], [0.12, 930], [0.55, 850], [0.85, 640], [1, 400]], beak: [[0, 0.4], [0.2, 1], [0.7, 0.8], [1, 0.05]], volume: 1, rough: 0.45, breath: 0.15 });
  }
  return notes;
}

/** Resonansi yang frekuensinya boleh berubah tiap sampel tanpa bunyi klik. */
class Band {
  private a = 0;
  private b = 0;
  run(x: number, freq: number, q: number, rate: number): number {
    const g = Math.tan((Math.PI * Math.min(freq, rate * 0.45)) / rate);
    const k = 1 / q;
    const v1 = (this.a + g * (x - this.b)) / (1 + g * (g + k));
    const v2 = this.b + g * v1;
    this.a = 2 * v1 - this.a;
    this.b = 2 * v2 - this.b;
    return v1 * k;
  }
}

function sing(out: Float32Array, note: Syllable, rate: number, rng: Rng): void {
  const from = Math.floor(note.at * rate);
  const n = Math.floor(note.length * rate);
  const ring = Math.floor(0.03 * rate);
  const bands = [new Band(), new Band(), new Band()];
  let phase = 1;
  let odd = false;
  let pulse = 1;
  let drift = 0;
  let open = 0.45;
  let low = 0;
  let flutter = 0;
  for (let i = 0; i < n + ring && from + i < out.length; i++) {
    const t = Math.min(1, i / n);
    const s = i / rate;
    if (phase >= 1) {
      phase -= 1;
      odd = !odd;
      drift = drift * 0.75 + (rng() * 2 - 1) * (0.012 + note.rough * 0.035);
      // Denyut berselang lemah membuat serak "krrk" khas ayam, bukan getar yang teratur.
      pulse = 1 - note.rough * (odd ? 0.5 * rng() : 0.15 * rng());
      open = 0.42 + note.rough * 0.12 * (rng() - 0.5);
    }
    phase += (sample(note.pitch, t) * (1 + drift)) / rate;
    if (note.trill) flutter += (note.trill * (1 + drift * 3)) / rate;
    const shake = note.trill ? 0.25 + 0.75 * Math.abs(Math.sin(Math.PI * flutter)) : 1;
    const attack = Math.min(1, s / 0.006);
    const fade = note.stop ? Math.min(1, (n - i) / (0.007 * rate)) : Math.min(1, (1 - t) / 0.25);
    const env = i < n ? attack * Math.max(0, fade) * (1 - 0.25 * t) * shake : 0;
    // Pita suara menutup mendadak di ujung denyut; di situlah nada atasnya lahir.
    const x = phase / open;
    const flow = x < 1 ? (2 * x - 3 * x * x) * pulse : 0;
    const white = rng() * 2 - 1;
    const air = white * note.breath * (x < 1 ? 1 : 0.35);
    const burst = note.pop && s < 0.012 ? white * note.pop * (1 - s / 0.012) * 1.2 : 0;
    low += ((flow + air) * env - low) * 0.72;
    const src = low + burst;
    const beak = sample(note.beak, t);
    const y =
      bands[0].run(src, 720 + 620 * beak, 3.2, rate) +
      bands[1].run(src, 1500 + 1150 * beak, 4.5, rate) * (0.5 + 0.45 * beak) +
      bands[2].run(src, 3300 + 700 * beak, 5, rate) * (0.16 + 0.34 * beak) +
      src * 0.1;
    // Tenggorokan yang dipaksa ikut jenuh.
    out[from + i] += Math.tanh(y * (1.4 + note.rough)) * note.volume;
  }
}

/** Satu ucapan utuh. `rng` menentukan variasinya. */
export function voice(call: Call, rate: number, rng: Rng = Math.random): Float32Array<ArrayBuffer> {
  const notes = phrase(call, rng);
  const last = notes[notes.length - 1];
  const dry = new Float32Array(Math.ceil((last.at + last.length + 0.18) * rate));
  for (const n of notes) sing(dry, n, rate, rng);
  // Pantulan tipis dari pagar dan tembok supaya terdengar di luar ruangan.
  const out = new Float32Array(dry.length);
  let soft = 0;
  let peak = 0;
  const d1 = Math.floor(0.031 * rate);
  const d2 = Math.floor(0.067 * rate);
  for (let i = 0; i < out.length; i++) {
    const echo = (i >= d1 ? dry[i - d1] * 0.2 : 0) + (i >= d2 ? dry[i - d2] * 0.13 : 0);
    soft += (echo - soft) * 0.3;
    out[i] = dry[i] + soft;
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < out.length; i++) out[i] *= 0.9 / peak;
  return out;
}
