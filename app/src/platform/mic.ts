import { RATE } from './echo';
import worklet from './echo.worklet.ts?worker&url';

/** Mic ditunda sedikit, supaya suara speaker selalu sampai ke peredam lebih dulu daripada gemanya. */
const LAG = 0.02;

/**
 * Mic Android dengan peredam gema sendiri. Peredam bawaannya memindahkan semua suara ke jalur telepon.
 * `speakers` simpul terakhir sebelum speaker: suara teman, lalu suara game.
 */
export class CleanMic {
  readonly track: MediaStreamTrack;
  private readonly taps: { from: AudioNode; to: MediaStreamAudioDestinationNode }[] = [];

  static async open(raw: MediaStreamTrack, speakers: (AudioNode | null)[]): Promise<CleanMic> {
    const ctx = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' });
    try {
      await ctx.audioWorklet.addModule(worklet);
      return new CleanMic(ctx, raw, speakers);
    } catch (e) {
      void ctx.close().catch(() => {});
      throw e;
    }
  }

  private constructor(
    private readonly ctx: AudioContext,
    raw: MediaStreamTrack,
    speakers: (AudioNode | null)[],
  ) {
    const mono = { channelCount: 1, channelCountMode: 'explicit' } as const;
    const echo = new AudioWorkletNode(ctx, 'echo', { ...mono, numberOfInputs: 3, outputChannelCount: [1] });
    const late = ctx.createDelay();
    late.delayTime.value = LAG;
    ctx.createMediaStreamSource(new MediaStream([raw])).connect(late).connect(echo, 0, 0);
    speakers.forEach((from, n) => {
      if (!from) return;
      const to = (from.context as AudioContext).createMediaStreamDestination();
      from.connect(to);
      this.taps.push({ from, to });
      ctx.createMediaStreamSource(to.stream).connect(echo, 0, n + 1);
    });
    // Pengganti penguat otomatis bawaan, yang mengacaukan peredam karena kerasnya berubah-ubah.
    const lift = ctx.createGain();
    lift.gain.value = 2;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -12;
    limit.ratio.value = 4;
    const out = new MediaStreamAudioDestinationNode(ctx, mono);
    echo.connect(lift).connect(limit).connect(out);
    this.track = out.stream.getAudioTracks()[0];
    void ctx.resume().catch(() => {});
  }

  close(): void {
    for (const { from, to } of this.taps) from.disconnect(to);
    this.track.stop();
    void this.ctx.close().catch(() => {});
  }
}
