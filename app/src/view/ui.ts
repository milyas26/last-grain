import type { PlaceChoice } from '@ayam/game/places';
import { compare, dailyNumber, dailyRound, fullOf, toScore, type Challenge, type Round } from '@ayam/game/challenge';
import { PLAYER, roundOf } from '@ayam/game/config';
import { drawCard, type Facts } from './card';
import { line, type Moment } from './lines';
import { NAMES, Picker } from './picker';
import { AT, PlaceSwitch } from './place-switch';
import { FRIENDS, type Food } from '@ayam/game/friends';
import { jumpReady } from '@ayam/game/player';
import type { Danger, Result, SimEvent, Simulation } from '@ayam/game/simulation';
import type { Mark } from '@ayam/game/trail';
import type { Way } from '../platform/install';
import type { Shared } from '../platform/share';
import type { ScreenPoint } from './view';
import type { Best, Store, Toggle } from '../platform/storage';

export type Screen = 'menu' | 'hud' | 'paused' | 'ending' | 'result' | 'form' | 'lobby' | 'board';

export interface UiActions {
  start(): void;
  daily(): void;
  again(): void;
  share(): void;
  save(): void;
  menu(): void;
  pause(): void;
  resume(): void;
  skip(): void;
  /** Pasang di layar utama, atau tutup sarannya. */
  install(): void;
  later(): void;
  food(food: Food): void;
  place(place: PlaceChoice): void;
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

const icon = (path: string, more = '') => `<svg class="key ${more}" viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="${path}" /></svg>`;
const SHARE = icon('M12 15V3M8 7l4-4l4 4M8 10H5v11h14V10h-3');
const DOTS = icon('M5 12h.01M12 12h.01M19 12h.01', 'dots');
const PLUS = icon('M4 4h16v16H4zM12 8v8M8 12h8');
/** Nama tombol di iPhone mengikuti bahasa HP-nya. */
const local = navigator.language.toLowerCase().startsWith('id');
const named = (id: string, en: string) => `<b>${local ? id : en}</b>`;
const share = `${SHARE} ${named('Bagikan', 'Share')}`;
const add = `Geser ke bawah, ketuk ${PLUS} ${named('Tambah ke Layar Utama', 'Add to Home Screen')}.`;
const done = `Ketuk ${named('Tambah', 'Add')} di pojok kanan atas, lalu buka gamenya dari ikon baru.`;

const STEPS: Record<Exclude<Way, 'prompt' | null>, string[]> = {
  ios: [`Ketuk ${share} di bawah layar. Kalau HP direbahkan, ada di kanan atas.`, add, done],
  'ios-menu': [`Ketuk ${DOTS} di samping alamat, lalu ${share}. Kalau ${SHARE} sudah kelihatan, langsung ketuk itu.`, add, `Biarkan ${named('Buka sebagai App Web', 'Open as Web App')} menyala.`, done],
  'ios-side': [`Ketuk ${share} di samping alamat.`, add, done],
  android: ['Ketuk menu browser, biasanya titik tiga di pojok.', 'Pilih "Instal aplikasi" atau "Tambahkan ke layar utama".', 'Buka gamenya dari ikon baru di layar utama.'],
  inapp: ['Halaman ini terbuka di dalam aplikasi lain, jadi belum bisa dipasang.', 'Buka menu di pojok layar, lalu pilih buka di browser.', 'Dari sana, buka Pengaturan dan ketuk Pasang di layar utama.'],
};

const seconds = (t: number) => `${Math.floor(t)} dtk`;
/** Untuk skor dalam persepuluh detik. */
const lasted = (time: number, day: number) => (time >= fullOf(day) ? 'selamat sampai magrib' : `bertahan ${Math.floor(time / 10)} detik`);

const MARK: Record<Mark, string> = { safe: 'ngumpet', open: 'di tempat terbuka', chase: 'dikejar', hurt: 'kepatuk', eaten: 'ditelan', none: 'tidak sampai' };

function versusText(r: Result, foe: Challenge['score']): string {
  const mine = toScore(r);
  const d = compare(mine, foe);
  if (d === 0) return 'Seri sama temanmu.';
  if (mine.time === foe.time) return d > 0 ? `Kamu menang! Temanmu cuma menyelamatkan ${foe.friends}.` : `Kalah tipis. Temanmu menyelamatkan ${foe.friends}.`;
  const gap = Math.abs(mine.time - foe.time) / 10;
  const by = gap < 1 ? 'kurang dari 1 detik' : `${Math.floor(gap)} detik`;
  return d > 0 ? `Kamu menang ${by} dari temanmu!` : `Kalah ${by} dari temanmu.`;
}

function titleOf(r: Result): Moment {
  if (r.won) return r.friends === FRIENDS.length ? 'everyone' : r.spotted ? 'spotted' : 'unseen';
  const part = r.time / roundOf(r.day);
  return part < 0.3 ? 'early' : part < 0.7 ? 'middle' : 'late';
}

function causeOf(r: Result): Moment {
  if (r.won) return r.friends ? 'withFriends' : 'byMyself';
  return r.hen?.rooster ? 'byRooster' : 'byHen';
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
    form: this.el('form'),
    lobby: this.el('lobby'),
    board: this.el('board'),
  };
  private readonly shown = { left: -1, ready: -1, doubt: -1, gaze: '', lives: -1, friends: '', message: '' };
  /** Kartu hasil siap bagikan. Null sampai gambarnya jadi. */
  card: File | null = null;
  private facts: Facts | null = null;
  /** Jumlah pemain sejak permainan bersama dimulai. */
  crewSize = 0;
  private dared = false;
  readonly picker: Picker;
  readonly places: PlaceSwitch;
  private messageUntil = 0;
  /** Karakter yang sedang bicara. */
  voice: () => Food = () => this.store.food;
  private bubbleHalf = 0;
  private bubbleLeft = 0;
  constructor(
    private readonly stage: HTMLElement,
    private readonly store: Store,
    actions: UiActions,
  ) {
    const click = (id: string, fn: () => void) => this.el(id).addEventListener('click', fn);
    click('play', actions.start);
    click('daily', () => {
      this.dialog.close();
      actions.daily();
    });
    click('plain', actions.menu);
    click('share', actions.share);
    click('save', actions.save);
    click('again', actions.again);
    click('restart', actions.again);
    click('home', actions.menu);
    this.picker = new Picker(actions.food);
    this.places = new PlaceSwitch(actions.place);
    click('pause', actions.pause);
    click('resume', actions.resume);
    click('skip', actions.skip);
    click('nudge-no', actions.later);
    for (const b of document.querySelectorAll('.install')) b.addEventListener('click', actions.install);
    click('sound', () => actions.setting('sound', !store.settings.sound));
    for (const b of document.querySelectorAll('.open-settings')) b.addEventListener('click', () => this.dialog.showModal());
    this.dialog.addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      if (input.type === 'checkbox') actions.setting(input.name as Toggle, input.checked);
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
    const focus = { menu: 'play', hud: null, paused: 'resume', ending: null, result: 'again', form: 'nick', lobby: 'invite', board: 'rematch' }[name];
    if (name !== 'hud') {
      this.caption('');
      this.bubbleLeft = 0;
    }
    if (focus && !(name === 'form' && this.stage.classList.contains('touch'))) this.el(focus).focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur();
    // Tantangan harian hanya dari beranda, bukan di tengah ronde.
    this.el('menu-only').hidden = name !== 'menu';
    if (name === 'menu') this.syncRecord();
    else if (name === 'lobby') this.picker.choose(this.store.food);
  }

