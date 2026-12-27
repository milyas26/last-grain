import type { Food } from '@ayam/game/friends';
import { CREW, HZ } from '@ayam/game/config';
import { dayOf, openDay, putSnap, snapOf } from '@ayam/game/mirror';
import type { PlaceChoice } from '@ayam/game/places';
import type { ClientMessage, ServerMessage } from '@ayam/game/protocol';
import { Replica } from '@ayam/game/replica';
import type { SimEvent, Simulation } from '@ayam/game/simulation';
import { FixedStepper } from '@ayam/game/stepper';
import type { Flock } from './platform/flock';
import type { Input } from './platform/input';
import type { Mood } from './platform/music';
import { Link, savedSeat } from './platform/link';
import type { Score } from './platform/score';
import { crownText, share } from './platform/share';
import type { Store } from './platform/storage';
import { Talk } from './platform/talk';
import { PHOTO } from './view/card';
import { CHAMPION, endOf, LOST, POSE, WON } from './view/cinema';
import { PartyUi, type RoomState } from './view/party-ui';
import type { Ui } from './view/ui';
import type { Cast, View } from './view/view';

/** play: main atau menonton. loss: adegan ditelan. rest: adegan magrib dan hitung mundur. crown: perayaan juara. */
type Stage = 'form' | 'lobby' | 'play' | 'loss' | 'rest' | 'crown' | 'board';

export interface PartyParts {
  url: string;
  stage: HTMLElement;
  store: Store;
  view: View;
  ui: Ui;
  input: Input;
  score: Score;
  flock: Flock;
  sound(e: SimEvent, sim: Simulation): void;
  /** Ganti pemandangan di belakang ruang tunggu. */
  scene(place: PlaceChoice): void;
  /** Simpul terakhir suara game sebelum speaker. */
  speaker(): AudioNode | null;
  /** Bunyi cekrek saat kartu juara keluar. */
  shutter(): void;
  /** Kartu juara sudah dibagikan. */
  shared(): void;
  /** Masuk dan keluar dari mode main bareng. */
  enter(): void;
  exit(): void;
}

export class Party {
  readonly ui: PartyUi;
  readonly replica = new Replica();
  /** Suara antar pemain. */
  readonly talk = new Talk(() => {
    this.ui.voice(this.talk);
    const why = this.ui.trouble(this.talk);
    const fresh = why !== this.told;
    this.told = why;
    if (why && fresh && this.stage === 'play' && this.replica.sim) this.p.ui.say(why, this.replica.sim.time + 3);
  }, () => this.p.speaker());
  stage: Stage = 'form';
  private readonly stepper = new FixedStepper();
  private link: Link | null = null;
  private room: RoomState | null = null;
  private since = 0;
  /** Masalah suara yang terakhir diberitahukan, supaya tidak diulang terus. */
  private told = '';
  private restUntil = 0;
  private alpha = 1;
  /** Halaman beku tempat adegan ditelan diputar, sementara permainan aslinya jalan terus. */
  private still: Simulation | null = null;
  /** Kartu juara menunggu difoto. Hanya untuk pemain yang juara. */
  private posing = false;

  constructor(private readonly p: PartyParts) {
    this.ui = new PartyUi(p.stage, p.ui.picker, p.ui.places, {
      open: () => this.open(''),
      create: (name) => this.connect({ t: 'create', name, food: p.store.food, place: p.store.place }, name),
      join: (code, name) => this.connect({ t: 'join', code, name, food: p.store.food }, name),
      back: () => this.quit(),
      invite: () => void this.invite(),
      start: () => this.link?.send({ t: 'start' }),
      leave: () => this.quit(),
      watch: (step) => this.watch(step),
      voice: () => this.speak(false),
      talk: (on) => (on ? this.talk.press() : this.talk.release()),
      mic: () => this.mic(),
      ears: () => this.ears(),
      hush: (id) => this.talk.hush(id),
      text: () => {
        const [me, ...rivals] = this.room!.standings;
        return crownText(Math.floor(me.time), rivals.length, location.origin + location.pathname);
      },
      shared: () => p.shared(),
    });
    this.ui.voice(this.talk);
    this.ui.offer();
  }

