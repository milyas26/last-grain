import type { Louder } from './louder';

/** Mic dianggap berisi suara orang kalau lebih keras dari ini dan jauh di atas bising sekitarnya. */
const TALK = 0.008;
const ABOVE = 2.5;
/** Teman dianggap bicara kalau yang keluar dari speaker di atas ini. */
const HEARD = 0.015;
/** Detik sepi sampai giliran dilepas. Punya teman menutup ekor suara yang masih memantul di ruangan. */
const MY_TAIL = 0.5;
const THEIR_TAIL = 0.4;
/** Sisa suara teman selama kita bicara. */
const ASIDE = 0.06;

/**
 * Pengatur giliran bicara, pengganti peredam gema bawaan HP. Yang mulai duluan dapat giliran:
 * selama teman bicara mic ditutup, selama kita bicara suara teman dipelankan, jadi suaranya tidak pernah memantul balik.
 */
export class Floor {
  owner: 'none' | 'me' | 'them' = 'none';
  private noise = TALK / ABOVE;
  private quiet = 0;
  /** Suara speaker yang masih mungkin memantul, dan sebesar apa pantulannya di mic HP ini. */
  private wake = 0;
  private bounce = 0.6;

  /** `mine` keras suara di mic, `theirs` yang keluar dari speaker, `held` tombol bicara sedang ditahan. */
  step(dt: number, mine: number, theirs: number, held: boolean): void {
    if (this.owner !== 'them') this.noise = mine < this.noise ? mine : Math.min(this.noise * (1 + dt * 0.6) + dt * 0.0005, 0.05);
    this.wake = Math.max(theirs, this.wake * Math.exp(-dt / 0.35));
    if (this.owner === 'them' && theirs > HEARD) {
      const seen = Math.min(2, mine / this.wake);
      this.bounce += (seen - this.bounce) * Math.min(1, dt * (seen > this.bounce ? 20 : 0.3));
    }
    const talking = held || mine > Math.max(TALK, this.noise * ABOVE, this.wake * this.bounce * 1.5);
    const heard = theirs > HEARD;
    if (held) this.owner = 'me';
    else if (this.owner === 'none') this.owner = talking && !heard ? 'me' : heard ? 'them' : 'none';
    const busy = this.owner === 'me' ? talking : heard;
    this.quiet = busy ? 0 : this.quiet + dt;
    if (this.quiet > (this.owner === 'me' ? MY_TAIL : THEIR_TAIL)) this.owner = 'none';
  }

  get send(): number {
    return this.owner === 'me' ? 1 : 0;
  }

  get hear(): number {
    return this.owner === 'me' ? ASIDE : 1;
  }
}

/** Keras suara yang sedang lewat. */
export function loudness(ear: AnalyserNode, tape: Float32Array<ArrayBuffer>): number {
  ear.getFloatTimeDomainData(tape);
  let sum = 0;
  for (const v of tape) sum += v * v;
  return Math.sqrt(sum / tape.length);
}

/** Mic Android tanpa peredam gema bawaan, yang akan memindahkan semua suara ke jalur telepon. */
export class Gate {
  readonly track: MediaStreamTrack;
  private readonly ctx = new AudioContext();
  private readonly floor = new Floor();
  private readonly beat: number;

  constructor(raw: MediaStreamTrack, louder: Louder, state: () => { live: boolean; held: boolean }) {
    const { ctx, floor } = this;
    const source = ctx.createMediaStreamSource(new MediaStream([raw]));
    const ear = ctx.createAnalyser();
    ear.fftSize = 2048;
    // Suaranya ditunda sebentar supaya awal kata tidak terpotong saat gerbang membuka.
    const late = ctx.createDelay();
    late.delayTime.value = 0.12;
    const door = ctx.createGain();
    door.gain.value = 0;
    const out = ctx.createMediaStreamDestination();
    out.channelCount = 1;
    source.connect(ear);
    source.connect(late).connect(door).connect(out);
    this.track = out.stream.getAudioTracks()[0];
    void ctx.resume().catch(() => {});
    const tape = new Float32Array(ear.fftSize);
    let last = performance.now();
    this.beat = window.setInterval(() => {
      const now = performance.now();
      const { live, held } = state();
      floor.step(Math.min(0.1, (now - last) / 1000), live ? loudness(ear, tape) : 0, louder.level(), held);
      last = now;
      door.gain.setTargetAtTime(floor.send, ctx.currentTime, floor.send ? 0.008 : 0.03);
      louder.duck = live ? floor.hear : 1;
    }, 20);
  }

  close(): void {
    clearInterval(this.beat);
    this.track.stop();
    void this.ctx.close().catch(() => {});
  }
}