  syncSettings(): void {
    const s = this.store.settings;
    for (const input of this.dialog.querySelectorAll<HTMLInputElement>('[type=checkbox]')) input.checked = s[input.name as Toggle];
    this.el('sound').setAttribute('aria-pressed', String(s.sound));
    this.stage.classList.toggle('lefty', s.lefty);
    this.syncRecord();
  }

  /** Menu untuk yang datang dari tautan teman. Null mengembalikan menu biasa. */
  challenge(c: Challenge | null): void {
    const line = this.el('dare');
    line.hidden = !c;
    if (c) {
      const friends = c.score.friends ? `, ${c.score.friends} teman selamat` : '';
      line.textContent = `Temanmu ${lasted(c.score.time, c.round.day)}${friends}. Kalahin di ${AT[c.round.place]} yang sama!`;
    }
    this.el('play').textContent = c ? 'Terima tantangan' : 'Main';
    this.el('plain').hidden = !c;
    this.dared = !!c;
    this.el('menu').classList.toggle('dared', this.dared);
    this.syncRecord();
  }

  /** `can` menampilkan tombol di Pengaturan, `suggest` menampilkan saran di beranda. */
  installable(can: boolean, suggest: boolean): void {
    this.el('install').hidden = !can;
    this.el('nudge').hidden = !can || !suggest;
  }