  /** Datang dari tautan ajakan, atau halaman dimuat ulang di tengah permainan. */
  resume(code: string | null): boolean {
    const seat = savedSeat();
    if (seat && (!code || code.toUpperCase() === seat.code)) {
      this.open(seat.code);
      this.connect({ t: 'back', ...seat });
      return true;
    }
    if (!code) return false;
    this.open(code.toUpperCase());
    return true;
  }

  /** Ganti karakter di ruang tunggu. Pemain lain langsung melihatnya. */
  wear(food: Food): void {
    if (this.stage === 'lobby') this.link?.send({ t: 'wear', food });
  }

  /** Tuan rumah memilih tempat. Tulisannya berubah setelah server mengabari semua orang. */
  travel(place: PlaceChoice): void {
    if (this.stage === 'lobby' || this.stage === 'board') this.link?.send({ t: 'place', place });
  }

  /** Gambar karakter baru siap: isi daftar pemain yang sudah terlanjur tampil. */
  redraw(): void {
    if (this.room) this.ui.room(this.room, this.replica.you);
  }

  /** Suasana musik untuk layar yang sedang tampil. */
  get mood(): Mood {
    if (this.stage === 'form' || this.stage === 'lobby') return 'home';
    if (this.stage === 'loss') return this.since < LOST.dance ? 'grip' : 'dance';
    if (this.stage === 'play') return 'yard';
    if (this.stage === 'board') return this.p.view.champion ? 'merry' : 'rest';
    if (this.since < WON.party) return 'off';
    return this.stage === 'rest' && this.since > WON.end ? 'merry' : 'feast';
  }

  /** Menggambar satu frame permainan. False berarti pemanggil boleh menggambar menu. */
  frame(dt: number, clock: number): boolean {
    const { sim } = this.replica;
    if (!sim || !this.room || this.stage === 'form' || this.stage === 'lobby') return false;
    // Datang setelah perayaan: halaman menu lebih enak dilihat daripada halaman yang sudah bubar.
    if (this.stage === 'board' && !this.still && !this.p.view.champion) return false;
    const { view, ui, score, flock } = this.p;
    this.alpha = this.stepper.advance(dt, () => this.step());
    this.handle(sim);

    if (this.stage === 'play') {
      if (this.replica.settled && this.room.phase === 'rest') this.magrib(sim);
      else if (this.replica.settled && this.room.phase === 'over') this.finale(sim);
      else {
        ui.update(sim);
        flock.update(sim, view.yaw, dt);
      }
    }
    if (this.stage !== 'play') this.since += dt;
    if (this.stage === 'rest' && this.room.phase === 'over') this.finale(sim);
    if (this.stage === 'loss' || this.stage === 'rest' || this.stage === 'crown') score.update(this.since);
    if (this.stage === 'loss' && this.since > endOf(false)) this.skip();
    if (this.stage === 'crown' && this.since > CHAMPION.end) this.board();
    if (this.stage === 'rest') {
      ui.countdown(this.restLeft);
      if (this.since >= WON.party && !view.low) {
        view.low = true;
        ui.passed(sim.result!);
        ui.show('passed');
      }
    }

    if (this.posing && this.since >= POSE.won.at) this.pose(sim);
    if (this.stage === 'board' && this.ui.print.develop()) this.p.shutter();

    const scene = this.still ?? sim;
    view.draw(scene, scene.result ? 1 : this.alpha, dt, clock, this.since, false);
    this.ui.crew(sim, this.room, this.replica.you);
    this.ui.tags(this.stage === 'play' ? view.tags(sim).map((t) => ({ ...t, name: this.nameOf(t.id) })) : []);
    ui.overlay(dt, view.headOnScreen(), this.stage === 'play' ? view.threat(sim) : null);
    return true;
  }

