import { PLAYER } from '@ayam/game/config';
import { NET, type Refusal, type ServerMessage } from '@ayam/game/protocol';
import type { Simulation } from '@ayam/game/simulation';
import type { Speaker, Talk, TalkTrouble } from '../platform/talk';
import { NAMES, type Picker } from './picker';
import { AT, type PlaceSwitch } from './place-switch';
import { Print } from './print';
import type { ScreenPoint } from './view';

export type RoomState = Extract<ServerMessage, { t: 'room' }>;

export interface PartyActions {
  open(): void;
  create(name: string): void;
  join(code: string, name: string): void;
  back(): void;
  invite(): void;
  start(): void;
  leave(): void;
  watch(step: 1 | -1): void;
  /** Nyalakan suara, tahan dan lepas tombol bicara, ikon mic dan suara teman, lalu bisukan satu orang. */
  voice(): void;
  talk(on: boolean): void;
  mic(): void;
  ears(): void;
  hush(id: number): void;
  /** Tulisan yang ikut dibagikan bersama kartu juara. */
  text(): string;
  shared(): void;
}

const REFUSED: Record<Refusal, string> = {
  'tidak-ada': 'Ruangannya nggak ada. Cek lagi kodenya.',
  penuh: `Ruangannya sudah penuh, ${NET.maxMembers} orang.`,
  'server-penuh': 'Server lagi penuh. Coba lagi nanti.',
  'bukan-tuan-rumah': 'Cuma tuan rumah yang bisa mulai.',
  'kurang-orang': `Butuh minimal ${NET.minPlayers} orang.`,
  'sedang-main': 'Permainannya sudah jalan.',
  'kunci-salah': 'Tempatmu di ruangan itu sudah dilepas.',
  'pesan-salah': 'Ada yang salah. Muat ulang halamannya.',
};

const TROUBLE: Record<NonNullable<TalkTrouble>, string> = {
  mic: 'Mic-nya belum diizinkan. Ketuk ikon mic buat coba lagi.',
  server: 'Suaranya nggak nyambung. Coba lagi sebentar.',
  full: 'Tunggu giliran, tiga orang lagi ngomong.',
};
/** Ditekan lebih singkat dari ini berarti belum tahu tombolnya harus ditahan. */
const TAP = 300;

/** Tanda tuan rumah. Tulisannya terlalu panjang untuk daftar dua kolom. */
function crown(): HTMLElement {
  const span = Object.assign(document.createElement('span'), { className: 'host', title: 'Tuan rumah' });
  span.setAttribute('role', 'img');
  span.setAttribute('aria-label', 'tuan rumah');
  span.innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><path d="M3 8l4.500 4L12 5l4.500 7L21 8l-2 10H5z" /></svg>';
  return span;
}

const lasted = (time: number) => (time < 60 ? `${Math.floor(time)} dtk` : `${Math.floor(time / 60)} mnt ${Math.floor(time % 60)} dtk`);

/** Semua yang hanya muncul saat main bareng. */
export class PartyUi {
  readonly dialog = document.querySelector<HTMLDialogElement>('#leave')!;
  readonly print: Print;
  private readonly el = (id: string) => document.getElementById(id)!;
  private readonly nick = this.el('nick') as HTMLInputElement;
  private readonly code = this.el('code') as HTMLInputElement;
  private readonly tagOf = new Map<number, HTMLElement>();
  private crewShown = '';
  private restShown = '';
  private speakers = new Map<number, Speaker>();
  private you = 0;
  private voiceOn = false;
  private micOpen = false;
  canTalk = false;

  constructor(private readonly stage: HTMLElement, private readonly picker: Picker, private readonly places: PlaceSwitch, private readonly actions: PartyActions) {
    const click = (id: string, fn: () => void) => this.el(id).addEventListener('click', fn);
    this.print = new Print(this.el('board'), actions.text, actions.shared);
    click('together', actions.open);
    click('create', () => actions.create(this.nick.value));
    click('form-back', actions.back);
    this.el('form-body').addEventListener('submit', (e) => {
      e.preventDefault();
      const code = this.code.value.trim();
      if (code) actions.join(code, this.nick.value);
      else {
        this.error('Isi kode ruangannya dulu, atau bikin ruangan baru.');
        this.code.focus();
      }
    });
    this.code.addEventListener('input', () => this.lead());
    click('invite', actions.invite);
    click('begin', actions.start);
    click('rematch', actions.start);
    click('lobby-leave', actions.leave);
    click('board-leave', actions.leave);
    this.hold(this.el('talk'));
    for (const [name, fn] of [['mic', actions.mic], ['ears', actions.ears]] as const) for (const b of document.querySelectorAll(`.${name}`)) b.addEventListener('click', fn);
    click('watch-prev', () => actions.watch(-1));
    click('watch-next', () => actions.watch(1));
    this.dialog.addEventListener('close', () => {
      const go = this.dialog.returnValue === 'leave';
      this.dialog.returnValue = '';
      if (go) actions.leave();
    });
  }

