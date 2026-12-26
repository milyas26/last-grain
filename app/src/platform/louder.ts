/** Pengeras suara teman. Di HP Android, selama mic dipakai, suara teman keluar jauh lebih pelan. */
const BOOST = 4;

/** Safari sudah cukup keras tanpa pengeras, dan paling rewel soal suara, jadi jalurnya baru dibelokkan kalau volumenya diubah. */
const SAFARI = 'GestureEvent' in globalThis;

interface Voice {
  track: MediaStreamTrack;
  hushed: boolean;
  source: MediaStreamAudioSourceNode | null;
}

export class Louder {
  private ctx: AudioContext | null = null;
  private entry: AudioNode | null = null;
  private knob: GainNode | null = null;
  private loud = 1;
  private readonly voices = new Map<HTMLAudioElement, Voice>();

  /** Volume dari pengaturan, 1 berarti biasa. */
  get volume(): number {
    return this.loud;
  }

  set volume(value: number) {
    if (value === this.loud) return;
    this.loud = value;
    if (this.ctx) this.knob?.gain.setTargetAtTime(value, this.ctx.currentTime, 0.03);
    for (const [el, voice] of this.voices) this.route(el, voice);
  }

  add(el: HTMLAudioElement, track: MediaStreamTrack, hushed: boolean): void {
    const voice: Voice = { track, hushed, source: null };
    this.voices.set(el, voice);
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

  close(): void {
    const { ctx } = this;
    this.ctx = this.entry = this.knob = null;
    this.voices.clear();
    if (ctx) void ctx.close().catch(() => {});
  }

  /** Pemutar aslinya tetap jalan tanpa suara, karena Chrome butuh itu supaya suaranya mengalir. Selama pengeras belum jalan, dia yang bersuara. */
  private route(el: HTMLAudioElement, voice: Voice): void {
    try {
      if (!voice.source && (!SAFARI || this.loud !== 1)) {
        voice.source = this.open().createMediaStreamSource(new MediaStream([voice.track]));
      }
      if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
      voice.source?.disconnect();
      if (!voice.hushed) voice.source?.connect(this.entry!);
    } catch {
      voice.source = null;
    }
    el.muted = voice.hushed || (!!voice.source && this.ctx?.state === 'running');
  }

  private open(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext();
    const knob = ctx.createGain();
    knob.gain.value = this.loud;
    // Penjaga terakhir, supaya 200% tidak pecah.
    const guard = ctx.createDynamicsCompressor();
    guard.threshold.value = -6;
    guard.knee.value = 0;
    guard.ratio.value = 20;
    guard.attack.value = 0.002;
    guard.release.value = 0.15;
    knob.connect(guard).connect(ctx.destination);
    this.entry = knob;
    if (!SAFARI) {
      const gain = ctx.createGain();
      gain.gain.value = BOOST;
      // Yang pelan naik banyak, yang sudah keras naik sedikit dan tidak pecah.
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -24;
      limit.ratio.value = 8;
      limit.knee.value = 6;
      limit.release.value = 0.2;
      gain.connect(limit).connect(knob);
      this.entry = gain;
    }
    ctx.addEventListener('statechange', () => {
      if (this.ctx !== ctx) return;
      for (const [el, voice] of this.voices) el.muted = voice.hushed || (!!voice.source && ctx.state === 'running');
    });
    this.ctx = ctx;
    this.knob = knob;
    return ctx;
  }
}
