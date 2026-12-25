import { CUTS, RECORDINGS } from './recordings';
import { CALLS, voice, type Call } from './voice';

/** Letak sumber suara terhadap pemain: 1 dekat, dan -1 kiri sampai 1 kanan. */
export interface Spot {
  gain: number;
  pan: number;
}
const HERE: Spot = { gain: 1, pan: 0 };

/** Banyak rekaan per ucapan kalau suara cadangan yang dipakai. */
const TAKES = 4;

/** Suara ayam memakai rekaman asli, dengan suara sintetis sebagai cadangan. Efek lain disintesis. */
export class Sfx {
  enabled = true;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private readonly takes: Partial<Record<Call, AudioBuffer[]>> = {};
  /** Rekaman ayam, diambil sejak halaman dibuka supaya siap saat ayam pertama keluar. */
  private readonly file: Promise<ArrayBuffer | null> = fetch(RECORDINGS)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .catch(() => null);

  /** Panggil dari dalam gestur pengguna. */
  unlock(): void {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.out = this.ctx.createGain();
        this.out.gain.value = 0.5;
        // Beberapa ayam bersuara bersamaan tidak boleh pecah.
        const limit = this.ctx.createDynamicsCompressor();
        limit.threshold.value = -14;
        limit.ratio.value = 8;
        this.out.connect(limit).connect(this.ctx.destination);
        this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        void this.load();
      }
      void this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
    }
  }

  private async load(): Promise<void> {
    const ctx = this.ctx!;
    try {
      const file = await this.file;
      if (!file) throw new Error('Rekaman ayam tidak bisa diambil');
      const all = await ctx.decodeAudioData(file);
      const rate = all.sampleRate;
      for (const call of CALLS) {
        this.takes[call] = CUTS[call].map(([start, length]) => {
          // Sedikit ekor: sebagian browser menggeser isi MP3 beberapa milidetik.
          const samples = all.getChannelData(0).slice(Math.floor(start * rate), Math.floor((start + length + 0.06) * rate));
          const take = ctx.createBuffer(1, samples.length, rate);
          take.copyToChannel(samples, 0);
          return take;
        });
      }
    } catch {
      this.warm();
    }
  }

  /** Buat semua ucapan cadangan sedikit demi sedikit di awal, supaya tidak menyendat saat dikejar. */
  private warm(n = 0): void {
    if (n >= CALLS.length * TAKES) return;
    try {
      this.record(CALLS[n % CALLS.length]);
    } catch {
      return;
    }
    setTimeout(() => this.warm(n + 1), 30);
  }

  private record(call: Call): void {
    const ctx = this.ctx!;
    const samples = voice(call, ctx.sampleRate);
    const take = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    take.copyToChannel(samples, 0);
    (this.takes[call] ??= []).push(take);
  }

  suspend(): void {
    void this.ctx?.suspend().catch(() => {});
  }

  jump(): void {
    this.tone('triangle', 320, 760, 0.16, 0.22);
  }

  squeak(): void {
    this.tone('sine', 900, 1500, 0.09, 0.2);
    this.tone('sine', 1100, 1800, 0.11, 0.2, 0.12);
  }

  join(): void {
    this.tone('triangle', 660, 680, 0.09, 0.2);
    this.tone('triangle', 990, 1010, 0.14, 0.2, 0.08);
  }

  /**
   * Satu ucapan ayam. `tone` di bawah 1 berarti ayam besar bersuara berat.
   * Mengembalikan lamanya dalam detik supaya satu ayam tidak bersuara ganda.
   */
  say(call: Call, spot: Spot, tone = 1, volume = 1): number {
    if (!this.enabled || !this.ctx || !this.out || spot.gain < 0.02) return 0;
    try {
      const { ctx } = this;
      const takes = this.takes[call];
      if (!takes?.length) return 0;
      const take = takes[Math.floor(Math.random() * takes.length)];
      const source = ctx.createBufferSource();
      source.buffer = take;
      source.playbackRate.value = tone * (0.97 + Math.random() * 0.06);
      // Ayam jauh kehilangan nada tingginya, bukan cuma lebih pelan.
      const air = ctx.createBiquadFilter();
      air.type = 'lowpass';
      air.frequency.value = 1400 + 9000 * Math.min(1, spot.gain * 1.4);
      const g = ctx.createGain();
      g.gain.value = volume * spot.gain;
      source.connect(air).connect(g).connect(this.panned(spot, source));
      source.addEventListener('ended', () => g.disconnect());
      source.start();
      return take.duration / source.playbackRate.value;
    } catch {
      // Efek suara tidak boleh menghentikan permainan.
      return 0;
    }
  }

  flap(spot: Spot): void {
    for (let i = 0; i < 4; i++) this.hiss(700, 300, 0.1, 1.6, 0.7, i * 0.1, spot);
  }

  /** Langkah kaki besar, supaya ayam yang mendekat dari belakang terdengar. */
  step(spot: Spot): void {
    this.tone('sine', 95, 48, 0.1, 0.5, 0, spot);
    this.hiss(1500, 700, 0.05, 0.12, 0.8, 0.01, spot);
  }

  peck(spot: Spot): void {
    this.tone('sine', 240, 80, 0.1, 0.55, 0, spot);
    this.hiss(1800, 600, 0.06, 0.35, 1, 0, spot);
  }

  /** Kaki mengais daun kering. */
  scratch(spot: Spot): void {
    for (let i = 0; i < 4; i++) this.hiss(3200, 1400, 0.16, 0.65, 0.9, i * 0.24, spot);
  }

  rustle(): void {
    this.hiss(2600, 4400, 0.16, 0.14, 0.8);
  }

  hurt(): void {
    this.tone('square', 880, 300, 0.2, 0.2);
  }

  gulp(): void {
    this.tone('sine', 300, 120, 0.16, 0.5, 0.9);
    this.tone('sine', 160, 320, 0.12, 0.4, 1.08);
  }

  dusk(): void {
    [392, 494, 587].forEach((f, i) => this.tone('sine', f, f, 0.5, 0.16, i * 0.22));
  }

  lose(): void {
    this.tone('triangle', 420, 150, 0.45, 0.25);
  }

  win(): void {
    [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.32, 0.2, i * 0.13));
  }

  private tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number, delay = 0, spot = HERE): void {
    this.play(seconds, volume, delay, spot, (ctx, at) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(from, at);
      o.frequency.exponentialRampToValueAtTime(to, at + seconds);
      return [o, o];
    });
  }

  private hiss(from: number, to: number, seconds: number, volume: number, q: number, delay = 0, spot = HERE): void {
    this.play(seconds, volume, delay, spot, (ctx, at) => {
      const s = ctx.createBufferSource();
      s.buffer = this.noise;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = q;
      f.frequency.setValueAtTime(from, at);
      f.frequency.exponentialRampToValueAtTime(to, at + seconds);
      s.connect(f);
      return [s, f];
    });
  }

  private panned(spot: Spot, source: AudioScheduledSourceNode): AudioNode {
    if (!spot.pan || !this.ctx!.createStereoPanner) return this.out!;
    const p = this.ctx!.createStereoPanner();
    p.pan.value = spot.pan;
    p.connect(this.out!);
    source.addEventListener('ended', () => p.disconnect());
    return p;
  }

  private play(seconds: number, volume: number, delay: number, spot: Spot, make: (ctx: AudioContext, at: number) => [AudioScheduledSourceNode, AudioNode]): void {
    if (!this.enabled || !this.ctx || !this.out) return;
    try {
      const at = this.ctx.currentTime + delay;
      const [source, last] = make(this.ctx, at);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume * spot.gain), at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
      last.connect(g).connect(this.panned(spot, source));
      source.start(at);
      source.stop(at + seconds + 0.02);
      source.onended = () => g.disconnect();
    } catch {
      // Efek suara tidak boleh menghentikan permainan.
    }
  }
}