  /** Tombol di menu. Disembunyikan kalau server belum dipasang. */
  offer(): void {
    this.el('together').hidden = false;
  }

  form(name: string, code: string): void {
    this.nick.value = name;
    this.code.value = code;
    this.lead();
    this.busy(false);
    this.error('');
  }

  /** Tombol utama mengikuti isi kode: masuk kalau ada, bikin baru kalau kosong. */
  private lead(): void {
    const has = !!this.code.value.trim();
    this.el('enter').classList.toggle('primary', has);
    this.el('create').classList.toggle('primary', !has);
  }

  busy(on: boolean): void {
    for (const id of ['enter', 'create']) (this.el(id) as HTMLButtonElement).disabled = on;
    this.el('enter').textContent = on ? 'Nyambung...' : 'Masuk ruangan';
  }

  error(text: string): void {
    this.el('form-error').hidden = !text;
    this.el('form-error').textContent = text;
  }

  refused(why: Refusal): void {
    this.busy(false);
    this.error(REFUSED[why]);
  }

  /** Isi layar tunggu dan papan urutan. */
  room(r: RoomState, you: number): void {
    const host = r.members.find((m) => m.id === r.host);
    const mine = r.host === you;
    this.you = you;
    this.places.choose(r.place);
    this.places.lock(!mine);
    const ready = r.members.filter((m) => m.on).length >= NET.minPlayers;
    this.el('lobby-title').textContent = r.code;
    this.el('lobby-note').textContent = !ready ? 'Kode ruanganmu. Ajak minimal satu teman.' : mine ? 'Semua sudah siap? Kamu yang mulai.' : `Nunggu ${host?.name} mulai.`;
    this.el('members').replaceChildren(...r.members.map((m) => {
      const li = document.createElement('li');
      li.dataset.id = String(m.id);
      li.append(this.picker.badge(m.food), m.name);
      li.classList.toggle('me', m.id === you);
      li.classList.toggle('off', !m.on);
      if (!m.on) li.append(Object.assign(document.createElement('small'), { textContent: ' putus' }));
      else if (m.id === r.host) li.append(crown());
      return li;
    }));
    this.mark();
    // Satu tombol utama saja: ajak dulu kalau masih sendirian, mulai kalau temannya sudah ada.
    this.el('begin').hidden = !mine || !ready;
    this.el('invite').classList.toggle('primary', !ready);
    const again = this.el('rematch') as HTMLButtonElement;
    again.hidden = !mine;
    again.disabled = !ready;

    const first = r.standings.filter((s) => s.place === 1);
    this.el('board-title').textContent = first.length > 2 ? `${first.length} orang juara bareng!` : first.some((s) => s.id === you) ? (first.length > 1 ? 'Kamu juara bareng!' : 'Kamu juara!') : `${first.map((s) => s.name).join(' dan ')} juara!`;
    this.el('board-note').textContent = !ready ? 'Tinggal kamu di ruangan ini.' : mine ? 'Main lagi di ruangan yang sama?' : `Nunggu ${host?.name} mulai lagi.`;
    this.el('ranks').replaceChildren(...r.standings.map((s) => {
      const li = document.createElement('li');
      li.classList.toggle('me', s.id === you);
      li.classList.toggle('top', s.place === 1);
      const cell = (text: string, tag = 'span') => Object.assign(document.createElement(tag), { textContent: text });
      li.append(cell(`${s.place}.`), cell(s.name), cell(`hari ${s.day}, ${lasted(s.time)}`, 'small'));
      return li;
    }));
  }

  /** Tombol suara hanya ada kalau server suaranya ada. */
  voiced(on: boolean): void {
    this.canTalk = on;
    this.el('voice').hidden = !on;
    for (const el of document.querySelectorAll<HTMLElement>('.comms')) el.hidden = !on;
  }

