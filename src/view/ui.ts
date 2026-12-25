import { PLAYER } from '../game/config';
import { FRIENDS, type Food } from '../game/friends';
import { jumpReady } from '../game/player';
import type { Danger, Result, SimEvent, Simulation } from '../game/simulation';
import type { ScreenPoint } from './view';
import type { Best, Store, Toggle } from '../platform/storage';

export type Screen = 'menu' | 'hud' | 'paused' | 'ending' | 'result';

export interface UiActions {
  start(): void;
  resumeDay(): void;
  again(): void;
  menu(): void;
  pause(): void;
  resume(): void;
  skip(): void;
  food(food: Food): void;
  setting(key: Toggle, value: boolean): void;
}

const TEXT = {
  hintTouch: 'Geser kiri buat jalan, geser kanan buat nengok',
  hintKeys: 'Jalan pakai WASD atau panah',
  goal: 'Ayam keluar! Ngumpet di bawah daun.',
  mine: 'Tempatmu dikais! Pindah!',
  stale: 'Kelamaan di sini. Ayam mulai nyium.',
  dusk: 'Sebentar lagi magrib. Bertahan!',
  rooster: 'Jago keluar. Dia lebih cepat!',
};

const DANGER: Record<Danger, string> = {
  hidden: 'Aman, ngumpet',
  open: 'Di tempat terbuka',
  suspect: 'Ada ayam curiga!',
  chase: 'Dikejar! Belok!',
  over: '',
};

const seconds = (t: number) => `${Math.floor(t)} dtk`;

function titleText(r: Result): string {
  if (r.won) return r.friends === FRIENDS.length ? 'Selamat semua!' : r.spotted ? 'Selamat sampai magrib.' : 'Ayam nggak pernah tahu.';
  return r.time < 20 ? 'Jadi sarapan.' : r.time < 55 ? 'Jadi makan siang.' : 'Tinggal sedikit lagi.';
}

function causeText(r: Result): string {
  if (r.won) return r.friends ? `Kamu dan ${r.friends} teman lolos. Ayam masuk kandang.` : 'Kamu lolos sendirian. Ayam masuk kandang.';
  return r.hen?.rooster ? 'Kamu ditelan jago.' : 'Kamu ditelan ayam.';
}