  /** Lewati adegan ditelan atau perayaan. */
  skip(): void {
    if (this.stage === 'crown') this.board();
    if (this.stage !== 'loss') return;
    this.p.score.stop();
    const { sim } = this.replica;
    if (this.room?.phase === 'over' && sim) this.finale(sim);
    else {
      this.still = null;
      this.play();
    }
  }

  /** Ikon mic dan suara teman, juga tombol M dan N. Kalau suaranya belum menyala, ikut dinyalakan. */
  mic(): void {
    if (this.talk.state === 'off') this.speak(true);
    else if (this.talk.state === 'on') this.talk.toggle();
  }

  ears(): void {
    if (this.talk.state === 'off') this.speak(false);
    else if (this.talk.state === 'on') this.talk.deafen();
  }

  private speak(open: boolean): void {
    if (!this.ui.canTalk) return;
    this.talk.wait(open);
    this.link?.send({ t: 'voice' });
  }

  /** Tombol menu atau Escape. Permainannya tidak berhenti. */
  menu(): void {
    if (this.stage === 'loss' || this.stage === 'crown') this.skip();
    else if (this.stage === 'form') this.quit();
    else if (this.stage === 'play' && !this.ui.dialog.open) this.ui.dialog.showModal();
  }

  private open(code: string): void {
    this.p.enter();
    this.stage = 'form';
    this.ui.form(this.p.store.name, code);
    this.p.ui.show('form');
  }

  private connect(first: ClientMessage, name?: string): void {
    if (name !== undefined) this.p.store.call(name.trim());
    this.link?.close(false);
    this.ui.error('');
    this.ui.busy(true);
    this.link = new Link(this.p.url, first, {
      message: (m) => this.get(m),
      online: (on) => this.ui.online(on || this.stage === 'form'),
      lost: () => this.fail('Nggak bisa nyambung ke server. Coba lagi sebentar.'),
    });
  }

  private get(m: ServerMessage): void {
    const { replica } = this;
    if (m.t === 'hello') {
      replica.hello(m.you);
      this.ui.voiced(!!m.voice);
    } else if (m.t === 'voice') void this.talk.join(m.url, m.token);
    else if (m.t === 'room') this.update(m);
    else if (m.t === 'day') {
      const before = replica.sim?.day;
      replica.day(m);
      this.p.flock.reset();
      if (this.room?.phase === 'over') return;
      this.still = null;
      this.p.view.begin();
      this.play();
      this.p.ui.startRound();
      if (before !== undefined && m.day > before) this.p.ui.entering(m.day);
    } else if (m.t === 'snap') {
      const first = !replica.sim?.hens.list.length && !replica.settled;
      replica.snap(m, m.ack);
      // Baru tahu siapa yang masih hidup setelah kabar pertama.
      if (first && replica.sim && !replica.sim.me.alive) this.watch(1);
    } else if (m.t === 'ev') replica.events(m.e, m.eaten);
    else if (m.t === 'no') {
      if (this.room) return;
      this.link?.close(true);
      this.link = null;
      this.ui.refused(m.why);
    }
  }

  private update(r: RoomState): void {
    const fresh = !this.room;
    if (fresh || this.room!.place !== r.place) this.p.scene(r.place);
    this.room = r;
    this.p.view.invite(new Map<number, Cast>([...r.standings, ...r.members].map((m) => [m.id, m])));
    this.ui.room(r, this.replica.you);
    this.p.ui.crewSize = r.standings.length;
    if (r.phase === 'rest') this.restUntil = performance.now() + (r.rest / HZ) * 1000;
    if (fresh) {
      const url = new URL(location.href);
      url.searchParams.set('ruang', r.code);
      history.replaceState(null, '', url);
      this.ui.mode(true);
      this.ui.invited(false);
    }
    if (r.phase === 'lobby') {
      if (this.stage !== 'lobby') this.p.ui.show('lobby');
      this.stage = 'lobby';
    } else if (r.phase === 'over' && this.stage === 'form') this.board();
    else if (this.stage === 'play') this.look();
  }

