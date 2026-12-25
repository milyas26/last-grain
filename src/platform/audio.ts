/** Letak sumber suara terhadap pemain: 1 dekat, dan -1 kiri sampai 1 kanan. */
export interface Spot {
  gain: number;
  pan: number;
}
const HERE: Spot = { gain: 1, pan: 0 };

/** Satu suku kata ayam. Nada dalam Hz: awal, puncak, akhir. `rasp` membuatnya serak. */
interface Syllable {
  at: number;
  length: number;
  pitch: [number, number, number];
  volume: number;
  rasp?: number;
}
const vary = (v: number, by: number) => v * (1 + (Math.random() * 2 - 1) * by);

/** Semua efek disintesis, jadi tidak ada berkas audio yang bisa gagal dimuat. */
export class Sfx {
  enabled = true;
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;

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
      }
      void this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null;
    }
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

  /** "Bok, bok... bok" ayam santai sambil jalan. */
  cluck(spot: Spot, tone = 1): void {
    const n = 1 + Math.floor(Math.random() * 3);
    const notes: Syllable[] = [];
    for (let i = 0; i < n; i++) notes.push({ at: i * vary(0.24, 0.2), length: 0.085, pitch: [410 * tone, 470 * tone, 270 * tone], volume: vary(0.5, 0.2) });
    this.hen(notes, spot);
  }

  /** "Krrruuuk" pelan waktu mencari makan. */
  croon(spot: Spot, tone = 1): void {
    this.hen([{ at: 0, length: vary(0.55, 0.25), pitch: [290 * tone, 340 * tone, 250 * tone], volume: 0.3, rasp: 24 }], spot);
  }

  /** "Kok-kooook?" waktu curiga: nadanya naik. */
  wonder(spot: Spot, tone = 1): void {
    this.hen([
      { at: 0, length: 0.08, pitch: [400 * tone, 450 * tone, 330 * tone], volume: 0.6 },
      { at: 0.17, length: 0.32, pitch: [380 * tone, 480 * tone, 640 * tone], volume: 0.6, rasp: 30 },
    ], spot);
  }

  /** "Bok bok bok-PETOOK!" waktu melihat mangsa. */
  alarm(spot: Spot, tone = 1): void {
    const notes: Syllable[] = [0, 1, 2].map((i) => ({ at: i * 0.11, length: 0.075, pitch: [430 * tone, 500 * tone, 320 * tone], volume: 0.6 }));
    notes.push({ at: 0.36, length: 0.1, pitch: [520 * tone, 640 * tone, 560 * tone], volume: 0.75 }, { at: 0.47, length: 0.42, pitch: [640 * tone, 980 * tone, 560 * tone], volume: 0.95, rasp: 42 });
    this.hen(notes, spot);
  }

  /** "Bokbokbok" cepat selama mengejar. */
  chase(spot: Spot, tone = 1): void {
    this.hen([0, 1, 2].map((i) => ({ at: i * 0.1, length: 0.07, pitch: [vary(500, 0.08) * tone, 600 * tone, 380 * tone], volume: 0.6 })), spot);
  }

  /** "Kukuruyuuuk!" */
  crow(spot: Spot): void {
    this.hen([
      { at: 0, length: 0.17, pitch: [480, 620, 560], volume: 0.8, rasp: 30 },
      { at: 0.21, length: 0.14, pitch: [620, 700, 660], volume: 0.8, rasp: 30 },
      { at: 0.38, length: 0.24, pitch: [680, 860, 800], volume: 0.9, rasp: 36 },
      { at: 0.65, length: 0.85, pitch: [820, 940, 460], volume: 1, rasp: 44 },
    ], spot);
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

  /**
   * Tenggorokan ayam: gelombang gergaji lewat tiga resonansi paruh. Tanpa resonansi ini
   * bunyinya seperti bel elektronik.
   */
  private hen(notes: Syllable[], spot: Spot): void {
    if (!this.enabled || !this.ctx || !this.out || spot.gain < 0.02) return;
    try {
      const { ctx } = this;
      for (const n of notes) {
        const at = ctx.currentTime + 0.005 + n.at;
        const end = at + n.length;
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        const [a, b, c] = n.pitch.map((v) => vary(v, 0.04));
        o.frequency.setValueAtTime(a, at);
        o.frequency.exponentialRampToValueAtTime(b, at + n.length * 0.3);
        o.frequency.exponentialRampToValueAtTime(c, end);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(n.volume * spot.gain, at + Math.min(0.014, n.length * 0.2));
        g.gain.setTargetAtTime(n.volume * spot.gain * 0.6, at + 0.02, n.length * 0.4);
        g.gain.setTargetAtTime(0.0001, at + n.length * 0.75, n.length * 0.09);
        for (const [freq, q, level] of [[850, 3, 1], [1750, 5, 0.75], [3100, 6, 0.3]]) {
          const f = ctx.createBiquadFilter();
          f.type = 'bandpass';
          f.frequency.value = freq;
          f.Q.value = q;
          const l = ctx.createGain();
          l.gain.value = level * 1.6;
          o.connect(f).connect(l).connect(g);
        }
        if (n.rasp) {
          // Serak: volume bergetar cepat.
          const lfo = ctx.createOscillator();
          lfo.type = 'triangle';
          lfo.frequency.value = n.rasp;
          const depth = ctx.createGain();
          depth.gain.value = 0.4;
          const shaken = ctx.createGain();
          shaken.gain.value = 0.6;
          lfo.connect(depth).connect(shaken.gain);
          g.connect(shaken).connect(this.panned(spot, o));
          lfo.start(at);
          lfo.stop(end + 0.1);
          o.addEventListener('ended', () => shaken.disconnect());
        } else g.connect(this.panned(spot, o));
        o.start(at);
        o.stop(end + 0.1);
        o.addEventListener('ended', () => g.disconnect());
      }
    } catch {
      // Efek suara tidak boleh menghentikan permainan.
    }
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