export class Ui {
  readonly dialog = document.querySelector<HTMLDialogElement>('#settings')!;
  private readonly el = (id: string) => document.getElementById(id)!;
  private readonly screens: Record<Screen, HTMLElement> = {
    menu: this.el('menu'),
    hud: this.el('hud'),
    paused: this.el('paused'),
    ending: this.el('ending'),
    result: this.el('result'),
  };
  private readonly shown = { left: -1, ready: -1, doubt: -1, gaze: '', lives: -1, friends: '', message: '' };
  private messageUntil = 0;
  private bubbleLeft = 0;
  constructor(
    private readonly stage: HTMLElement,
    private readonly store: Store,
    actions: UiActions,
  ) {
    const click = (id: string, fn: () => void) => this.el(id).addEventListener('click', fn);
    click('play', actions.start);
    click('continue', actions.resumeDay);
    click('again', actions.again);
    click('restart', actions.again);
    click('home', actions.menu);
    this.el('foods').addEventListener('change', (e) => actions.food((e.target as HTMLInputElement).value as Food));
    click('pause', actions.pause);
    click('resume', actions.resume);
    click('skip', actions.skip);
    click('sound', () => actions.setting('sound', !store.settings.sound));
    for (const b of document.querySelectorAll('.open-settings')) b.addEventListener('click', () => this.dialog.showModal());
    this.dialog.addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      actions.setting(input.name as Toggle, input.checked);
    });
    // Menahan Enter atau Spasi tidak boleh menekan tombol di layar yang baru muncul.
    addEventListener('keydown', (e) => {
      if (e.repeat && (e.code === 'Space' || e.code === 'Enter')) e.preventDefault();
    });
    if (matchMedia('(pointer: coarse)').matches) this.touch();
    this.syncSettings();
    this.syncRecord();
  }

  touch = (): void => {
    this.stage.classList.add('touch');
  };

  show(name: Screen): void {
    for (const [key, el] of Object.entries(this.screens)) el.hidden = key !== name;
    if (name !== 'hud') delete this.stage.dataset.gaze;
    this.shown.gaze = '';
    const focus = { menu: 'play', hud: null, paused: 'resume', ending: null, result: 'again' }[name];
    if (name === 'ending' || name === 'result') {
      this.caption('');
      this.bubbleLeft = 0;
    }
    if (focus) this.el(focus).focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur();
    if (name === 'menu') this.syncRecord();
  }

  syncSettings(): void {
    const s = this.store.settings;
    for (const input of this.dialog.querySelectorAll('input')) input.checked = s[input.name as Toggle];
    this.el('sound').setAttribute('aria-pressed', String(s.sound));
    this.stage.classList.toggle('lefty', s.lefty);
    this.syncRecord();
  }

  startRound(): void {
    this.shown.message = '';
    this.shown.gaze = '';
    this.say(this.stage.classList.contains('touch') ? TEXT.hintTouch : TEXT.hintKeys, Infinity);
  }

  /** `now` dalam detik ronde, supaya pesan ikut berhenti saat jeda. */
  update(sim: Simulation): void {
    const s = this.shown;
    const left = Math.ceil(sim.left);
    if (s.left !== left) {
      s.left = left;
      this.el('left').textContent = String(left);
    }
    if (s.lives !== sim.lives) {
      s.lives = sim.lives;
      this.el('lives').setAttribute('aria-label', `Nyawa ${sim.lives} dari ${PLAYER.lives}`);
      [...this.el('lives').children].forEach((el, i) => el.classList.toggle('gone', i >= sim.lives));
    }
    const friends = `${sim.friends.following}/${FRIENDS.length}`;
    if (s.friends !== friends) {
      s.friends = friends;
      this.el('friends').textContent = friends;
    }
    const ready = Math.floor(jumpReady(sim.player, sim.tick) * 12);
    if (s.ready !== ready) {
      s.ready = ready;
      this.el('jump').style.setProperty('--ready', `${(ready / 12) * 100}%`);
    }
    const { danger } = sim;
    if (s.gaze !== danger) {
      s.gaze = danger;
      this.stage.dataset.gaze = danger;
      this.el('gaze-text').textContent = DANGER[danger];
    }
    const doubt = Math.ceil(sim.alert * 40);
    if (s.doubt !== doubt) {
      s.doubt = doubt;
      this.el('doubt').style.setProperty('--doubt', `${(doubt / 40) * 100}%`);
    }
    if (sim.time >= this.messageUntil) this.say('', Infinity);
  }

  event(e: SimEvent, sim: Simulation): void {
    const now = sim.time;
    if (e.type === 'enter') {
      if (e.hen.rooster) this.say(TEXT.rooster, now + 2.5);
      else if (e.hen.id === 0) this.say(TEXT.goal, now + 4);
    } else if (e.type === 'rustle') {
      if (e.cover === sim.cover) this.say(TEXT.mine, now + 1.6);
    } else if (e.type === 'stale') this.say(TEXT.stale, now + 2.5);
    else if (e.type === 'dusk') this.say(TEXT.dusk, now + 3);
    else if (e.type === 'spot') this.speak('Aaa!');
    else if (e.type === 'hurt') this.speak(sim.lives === 1 ? 'Aduh! Satu lagi habis!' : 'Aduh!');
    else if (e.type === 'join') this.speak(`Ayo, ${e.friend.name}!`);
    else if (e.type === 'lost') this.say(`${e.friend.name} dimakan ayam.`, now + 2);
    else if (e.type === 'call') this.speak(e.heard ? 'Woi! Eh, ayamnya dengar.' : 'Woi!');
  }

  result(r: Result, relaxed: boolean, fresh: boolean): void {
    this.el('result-title').textContent = titleText(r);
    this.el('result-cause').textContent = causeText(r);
    this.el('again').textContent = r.won ? `Lanjut hari ${r.day + 1}` : 'Coba lagi';
    const best = this.store.best(relaxed ? 'relaxed' : 'normal');
    const rows: [string, string][] = [
      ['Hari', String(r.day)],
      [fresh ? 'Rekor baru' : relaxed ? 'Rekor santai' : 'Rekor', best.wins ? `Lolos hari ${best.day}` : seconds(best.time)],
      ['Bertahan', seconds(r.time)],
      ['Teman ikut', `${r.friends}/${FRIENDS.length}`],
      ['Ketahuan', `${r.spotted} kali`],
    ];
    this.el('stats').replaceChildren(
      ...rows.map(([label, value]) => {
        const row = document.createElement('div');
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = label;
        dd.textContent = value;
        row.append(dt, dd);
        return row;
      }),
    );
  }

  /** Kata besar di adegan akhir. Teks kosong menghapusnya. */
  caption(text: string): void {
    const el = this.el('caption');
    el.textContent = text;
    el.classList.toggle('hit', !!text);
  }

  /** Balon kata di atas kepala pemain. */
  speak(text: string): void {
    this.bubbleLeft = 1.1;
    this.el('bubble').textContent = text;
  }

  /** Tempelkan balon kata dan panah ancaman ke posisi 3D. */
  overlay(dt: number, head: ScreenPoint, threat: number | null): void {
    this.bubbleLeft -= dt;
    const bubble = this.el('bubble');
    bubble.hidden = this.bubbleLeft <= 0 || !head.visible;
    if (!bubble.hidden) bubble.style.transform = `translate(${head.x.toFixed(1)}px, ${head.y.toFixed(1)}px) translate(-50%, -100%)`;
    const arrow = this.el('threat');
    arrow.hidden = threat === null;
    if (threat === null) return;
    const w = this.stage.clientWidth;
    const h = this.stage.clientHeight;
    const x = w / 2 + Math.cos(threat) * (w / 2 - 44);
    const y = h * 0.52 + Math.sin(threat) * h * 0.34;
    arrow.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${threat}rad)`;
  }

  private say(text: string, until: number): void {
    this.messageUntil = until;
    if (this.shown.message === text) return;
    this.shown.message = text;
    this.el('message').textContent = text;
  }

  private syncRecord(): void {
    const mode = this.store.settings.relaxed ? 'relaxed' : 'normal';
    const b: Best = this.store.best(mode);
    const name = mode === 'relaxed' ? 'Rekor santai' : 'Rekor';
    this.el('menu-record').textContent = b.wins ? `${name}: lolos hari ${b.day}` : b.time ? `${name}: bertahan ${seconds(b.time)}` : 'Bertahan sampai ayam masuk kandang.';
    const next = this.el('continue');
    next.hidden = !b.day;
    next.textContent = `Lanjut hari ${b.day + 1}`;
    for (const input of this.el('foods').querySelectorAll('input')) input.checked = input.value === this.store.food;
  }
}