  private step(): void {
    const { input, view } = this.p;
    // Dibaca walau sedang menonton, supaya tombol yang ditekan tidak tersimpan untuk hari berikutnya.
    const action = input.read(view.yaw);
    const mine = this.stage === 'play' && this.replica.me?.alive;
    this.replica.step(mine ? action : null);
    const out = this.replica.flush(3);
    if (out) this.link?.send({ t: 'input', ...out });
  }

  private handle(sim: Simulation): void {
    const { events } = sim;
    sim.events = [];
    for (const e of events) {
      if (e.type === 'eaten') this.eaten(e.who.id, sim, e.hen?.id);
      if (this.stage !== 'play') continue;
      this.p.ui.event(e, sim);
      this.p.view.event(e, sim);
      this.p.sound(e, sim);
    }
  }

  private eaten(id: number, sim: Simulation, hen?: number): void {
    const own = id === this.replica.you;
    const last = !sim.survivors.some((w) => w.alive);
    const watched = id === sim.me.id;
    if (this.stage === 'play' && watched && hen !== undefined && (own || last)) this.swallow(sim, hen);
    else if (!own) this.p.ui.say(hen === undefined ? `${this.nameOf(id)} keluar.` : this.p.ui.line('gone', { nama: this.nameOf(id) }), sim.time + 2.5);
    if (watched && !last) this.watch(1);
  }

  private swallow(sim: Simulation, hen: number): void {
    const still = openDay(dayOf(sim));
    putSnap(still, snapOf(sim));
    still.me = still.survivors.find((w) => w.id === sim.me.id)!;
    still.result = { won: false, day: sim.day, time: sim.time, friends: 0, spotted: still.me.spotted, hen: still.hens.list.find((h) => h.id === hen)!, trail: [] };
    this.still = still;
    this.film('loss');
    this.p.score.start(still.result, still);
  }

  private magrib(sim: Simulation): void {
    const others = sim.survivors.filter((w) => w.alive && w !== sim.me).length;
    sim.result = { won: true, day: sim.day, time: sim.round, friends: others, spotted: sim.me.spotted, hen: null, trail: [] };
    // Yang baru selesai menonton adegan ditelan langsung menyusul ke detik istirahat yang sama.
    const late = CREW.rest / HZ - this.restLeft;
    this.film('rest', late > 1 ? late : 0);
    this.ui.sign('', false);
    this.p.score.start(sim.result, sim);
    this.p.score.skip(this.since);
  }

  /** Sisa detik istirahat sebelum hari berikutnya. */
  private get restLeft(): number {
    return (this.restUntil - performance.now()) / 1000;
  }

  /** Semua orang menonton juaranya dirayakan. */
  private finale(sim: Simulation): void {
    const alive = this.room!.standings.filter((s) => s.alive);
    const winner = alive.length === 1 && sim.survivors.find((w) => w.id === alive[0].id);
    // Yang terakhir ditelan berbarengan: tidak ada yang bisa dirayakan sendirian.
    if (!winner) return this.board();
    for (const w of sim.survivors) if (w !== winner) w.lives = 0;
    sim.me = winner;
    sim.result = { won: true, day: sim.day, time: sim.time, friends: 0, spotted: winner.spotted, hen: null, trail: [] };
    this.still = null;
    this.p.view.champion = true;
    this.p.view.aside = false;
    const own = winner.id === this.replica.you;
    this.posing = own;
    if (own) this.ui.crown(this.room!.standings, sim);
    this.film('crown', CHAMPION.from);
    this.ui.sign(own ? 'Kamu yang terakhir bertahan!' : `Juaranya ${this.nameOf(winner.id)}!`, true);
    this.p.score.champion(own);
  }

