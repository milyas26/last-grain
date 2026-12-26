/** Pengeras suara teman. Di HP Android, selama mic dipakai, suara teman keluar jauh lebih pelan. */
const BOOST = 4;

/** Safari sudah cukup keras tanpa ini, dan paling rewel soal suara, jadi dibiarkan. */
const NEEDED = !('GestureEvent' in globalThis);

export class Louder {
  private ctx: AudioContext | null = null;
  private entry: AudioNode | null = null;
  private readonly voices = new Map<HTMLAudioElement, MediaStreamAudioSourceNode>();

  /** Pemutar aslinya tetap jalan tanpa suara, karena Chrome butuh itu supaya suaranya mengalir. */
  add(el: HTMLAudioElement, track: MediaStreamTrack): void {
    if (!NEEDED) return;
    try {
      const { ctx, entry } = this.open();
      const voice = ctx.createMediaStreamSource(new MediaStream([track]));
      if (!el.muted) voice.connect(entry);
      this.voices.set(el, voice);
      this.level();
      void ctx.resume().catch(() => {});
    } catch {
      el.volume = 1;
    }
  }

  mute(el: HTMLAudioElement, on: boolean): void {
    el.muted = on;
    const voice = this.voices.get(el);
    voice?.disconnect();
    if (voice && !on) voice.connect(this.entry!);
  }

  remove(el: HTMLAudioElement): void {
    this.voices.get(el)?.disconnect();
    this.voices.delete(el);
    // LiveKit memakai ulang pemutar lama.
    el.volume = 1;
  }

  close(): void {
    const { ctx } = this;
    this.ctx = this.entry = null;
    this.voices.clear();
    if (ctx) void ctx.close().catch(() => {});
  }

  private open(): { ctx: AudioContext; entry: AudioNode } {
    if (!this.ctx || !this.entry) {
      const ctx = new AudioContext();
      const gain = ctx.createGain();
      gain.gain.value = BOOST;
      // Yang pelan naik banyak, yang sudah keras naik sedikit dan tidak pecah.
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -24;
      limit.ratio.value = 8;
      limit.knee.value = 6;
      limit.release.value = 0.2;
      gain.connect(limit).connect(ctx.destination);
      ctx.addEventListener('statechange', () => this.ctx === ctx && this.level());
      this.ctx = ctx;
      this.entry = gain;
    }
    return { ctx: this.ctx, entry: this.entry };
  }

  /** Selama pengerasnya belum jalan, pemutar biasa yang bersuara. */
  private level(): void {
    const volume = this.ctx?.state === 'running' ? 0 : 1;
    for (const el of this.voices.keys()) el.volume = volume;
  }
}
