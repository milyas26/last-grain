import type { Sfx } from './audio';

const RATE = 24000;
/** Keras hujan dan angin salju. Pelan, supaya langkah ayam tetap terdengar. */
const LEVEL = { rain: 0.5, snow: 0.5 };
type Kind = keyof typeof LEVEL;

/** Suara cuaca yang berputar tanpa sambungan terdengar. */
export function hum(kind: Kind, rate = RATE): Float32Array {
  const long = kind === 'rain' ? 5 : 8;
  const n = long * rate;
  const out = new Float32Array(n);
  let low = 0;
  let deep = 0;
  // Putaran pertama hanya memanaskan saringannya, supaya ujungnya bertemu awalnya.
  const hiss = Float32Array.from({ length: n }, () => Math.random() * 2 - 1);
  for (let i = 0; i < n * 2; i++) {
    const k = i % n;
    const t = k / rate;
    if (kind === 'rain') {
      low += (hiss[k] - low) * 0.42;
      deep += (low - deep) * 0.05;
      out[k] = (low - deep * 0.7) * 0.075;
    } else {
      const gust = 0.5 + 0.3 * Math.sin((2 * Math.PI * t) / long) + 0.2 * Math.sin((6 * Math.PI * t) / long + 1);
      low += (hiss[k] - low) * (0.025 + gust * 0.03);
      deep += (low - deep) * 0.012;
      out[k] = (low - deep) * gust * 0.42;
    }
  }
  // Tetes yang jatuh dekat telinga.
  if (kind === 'rain') for (let d = 0; d < 170; d++) {
    const from = Math.floor(Math.random() * n);
    const w = 2 * Math.PI * (900 + Math.random() * 2600);
    const loud = 0.02 + Math.random() ** 3 * 0.09;
    for (let i = 0; i < rate * 0.04; i++) {
      const t = i / rate;
      out[(from + i) % n] += Math.sin(w * (t + 3 * t * t)) * Math.exp(-t * 150) * Math.min(1, i / 12) * loud;
    }
  }
  return out;
}

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  air: BiquadFilterNode;
}

/** Bunyi hujan dan angin, mengikuti cuaca yang sedang terlihat. */
export class Ambience {
  /** Pengali keras selama suara antar pemain menyala. */
  duck = 1;
  /** Volume dari pengaturan, 1 berarti biasa. */
  volume = 1;
  private readonly buffers: Partial<Record<Kind, AudioBuffer>> = {};
  private readonly voices: Partial<Record<Kind, Voice>> = {};

  constructor(private readonly sfx: Sfx) {}

  /** `under` pemain sedang di bawah daun, jadi suaranya teredam. */
  update(air: { rain: number; snow: number }, under: boolean): void {
    if (!this.sfx.deck) return;
    this.set('rain', air.rain, under);
    this.set('snow', air.snow, under);
  }

  private set(kind: Kind, amount: number, under: boolean): void {
    const { ctx, bus } = this.sfx.deck!;
    const level = this.sfx.enabled ? amount * LEVEL[kind] : 0;
    let v = this.voices[kind];
    if (level < 0.005) {
      if (!v) return;
      v.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      v.source.stop(ctx.currentTime + 1.2);
      delete this.voices[kind];
      return;
    }
    if (!v) {
      const source = ctx.createBufferSource();
      source.buffer = this.load(kind, ctx);
      source.loop = true;
      const air = ctx.createBiquadFilter();
      air.type = 'lowpass';
      air.frequency.value = 9000;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(air).connect(gain).connect(bus);
      source.onended = () => gain.disconnect();
      source.start();
      this.voices[kind] = v = { source, gain, air };
    }
    v.gain.gain.setTargetAtTime(level * this.duck * this.volume * (under ? 0.75 : 1), ctx.currentTime, 0.3);
    v.air.frequency.setTargetAtTime(under ? 1100 : 9000, ctx.currentTime, 0.12);
  }

  private load(kind: Kind, ctx: AudioContext): AudioBuffer {
    let b = this.buffers[kind];
    if (!b) {
      const samples = hum(kind);
      b = this.buffers[kind] = ctx.createBuffer(1, samples.length, RATE);
      b.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
    }
    return b;
  }
}
