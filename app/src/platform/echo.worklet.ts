import { Canceller, HOP } from './echo';

declare class AudioWorkletProcessor {}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void;

/** Masukan: mic, suara teman, lalu suara game. Keluaran: mic tanpa gema. */
class Echo extends AudioWorkletProcessor {
  private readonly canceller = new Canceller(2);
  private readonly wait = [0, 1, 2].map(() => new Float32Array(HOP));
  private readonly ready = new Float32Array(HOP);
  private at = 0;

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0][0];
    out.set(this.ready.subarray(this.at, this.at + out.length));
    this.wait.forEach((w, n) => {
      const heard = inputs[n]?.[0];
      if (heard) w.set(heard, this.at);
      else w.fill(0, this.at, this.at + out.length);
    });
    this.at += out.length;
    if (this.at >= HOP) {
      this.at = 0;
      const [mic, ...speakers] = this.wait;
      this.canceller.process(speakers, mic, this.ready);
    }
    return true;
  }
}
registerProcessor('echo', Echo);