  /** Foto juaranya dari tengah layar, walau papannya sudah keburu dibuka. */
  private pose(sim: Simulation): void {
    const { view } = this.p;
    const { aside } = view;
    this.posing = view.aside = false;
    this.ui.print.picture(view.photo(sim, POSE.won.pose, PHOTO.w, PHOTO.h));
    view.aside = aside;
  }

  private uncrown(): void {
    this.posing = false;
    this.ui.crown(null);
  }

  private film(stage: 'loss' | 'rest' | 'crown', since = 0): void {
    this.stage = stage;
    this.since = since;
    this.p.view.low = false;
    this.p.input.active = false;
    this.p.input.reset();
    this.ui.dialog.close();
    this.p.ui.show('ending');
  }

  private play(): void {
    this.stage = 'play';
    this.uncrown();
    this.p.view.champion = this.p.view.low = false;
    this.since = 0;
    this.p.score.stop();
    this.p.ui.caption('');
    this.p.input.active = true;
    this.p.input.reset();
    this.ui.sign('', true);
    this.p.ui.show('hud');
    this.look();
  }

  private board(): void {
    this.stage = 'board';
    this.p.view.aside = true;
    this.p.view.low = false;
    // Perayaan yang dilewati langsung ke bagian bermahkota.
    if (this.p.view.champion) this.since = Math.max(this.since, CHAMPION.crowned);
    this.p.input.active = false;
    this.p.input.reset();
    this.p.score.stop();
    this.ui.sign('', true);
    this.ui.dialog.close();
    this.p.ui.show('board');
  }

  /** Ganti pemain yang ditonton. */
  private watch(step: 1 | -1): void {
    const { sim, me } = this.replica;
    if (!sim || me?.alive) return;
    const n = sim.survivors.length;
    const from = sim.survivors.indexOf(sim.me);
    for (let i = 1; i <= n; i++) {
      const next = sim.survivors[(from + step * i + n * 2) % n];
      if (!next.alive) continue;
      sim.me = next;
      break;
    }
    this.look();
  }

  /** Samakan papan "Nonton" dengan siapa yang sedang diikuti kamera. */
  private look(): void {
    const { sim, me } = this.replica;
    if (!sim) return;
    this.ui.watching(me?.alive ? null : this.nameOf(sim.me.id), sim.survivors.filter((w) => w.alive).length);
  }

  private nameOf(id: number): string {
    return this.room?.members.find((m) => m.id === id)?.name ?? this.room?.standings.find((s) => s.id === id)?.name ?? 'Pemain';
  }

  private async invite(): Promise<void> {
    if (!this.room) return;
    const url = `${location.origin}${location.pathname}?ruang=${this.room.code}`;
    const outcome = await share(`Main bareng yuk, jadi makanan ayam. Masuk ruangan ${this.room.code}: ${url}`);
    if (outcome === 'failed') prompt('Salin tautan ini:', url);
    this.ui.invited(outcome === 'copied');
  }

  private fail(why: string): void {
    this.link = null;
    this.reset();
    this.open(this.room?.code ?? '');
    this.room = null;
    this.ui.error(why);
  }

  private quit(): void {
    this.link?.close(true);
    this.link = null;
    this.reset();
    this.room = null;
    this.p.exit();
  }

  private reset(): void {
    this.talk.leave();
    this.p.score.stop();
    this.p.input.active = false;
    this.p.input.reset();
    this.still = null;
    this.uncrown();
    this.p.view.champion = this.p.view.low = false;
    this.replica.sim = null;
    this.ui.dialog.close();
    this.ui.mode(false);
    this.ui.voiced(false);
    const url = new URL(location.href);
    url.searchParams.delete('ruang');
    history.replaceState(null, '', url);
  }
}