  voice(t: Talk): void {
    const on = t.state === 'on';
    const talk = this.el('talk') as HTMLButtonElement;
    this.voiceOn = on;
    talk.disabled = t.state === 'joining' || (on && !t.ready);
    talk.classList.toggle('hold', on);
    talk.textContent = t.state === 'joining' ? 'Nyambung...' : !on ? 'Nyalain suara' : t.open ? 'Mic nyala' : t.live ? 'Lagi ngomong' : t.ready ? 'Tahan buat ngomong' : t.trouble === 'mic' ? 'Cuma dengerin' : 'Nyiapin mic...';
    if (on) talk.setAttribute('aria-pressed', String(t.live));
    else talk.removeAttribute('aria-pressed');
    for (const [name, active] of [['mic', t.open], ['ears', on && !t.deaf]] as const) {
      for (const b of document.querySelectorAll<HTMLButtonElement>(`.${name}`)) {
        // Di ruang tunggu, satu tombol "Nyalain suara" sudah cukup sampai tersambung.
        if (b.closest('#voice')) b.hidden = !on;
        b.disabled = t.state === 'joining';
        b.setAttribute('aria-pressed', String(active));
      }
    }
    this.micOpen = t.open;
    this.hint(this.trouble(t));
    this.speakers = t.speakers();
    if (on) this.speakers.set(this.you, { muted: false, speaking: t.live });
    this.mark();
  }

  trouble(t: Talk): string {
    return t.trouble ? TROUBLE[t.trouble] : '';
  }

  private hint(text: string): void {
    this.el('talk-note').hidden = !text;
    this.el('talk-note').textContent = text;
  }

  /** Tandai siapa yang menyalakan suara dan siapa yang sedang bicara. Nama orang lain jadi tombol bisukan. */
  private mark(): void {
    const loud = (id: number) => { const s = this.speakers.get(id); return !!s?.speaking && !s.muted; };
    for (const li of this.el('crew').children as HTMLCollectionOf<HTMLElement>) li.classList.toggle('speaking', loud(Number(li.dataset.id)));
    for (const [id, tag] of this.tagOf) tag.classList.toggle('speaking', loud(id));
    const list = this.el('members');
    list.classList.toggle('voiced', this.voiceOn);
    for (const li of list.children as HTMLCollectionOf<HTMLElement>) {
      const id = Number(li.dataset.id);
      const s = this.speakers.get(id);
      let button = li.querySelector('button');
      if (s && id !== this.you && !button) {
        button = document.createElement('button');
        button.append(...li.childNodes);
        button.addEventListener('click', () => this.actions.hush(id));
        li.append(button);
      } else if (!s && button) {
        button.querySelector('.hush')?.remove();
        button.replaceWith(...button.childNodes);
      }
      li.classList.toggle('voiced', !!s && id === this.you);
      li.classList.toggle('speaking', !!s?.speaking && !s.muted);
      li.classList.toggle('hushed', !!s?.muted);
      if (!s || id === this.you) continue;
      button!.setAttribute('aria-pressed', String(s.muted));
      button!.title = s.muted ? 'Dengerin lagi' : 'Bisukan';
      const tag = button!.querySelector('.hush');
      if (s.muted && !tag) button!.append(Object.assign(document.createElement('small'), { className: 'hush', textContent: ' dibisukan' }));
      else if (!s.muted) tag?.remove();
    }
  }

