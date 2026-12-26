import type { Result, Simulation } from '@ayam/game/simulation';
import type { Ui } from '../view/ui';
import { CHAMPION, LOST, WON } from '../view/cinema';
import type { Sfx } from './audio';
import type { Flock } from './flock';
import { DANCE_BEAT } from './tunes';

type Cue = [at: number, play: () => void];

/** Suara dan teks adegan akhir, dipicu sesuai detik adegan supaya berhenti kalau dilewati. */
export class Score {
  private cues: Cue[] = [];

  constructor(private readonly sfx: Sfx, private readonly flock: Flock, private readonly ui: Ui) {}

  start(result: Result, sim: Simulation): void {
    this.cues = (result.won ? this.won(sim) : this.lost(result, sim)).sort((a, b) => a[0] - b[0]);
  }

  /** Perayaan juara. `own` kalau juaranya pemain di HP ini. */
  champion(own: boolean): void {
    const { sfx, ui } = this;
    this.cues = [
      ...[0, 0.3, 0.55, 0.75, 0.9, 1].map((t): Cue => [CHAMPION.from + t, () => sfx.drum()]),
      [CHAMPION.from + 0.1, () => ui.speak('Tinggal aku?')],
      [WON.party, () => { sfx.pop(); sfx.fanfare(); ui.caption('Juara!'); }],
      [WON.party + 1.15, () => { sfx.join(); ui.speak(own ? 'Aku menang!' : 'Horeee!'); }],
      [WON.party + 2, () => ui.caption('')],
      [WON.party + CHAMPION.again, () => { sfx.pop(); ui.speak('Nggak ketelan!'); }],
    ];
  }

  stop(): void {
    this.cues.length = 0;
  }

  update(since: number): void {
    while (this.cues.length && this.cues[0][0] <= since) this.cues.shift()![1]();
  }

  private lost(result: Result, sim: Simulation): Cue[] {
    const { sfx, ui } = this;
    const hen = result.hen!;
    const say = (call: 'petok' | 'croon' | 'cluck') => this.flock.say(call, hen, sim, 0, 0.9);
    return [
      [0, () => sfx.hurt()],
      [0.3, () => ui.speak('Aaaaa!')],
      ...[0.35, 0.85, 1.3, 1.7].map((t): Cue => [t, () => sfx.heart()]),
      [1.2, () => { sfx.squeak(); ui.speak('Aku nggak enak, sumpah!'); }],
      [LOST.toss + 0.05, () => { sfx.whistle(true); ui.speak('Huaaa!'); }],
      [LOST.over + 0.02, () => sfx.whistle(false)],
      [LOST.snap, () => { sfx.snap(); ui.caption('Hap!'); }],
      [LOST.snap + 0.3, () => sfx.gulp()],
      [LOST.swallowed, () => { ui.caption('Kenyang!'); sfx.burp(); }],
      [LOST.dance + DANCE_BEAT, () => ui.caption('')],
      [LOST.dance + DANCE_BEAT * 4, () => say(hen.rooster ? 'cluck' : 'petok')],
      [LOST.dance + DANCE_BEAT * 9, () => say('croon')],
    ];
  }

  private won(sim: Simulation): Cue[] {
    const { sfx, ui } = this;
    const hens = sim.hens.list;
    return [
      [0, () => sfx.sunset()],
      ...[0.15, 0.95, 1.55, 1.95, 2.2].map((t): Cue => [t, () => sfx.drum()]),
      [0.35, () => ui.caption('Magrib!')],
      ...hens.map((h, i): Cue => [0.5 + i * 0.5, () => this.flock.say('croon', h, sim, 0, 1.1)]),
      [1.75, () => ui.caption('')],
      [WON.peek + 0.15, () => ui.speak('Udah pergi?')],
      [WON.sure + 0.05, () => { sfx.squeak(); ui.speak('Selamat!'); }],
      [WON.party, () => { sfx.pop(); sfx.fanfare(); }],
      [WON.party + 1.15, () => { sfx.join(); ui.speak('Horeee!'); }],
      [WON.party + 2.6, () => sfx.pop()],
    ];
  }
}