  /** Petunjuk memasang untuk browser yang tidak punya jendela pasang sendiri. */
  guide(way: keyof typeof STEPS): void {
    this.dialog.close();
    this.el('guide-steps').replaceChildren(
      ...STEPS[way].map((text) => {
        const step = document.createElement('li');
        step.innerHTML = text;
        return step;
      }),
    );
    (this.el('guide') as HTMLDialogElement).showModal();
  }

  /** Sisa detik sebelum hari berikutnya dimulai sendiri. `null` kalau tidak ada. */
  countdown(left: number | null): void {
    const text = left === null ? '' : seconds(Math.max(1, Math.ceil(left)));
    const el = this.el('again-left');
    if (el.textContent === text) return;
    el.hidden = !text;
    el.textContent = text;
  }

  /** Susun kartu hasil dari foto adegannya, untuk layar dan untuk dibagikan. */
  picture(photo: HTMLCanvasElement): void {
    const { facts } = this;
    if (!facts) return;
    drawCard(photo, facts).toBlob((blob) => {
      if (!blob || facts !== this.facts) return;
      this.card = new File([blob], `awas-ayam-${facts.seconds}-detik.png`, { type: 'image/png' });
      (this.el('save') as HTMLButtonElement).disabled = false;
      const img = this.el('card') as HTMLImageElement;
      URL.revokeObjectURL(img.src);
      img.src = URL.createObjectURL(blob);
    }, 'image/png');
  }

  /** Keluarkan kartunya begitu gambarnya siap. True sekali saja, saat kartunya baru muncul. */
  develop(): boolean {
    const { classList } = this.el('result');
    if (!this.card || classList.contains('snapped') || !(this.el('card') as HTMLImageElement).complete) return false;
    classList.add('snapped');
    return true;
  }

  saved(): void {
    this.el('save').textContent = 'Tersimpan';
    this.el('share-status').textContent = 'Gambar kartu tersimpan di unduhan.';
  }

  shared(outcome: Shared, text: string): void {
    if (outcome === 'failed') prompt('Salin teks ini:', text);
    if (outcome !== 'copied' && outcome !== 'saved') return;
    this.el('share').textContent = outcome === 'saved' ? 'Tersimpan' : 'Tersalin';
    this.el('share-status').textContent = outcome === 'saved' ? 'Gambar kartu tersimpan di unduhan. Teks dan tautannya sudah tersalin.' : 'Hasil tersalin ke papan klip.';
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
    const friends = sim.shared ? `${sim.survivors.filter((w) => w.alive).length}/${this.crewSize}` : `${sim.friends.following}/${FRIENDS.length}`;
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
    if ('who' in e && e.who !== sim.me) return;
    const now = sim.time;
    if (e.type === 'enter') {
      if (e.hen.rooster) this.say(TEXT.rooster, now + 2.5);
      else if (e.hen.id === 0) this.say(TEXT.goal, now + 4);
    } else if (e.type === 'rustle') {
      if (e.cover === sim.cover) this.say(TEXT.mine, now + 1.6);
    } else if (e.type === 'stale') this.say(TEXT.stale, now + 2.5);
    else if (e.type === 'dusk') this.say(TEXT.dusk, now + 3);
    else if (e.type === 'spot') {
      if (!sim.shared || e.hen.prey === sim.me) this.utter('chased');
    }
    else if (e.type === 'hurt') this.utter(sim.lives === 1 ? 'last' : 'hurt');
    else if (e.type === 'join') this.utter('join', e.friend.name);
    else if (e.type === 'lost') this.say(this.line('gone', { nama: e.friend.name }), now + 2.5);
    else if (e.type === 'call') this.utter(e.heard ? 'heard' : sim.shared ? 'shout' : 'call');
  }