  /** Satu tombol: nyalakan suara, lalu tahan untuk bicara dengan jari, mouse, spasi, atau Enter. */
  private hold(b: HTMLElement): void {
    const { actions } = this;
    let since = 0;
    const down = () => {
      // Mic sedang nyala terus: tombol tengah jadi cara cepat mematikannya.
      if (this.micOpen) return actions.mic();
      since = performance.now();
      actions.talk(true);
    };
    const up = () => {
      if (!since) return;
      const tap = performance.now() - since < TAP;
      since = 0;
      actions.talk(false);
      if (tap) this.hint('Tahan tombolnya selama kamu ngomong.');
    };
    b.addEventListener('pointerdown', (e) => {
      if (!this.voiceOn || e.button) return;
      b.setPointerCapture(e.pointerId);
      down();
    });
    for (const end of ['pointerup', 'pointercancel', 'blur']) b.addEventListener(end, up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('keydown', (e) => {
      if (!this.voiceOn || (e.key !== ' ' && e.key !== 'Enter')) return;
      e.preventDefault();
      if (!e.repeat) down();
    });
    b.addEventListener('keyup', (e) => (e.key === ' ' || e.key === 'Enter') && up());
    b.addEventListener('click', () => this.voiceOn || actions.voice());
  }

  /** Layar juara berisi kartu foto. Null mengembalikannya jadi papan urutan biasa. */
  crown(standings: RoomState['standings'] | null, sim?: Simulation): void {
    this.el('board').classList.toggle('framed', !!standings);
    if (!standings || !sim) return this.print.load(null);
    const [me, ...rest] = standings;
    const rivals = rest.map((s) => s.name);
    const facts = {
      title: `${me.name} juara!`,
      cause: `Terakhir bertahan dari ${standings.length} pemain`,
      seconds: Math.floor(me.time),
      won: true,
      notes: [`Sampai hari ${me.day} di ${AT[sim.place.name]}`, `Jadi ${NAMES[me.food].toLowerCase()}`, `Ketahuan ${sim.me.spotted} kali`],
      trail: [],
      rivals,
    };
    this.print.load(facts, `Kartu juara. ${facts.title} ${facts.cause}, ${facts.seconds} detik. ${facts.notes.join('. ')}. Ngalahin ${rivals.join(', ')}.`);
  }

  invited(copied: boolean): void {
    this.el('invite').textContent = copied ? 'Tautan tersalin' : 'Ajak teman';
  }

  /** Papan kecil siapa yang masih hidup, siapa yang ditelan. */
  crew(sim: Simulation, r: RoomState, you: number): void {
    const name = (id: number) => r.members.find((m) => m.id === id)?.name ?? r.standings.find((s) => s.id === id)?.name ?? '';
    // Yang ditelan di hari sebelumnya tidak ada lagi di halaman, tapi tetap ada di daftar.
    const rows = [...r.standings].sort((a, b) => a.id - b.id).map(({ id, food }) => {
      const w = sim.survivors.find((o) => o.id === id);
      const lives = w?.alive ? w.lives : 0;
      return { id, name: name(id), food, lives, off: lives > 0 && r.members.find((m) => m.id === id)?.on === false };
    });
    const key = JSON.stringify(rows);
    if (key === this.crewShown) return;
    this.crewShown = key;
    this.el('crew').replaceChildren(...rows.map((o) => {
      const li = document.createElement('li');
      li.dataset.id = String(o.id);
      li.append(Object.assign(document.createElement('span'), { textContent: o.name }));
      li.classList.toggle('me', o.id === you);
      li.classList.toggle('out', !o.lives);
      if (o.off) li.append('putus');
      else if (o.lives) {
        const pips = document.createElement('span');
        pips.setAttribute('role', 'img');
        pips.setAttribute('aria-label', `nyawa ${o.lives}`);
        for (let i = 0; i < PLAYER.lives; i++) {
          const pip = this.picker.life(o.food);
          pip.classList.toggle('gone', i >= o.lives);
          pips.append(pip);
        }
        li.append(pips);
      } else li.append(Object.assign(document.createElement('span'), { className: 'unseen', textContent: 'sudah ditelan' }));
      return li;
    }));
    this.mark();
  }

  /** Nama pemain yang sedang ditonton, atau null kalau sedang main sendiri. */
  watching(name: string | null, choices: number): void {
    this.stage.toggleAttribute('data-watching', name !== null);
    this.el('watch').hidden = name === null;
    this.el('watched').textContent = name;
    this.el('watch-prev').hidden = this.el('watch-next').hidden = choices < 2;
  }

  tags(list: { id: number; name: string; at: ScreenPoint }[]): void {
    const seen = new Set<number>();
    for (const { id, name, at } of list) {
      if (!at.visible) continue;
      seen.add(id);
      let tag = this.tagOf.get(id);
      if (!tag) {
        tag = document.createElement('span');
        this.tagOf.set(id, tag);
        this.el('tags').append(tag);
      }
      if (tag.textContent !== name) tag.textContent = name;
      tag.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (const [id, tag] of this.tagOf) tag.hidden = !seen.has(id);
  }

  /** Hitung mundur ke hari berikutnya. Null menyembunyikannya. */
  rest(day: number, left: number | null): void {
    this.sign(left === null ? '' : `Hari ${day} mulai dalam ${Math.max(1, Math.ceil(left))}`, false);
  }

  /** Tulisan di atas adegan. */
  sign(text: string, skippable: boolean): void {
    if (text === this.restShown) return;
    this.restShown = text;
    this.el('rest').hidden = !text;
    this.el('rest').textContent = text;
    this.el('skip').hidden = !!text && !skippable;
  }

  online(on: boolean): void {
    this.el('net').hidden = on;
  }

  /** Ganti isi HUD antara main sendiri dan main bareng. */
  mode(party: boolean): void {
    this.crewShown = '';
    this.el('crew').hidden = !party;
    this.el('friends-label').textContent = party ? 'Hidup' : 'Teman';
    this.el('call').textContent = party ? 'Teriak' : 'Panggil';
    this.el('keys').textContent = party ? `Spasi lompat · E teriak · Q skill${this.canTalk ? ' · M mic' : ''} · Geser mouse putar kamera` : 'Spasi lompat · E panggil teman · Q skill · Geser mouse putar kamera';
    this.el('pause').setAttribute('aria-label', party ? 'Menu' : 'Jeda');
    if (party) return;
    this.watching(null, 0);
    this.tags([]);
    this.rest(0, null);
    this.online(true);
  }
}
