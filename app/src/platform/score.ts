import type { Result, Simulation } from '@ayam/game/simulation';
import type { Ui } from '../view/ui';
import { CHAMPION, LOST, WON } from '../view/cinema';
import type { Sfx } from './audio';
import { nearest, SLAM } from '../view/tantrum';
import type { Flock } from './flock';
import type { Music } from './music';
import { DANCE_BEAT, FEAST_BEAT } from './tunes';

type Cue = [at: number, play: () => void];

/** Suara dan teks adegan akhir, dipicu sesuai detik adegan supaya berhenti kalau dilewati. */
export class Score {
  private cues: Cue[] = [];

  constructor(private readonly sfx: Sfx, private readonly flock: Flock, private readonly ui: Ui, private readonly music: Music) {}

  /** Letupan pembuka pesta. Tanpa musik latar, lagu pendeknya yang bunyi. */
  private burst(): void {
    this.sfx.pop();
    if (!this.music.enabled) this.sfx.fanfare();
  }

  /** Drum yang makin rapat sampai pestanya meletus. */
  private roll(): Cue[] {
    return [0.72, 0.5, 0.33, 0.2, 0.09].map((t) => [WON.party - t, () => this.sfx.drum()]);
  }

  start(result: Result, sim: Simulation): void {
    this.cues = (result.won ? this.won(sim) : this.lost(result, sim)).sort((a, b) => a[0] - b[0]);
  }

  /** Perayaan juara. `own` kalau juaranya pemain di HP ini. */
  champion(own: boolean): void {
    const { sfx, ui } = this;
    this.cues = [
      ...[0, 0.3, 0.55, 0.75, 0.9, 1].map((t): Cue => [CHAMPION.from + t, () => sfx.drum()]),
      [CHAMPION.from + 0.1, () => ui.utter('alone')],
      [WON.party, () => { this.burst(); ui.caption('Juara!'); }],
      [WON.party + FEAST_BEAT * 3, () => { sfx.join(); ui.utter(own ? 'champion' : 'cheer'); }],
      [WON.party + 2, () => ui.caption('')],
      [WON.party + CHAMPION.again, () => { sfx.pop(); ui.utter('again'); }],
    ];
  }

  stop(): void {
    this.cues.length = 0;
  }

  /** Lompat ke detik tertentu tanpa membunyikan yang terlewat. */
  skip(to: number): void {
    this.cues = this.cues.filter(([at]) => at >= to);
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
      [0.2, () => ui.utter('caught')],
      ...[0.35, 0.85, 1.3, 1.7].map((t): Cue => [t, () => sfx.heart()]),
      [0.9, () => { sfx.squeak(); ui.utter('beg'); }],
      [LOST.toss + 0.05, () => { sfx.whistle(true); ui.utter('toss'); }],
      [LOST.over + 0.02, () => sfx.whistle(false)],
      [LOST.snap, () => { sfx.snap(); ui.caption(ui.line('snap')); }],
      [LOST.snap + 0.3, () => sfx.gulp()],
      [LOST.swallowed, () => { ui.caption(ui.line('full')); sfx.burp(); }],
      [LOST.dance + DANCE_BEAT, () => ui.caption('')],
      [LOST.dance, () => sfx.pop()],
      // Ayam lain ikut menyoraki, bersahutan dari kiri dan kanan.
      ...[2, 5, 7, 10].map((n, i): Cue => [LOST.dance + DANCE_BEAT * n, () => sfx.say(i % 2 ? 'petok' : 'cluck', { gain: 0.7, pan: i % 2 ? 0.6 : -0.6 }, 0.95 + i * 0.05)]),
      [LOST.dance + DANCE_BEAT * 4, () => say(hen.rooster ? 'cluck' : 'petok')],
      [LOST.dance + DANCE_BEAT * 8, () => { sfx.pop(); say('petok'); }],
    ];
  }

  private won(sim: Simulation): Cue[] {
    const { sfx, ui } = this;
    const near = { gain: 1, pan: 0 };
    const mad = nearest(sim);
    const tone = mad ? this.flock.tone(mad) : 1;
    const cry = (call: 'squawk' | 'angry' | 'petok' | 'croon', volume = 1, pitch = 1) => () => sfx.say(call, near, tone * pitch, volume);
    const door = WON.door + SLAM;
    // Geramnya harus sepanjang paruhnya tertahan. Rekaman yang pendek disambung satu lagi.
    const growl = cry('angry', 1.4, 0.88);
    let growled = 0;
    return [
      [0.05, () => sfx.whistle(false)],
      [WON.stop, () => { sfx.bedug(); ui.caption('Magrib!'); }],
      [WON.stop + 0.12, () => { growled = growl(); }],
      [WON.stop + 0.5, () => { sfx.bedug(); sfx.sunset(); }],
      [WON.stop + 0.85, () => { if (growled < 0.75) growl(); }],
      [WON.rage - 0.15, () => ui.caption('')],
      [WON.rage + 0.3, () => { cry('squawk')(); sfx.flap(near); ui.utter('robbed'); }],
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((n): Cue => [WON.rage + 0.5 + n * 0.2, () => sfx.step(near)]),
      [WON.rage + 1.1, () => { cry('angry')(); sfx.flap(near); }],
      [WON.door + 0.35, () => { cry('angry')(); ui.utter('grudge'); }],
      [door, () => { sfx.slam(); ui.hush(); ui.caption('Brak!'); }],
      [WON.peek - 0.02, () => ui.caption('')],
      [WON.peek + 0.15, () => ui.utter('peek')],
      [WON.sure + 0.05, () => { sfx.squeak(); ui.utter('safe'); }],
      ...this.roll(),
      [WON.party, () => this.burst()],
      [WON.party + FEAST_BEAT * 3, () => { sfx.join(); ui.utter('cheer'); }],
      ...[4, 6, 8].map((n): Cue => [WON.party + FEAST_BEAT * n, () => sfx.pop()]),
      [WON.party + FEAST_BEAT * 7, () => sfx.squeak()],
    ];
  }
}