  result(r: Result, round: Round, challenge: Challenge | null, fresh: boolean): void {
    const { relaxed, daily } = round;
    this.el('result-title').textContent = this.line(titleOf(r));
    this.el('result-cause').textContent = this.line(causeOf(r), { n: r.friends });
    const versus = this.el('versus');
    versus.hidden = !challenge;
    if (challenge) versus.textContent = versusText(r, challenge.score);
    this.el('again-label').textContent = challenge || daily ? 'Coba lagi' : r.won ? `Lanjut hari ${r.day + 1}` : 'Coba lagi';
    this.el('share').textContent = 'Bagikan';
    this.el('save').textContent = 'Simpan';
    (this.el('save') as HTMLButtonElement).disabled = true;
    this.el('share-status').textContent = '';
    const best = this.store.best(relaxed ? 'relaxed' : 'normal');
    const tried = daily ? this.store.daily(daily) : null;
    const record = fresh ? 'Rekor baru!' : `Rekor ${best.wins ? `lolos hari ${best.day}` : seconds(best.time)}`;
    this.facts = {
      title: this.el('result-title').textContent!,
      cause: this.el('result-cause').textContent!,
      seconds: Math.floor(r.time),
      won: r.won,
      notes: [
        `${daily ? `Tantangan #${daily}` : `Hari ${r.day}`}${relaxed ? ' santai' : ''} di ${AT[round.place]}, jadi ${NAMES[this.voice()]}`,
        `Ketahuan ${r.spotted} kali`,
        r.friends ? `Bareng ${r.friends} teman` : daily ? `Percobaan ke-${tried?.tries ?? 1}` : challenge ? 'Tantangan teman' : record,
      ],
      trail: r.trail,
    };
    this.card = null;
    this.el('card').removeAttribute('src');
    this.el('result').classList.remove('snapped');
    const { facts } = this;
    this.el('card').setAttribute('alt', `Kartu hasil. ${facts.won ? 'Selamat sampai magrib' : 'Bertahan'}, ${facts.seconds} detik. ${facts.notes.join('. ')}. Jejak ronde: ${r.trail.map((m) => MARK[m]).join(', ')}.`);
  }

  /** Kata besar di adegan akhir. Teks kosong menghapusnya. */
  caption(text: string): void {
    const el = this.el('caption');
    el.textContent = text;
    el.classList.toggle('hit', !!text);
    el.classList.toggle('long', text.length > 8);
  }

  /** Balon kata di atas kepala pemain. */
  speak(text: string): void {
    // Kalimat panjang diberi waktu baca lebih lama.
    this.bubbleLeft = Math.max(1.1, 0.5 + text.length * 0.05);
    this.bubbleHalf = 0;
    this.el('bubble').textContent = text;
  }

  /** Kalimat acak untuk karakter yang sedang tampil. */
  line(moment: Moment, fill: { nama?: string; n?: number } = {}): string {
    return line(moment, this.voice(), fill);
  }

  utter(moment: Moment, nama?: string): void {
    this.speak(this.line(moment, { nama }));
  }

  /** Tempelkan balon kata dan panah ancaman ke posisi 3D. */
  overlay(dt: number, head: ScreenPoint, threat: number | null): void {
    this.bubbleLeft -= dt;
    const bubble = this.el('bubble');
    bubble.hidden = this.bubbleLeft <= 0 || !head.visible;
    if (!bubble.hidden) {
      this.bubbleHalf ||= bubble.offsetWidth / 2;
      // Kalimat panjang jangan sampai terpotong tepi layar.
      const edge = this.bubbleHalf + 8;
      const x = Math.max(edge, Math.min(this.stage.clientWidth - edge, head.x));
      bubble.style.transform = `translate(${x.toFixed(1)}px, ${head.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    const arrow = this.el('threat');
    arrow.hidden = threat === null;
    if (threat === null) return;
    const w = this.stage.clientWidth;
    const h = this.stage.clientHeight;
    const x = w / 2 + Math.cos(threat) * (w / 2 - 44);
    const y = h * 0.52 + Math.sin(threat) * h * 0.34;
    arrow.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${threat}rad)`;
  }

  /** Pesan singkat di tengah permainan. `until` dalam detik ronde. */
  say(text: string, until: number): void {
    this.messageUntil = until;
    if (this.shown.message === text) return;
    this.shown.message = text;
    this.el('message').textContent = text;
  }

  private syncRecord(): void {
    const mode = this.store.settings.relaxed ? 'relaxed' : 'normal';
    const b: Best = this.store.best(mode);
    const name = mode === 'relaxed' ? 'Rekor santai' : 'Rekor';
    this.el('menu-record').textContent = b.wins ? `${name}: lolos hari ${b.day}` : b.time ? `${name}: bertahan ${seconds(b.time)}` : '';
    this.el('menu-record').hidden = this.dared || !(b.wins || b.time);
    const n = dailyNumber(Date.now());
    const d = this.store.daily(n);
    this.el('daily').textContent = d ? `Harian #${n}: ${d.time >= fullOf(dailyRound(n).day) ? 'selamat' : seconds(d.time / 10)}` : `Tantangan harian #${n}`;
    this.picker.choose(this.store.food);
    this.places.choose(this.store.place);
    this.places.lock(false);
  }
}
