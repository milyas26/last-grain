import type { Danger } from '@ayam/game/simulation';
import type { Sfx } from './audio';
import { DANCE_BEAT, tune, TUNE_RATE, TUNES, type Tune } from './tunes';

/**
 * home: beranda dan ruang tunggu. rest: hasil dan papan juara. yard: saat main. grip: terjepit sampai ditelan.
 * dance: ayam joget. encore: jogetnya lanjut di belakang layar hasil. feast: pesta selamat. merry: pestanya lanjut di layar hasil. off: matahari tenggelam, punya suaranya sendiri.
 */
export type Mood = 'home' | 'rest' | 'yard' | 'grip' | 'dance' | 'encore' | 'feast' | 'merry' | 'off';

/** Keras tiap lagu. Saat main sengaja pelan supaya langkah ayam tetap terdengar. */
const LEVEL = { home: 0.42, rest: 0.26, yard: 0.3, rush: 0.34, grip: 0.56, dance: 0.62, encore: 0.34, feast: 0.62, merry: 0.34 };
const HEAT: Partial<Record<Danger, number>> = { chase: 1, suspect: 0.4 };

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  level: number;
  from: number;
}

/** Musik latar yang mengikuti layar dan bahaya, ditambah ayam-ayam di beranda. */
export class Music {
  enabled = true;
  /** Pengali keras selama suara antar pemain menyala. Ayam pemburu saat main tidak ikut mengecil. */
  duck = 1;
  /** Volume dari pengaturan, 1 berarti biasa. */
  volume = 1;
  private readonly tapes: Partial<Record<Tune, Float32Array>> = {};
  private readonly buffers: Partial<Record<Tune, AudioBuffer>> = {};
  private readonly voices: Partial<Record<Tune, Voice>> = {};
  private heat = 0;
  private nextHen = 0;
  private lastCrow = 0;

  constructor(private readonly sfx: Sfx) {
    try {
      const worker = new Worker(new URL('./tunes.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<{ name: Tune; tape: Float32Array }>) => void (this.tapes[data.name] = data.tape);
      worker.onerror = () => {
        worker.terminate();
        this.brew();
      };
    } catch {
      this.brew();
    }
  }

  /** Cadangan kalau worker tidak bisa dipakai: satu lagu per giliran, setelah layar pertama tampil. */
  private brew(): void {
    TUNES.forEach((name, i) => setTimeout(() => {
      if (!this.buffers[name]) this.tapes[name] ??= tune(name);
    }, 400 + i * 250));
  }

  /** Dipanggil tiap frame. */
  update(mood: Mood, danger: Danger, dt: number): void {
    const { deck } = this.sfx;
    if (!deck) return;
    const { ctx } = deck;
    const on = this.enabled && this.sfx.enabled;
    const want = (mood === 'yard' && HEAT[danger]) || 0;
    // Tegangnya cepat datang dan pelan hilang.
    this.heat += (want - this.heat) * Math.min(1, dt * (want > this.heat ? 5 : 0.8));
    this.set('home', on && mood === 'home' ? LEVEL.home : on && mood === 'rest' ? LEVEL.rest : 0);
    this.set('yard', on && mood === 'yard' ? LEVEL.yard : 0);
    // Lapisan tegang ikut berputar tanpa suara, supaya ketukannya selalu pas.
    this.set('rush', on && mood === 'yard' ? Math.max(0.0001, Math.round(this.heat * 20) / 20 * LEVEL.rush) : 0);
    this.set('grip', on && mood === 'grip' ? LEVEL.grip : 0, 0.02);
    this.set('dance', on && mood === 'dance' ? LEVEL.dance : on && mood === 'encore' ? LEVEL.encore : 0, 0.02);
    this.set('feast', on && mood === 'feast' ? LEVEL.feast : on && mood === 'merry' ? LEVEL.merry : 0, 0.01);
    if (mood === 'home' && this.duck >= 0.5 && this.volume) this.hens(ctx.currentTime);
    else this.nextHen = 0;
  }

  /** Ketukan joget yang sedang terdengar, supaya kaki ayamnya jatuh tepat di musiknya. Null kalau musiknya tidak bunyi. */
  get beat(): number | null {
    const v = this.voices.dance;
    const ctx = this.sfx.deck?.ctx;
    if (!v || ctx?.state !== 'running') return null;
    return Math.max(0, ctx.currentTime - v.from - (ctx.outputLatency || 0)) / DANCE_BEAT;
  }

  /** `attack` detik sampai lagunya masuk penuh saat baru dimulai. */
  private set(name: Tune, level: number, attack = 0.35): void {
    const { ctx, bus } = this.sfx.deck!;
    level *= this.duck * this.volume;
    let v = this.voices[name];
    const fresh = !v;
    if (!v) {
      if (!level) return;
      const buffer = this.load(name, ctx);
      // Keduanya harus mulai di saat yang sama.
      if (!buffer || (name === 'yard' && !this.load('rush', ctx))) return;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = name !== 'grip';
      source.connect(gain).connect(bus);
      source.onended = () => gain.disconnect();
      source.start();
      this.voices[name] = v = { source, gain, level: 0, from: ctx.currentTime };
    }
    if (v.level === level) return;
    v.level = level;
    const now = ctx.currentTime;
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setTargetAtTime(level, now, level ? (fresh ? attack : 0.35) : 0.2);
    if (level) return;
    v.source.stop(now + 1.5);
    delete this.voices[name];
  }

  private load(name: Tune, ctx: AudioContext): AudioBuffer | null {
    const ready = this.buffers[name];
    if (ready) return ready;
    const tape = this.tapes[name];
    if (!tape) return null;
    const buffer = ctx.createBuffer(1, tape.length, TUNE_RATE);
    buffer.copyToChannel(tape as Float32Array<ArrayBuffer>, 0);
    this.tapes[name] = undefined;
    return (this.buffers[name] = buffer);
  }

  /** Ayam mengobrol di kejauhan, sesekali jago berkokok. */
  private hens(now: number): void {
    if (!this.nextHen) this.nextHen = now + 0.8;
    if (now < this.nextHen) return;
    const pan = Math.random() * 1.6 - 0.8;
    const tone = 0.9 + Math.random() * 0.24;
    let long: number;
    if (now - this.lastCrow > 35 && Math.random() < 0.25) {
      this.lastCrow = now;
      long = this.sfx.say('crow', { gain: 0.45 * this.duck * this.volume, pan }, 1, 0.7);
    } else {
      const pick = Math.random();
      long = this.sfx.say(pick < 0.55 ? 'cluck' : pick < 0.9 ? 'croon' : 'wonder', { gain: (0.35 + Math.random() * 0.45) * this.duck * this.volume, pan }, tone, 0.75);
    }
    // Kadang disahut cepat, kadang sepi agak lama.
    this.nextHen = now + long + (Math.random() < 0.4 ? 0.25 + Math.random() * 0.5 : 2 + Math.random() * 3.5);
  }
}
