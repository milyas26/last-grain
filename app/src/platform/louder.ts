import { loudness } from './gate';

/** Pengeras suara teman. Kiriman dari HP pelan dan mendem, apalagi selama mic dipakai. */
const BOOST = 5;

interface Voice {
  track: MediaStreamTrack;
  hushed: boolean;
  source: MediaStreamAudioSourceNode | null;
}

interface Desk {
  ctx: AudioContext;
  entry: AudioNode;
  ear: AnalyserNode;
  tape: Float32Array<ArrayBuffer>;
  knob: GainNode;
}

export class Louder {
  private desk: Desk | null = null;
  private loud = 1;
  private aside = 1;
  private readonly voices = new Map<HTMLAudioElement, Voice>();

  /** Volume dari pengaturan, 1 berarti biasa. */
  set volume(value: number) {
    this.loud = value;
    this.turn();
  }

  /** Pengali sementara selama kita sendiri yang bicara. */
  set duck(value: number) {
    if (value === this.aside) return;
    this.aside = value;
    this.turn();
  }

  /** Keras suara teman yang sedang keluar dari speaker. */
  level(): number {
    return this.desk && this.voices.size ? loudness(this.desk.ear, this.desk.tape) : 0;
  }

  add(el: HTMLAudioElement, track: MediaStreamTrack, hushed: boolean): void {
    const voice: Voice = { track, hushed, source: null };
    this.voices.set(el, voice);
    try {
      voice.source = this.open().ctx.createMediaStreamSource(new MediaStream([track]));
    } catch {
      // Tanpa pengeras, pemutar biasa yang bersuara.
    }
    this.wake();
    this.route(el, voice);
  }

  mute(el: HTMLAudioElement, hushed: boolean): void {
    const voice = this.voices.get(el);
    if (!voice) return;
    voice.hushed = hushed;
    this.route(el, voice);
  }

  remove(el: HTMLAudioElement): void {
    this.voices.get(el)?.source?.disconnect();
    this.voices.delete(el);
  }

  /** Setelah mic menyala, iPhone memutar jalur suara yang sudah terbuka dengan volume kecil sampai jalurnya dihidupkan ulang. */
  refresh(): void {
    const ctx = this.desk?.ctx;
    if (ctx) void ctx.suspend().then(() => ctx.resume()).catch(() => {});
  }

  close(): void {
    const { desk } = this;
    this.desk = null;
    this.aside = 1;
    this.voices.clear();
    if (desk) void desk.ctx.close().catch(() => {});
  }

  private turn(): void {
    if (this.desk) this.desk.knob.gain.setTargetAtTime(this.loud * this.aside, this.desk.ctx.currentTime, 0.03);
    this.wake();
  }

  private wake(): void {
    const ctx = this.desk?.ctx;
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
  }

  /** Pemutar aslinya tetap jalan tanpa suara, karena Chrome butuh itu supaya suaranya mengalir. Selama pengeras belum jalan, dia yang bersuara. */
  private route(el: HTMLAudioElement, voice: Voice): void {
    voice.source?.disconnect();
    if (!voice.hushed && this.desk) voice.source?.connect(this.desk.entry);
    this.hand(el, voice);
  }

  private hand(el: HTMLAudioElement, voice: Voice): void {
    el.muted = voice.hushed || (!!voice.source && this.desk?.ctx.state === 'running');
  }

  private open(): Desk {
    if (this.desk) return this.desk;
    const ctx = new AudioContext();
    // Buang gemuruh dan angkat huruf mati, supaya kata-katanya jelas di speaker kecil.
    const low = ctx.createBiquadFilter();
    low.type = 'highpass';
    low.frequency.value = 130;
    const crisp = ctx.createBiquadFilter();
    crisp.type = 'highshelf';
    crisp.frequency.value = 2200;
    crisp.gain.value = 6;
    const gain = ctx.createGain();
    gain.gain.value = BOOST;
    // Yang pelan naik banyak, yang sudah keras naik sedikit dan tidak pecah.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -24;
    limit.ratio.value = 8;
    limit.knee.value = 6;
    limit.release.value = 0.2;
    const knob = ctx.createGain();
    knob.gain.value = this.loud * this.aside;
    // Penjaga terakhir, supaya 200% tidak pecah.
    const guard = ctx.createDynamicsCompressor();
    guard.threshold.value = -6;
    guard.knee.value = 0;
    guard.ratio.value = 20;
    guard.attack.value = 0.002;
    guard.release.value = 0.15;
    low.connect(crisp).connect(gain).connect(limit).connect(knob).connect(guard).connect(ctx.destination);
    const ear = ctx.createAnalyser();
    ear.fftSize = 2048;
    guard.connect(ear);
    this.desk = { ctx, entry: low, ear, tape: new Float32Array(ear.fftSize), knob };
    ctx.addEventListener('statechange', () => {
      if (this.desk?.ctx !== ctx) return;
      for (const [el, voice] of this.voices) this.hand(el, voice);
    });
    return this.desk;
  }
}
