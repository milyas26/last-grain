import { CALL_COOLDOWN, COVER, CRUMBS, DUSK, flock, fury, HEN, HZ, PLAYER, PREP, roundOf, ticks } from './config.ts';
import { Friends, type Friend } from './friends.ts';
import { Hens, type Hen, type HenEvent } from './hens.ts';
import { confine, skillOn, stepPlayer, type Action, type Player } from './player.ts';
import { PLACES, type Place, type PlaceName, type Solid } from './places.ts';
import type { FoodName } from './protocol.ts';
import { createRng } from './rng.ts';
import { SKILL, type Decoy } from './skills.ts';
import { Survivor } from './survivor.ts';
import type { Mark } from './trail.ts';
import { Covers, Crumbs, type Cover } from './yard.ts';

/** Hasil ronde dari sudut pandang `me`. `won` di ronde bersama berarti masih ada yang bertahan. */
export interface Result {
  won: boolean;
  day: number;
  time: number;
  friends: number;
  spotted: number;
  /** Ayam yang menelan pemain. */
  hen: Hen | null;
  trail: Mark[];
}

export type SimEvent =
  | HenEvent
  | { type: 'jump'; who: Survivor }
  | { type: 'call'; who: Survivor; heard: number }
  | { type: 'skill'; who: Survivor }
  /** Kulit kacang menahan patukan. */
  | { type: 'block'; who: Survivor; hen: Hen }
  /** Ayamnya kepedasan. */
  | { type: 'spicy'; who: Survivor; hen: Hen }
  /** Popcorn mendarat. */
  | { type: 'land'; who: Survivor; heard: number }
  | { type: 'hide'; who: Survivor; cover: Cover }
  | { type: 'stale'; who: Survivor }
  | { type: 'hurt'; who: Survivor; hen: Hen }
  /** Hanya di ronde bersama. Di ronde sendirian, ditelan langsung menjadi `result`. */
  | { type: 'eaten'; who: Survivor; hen: Hen | null }
  | { type: 'join'; friend: Friend }
  | { type: 'lost'; friend: Friend }
  | { type: 'dusk' }
  | { type: 'result'; result: Result };

/** Keadaan pemain untuk HUD: aman tersembunyi, terbuka, dicurigai atau tempatnya dikais, dikejar, atau ronde selesai. */
export type Danger = 'hidden' | 'open' | 'suspect' | 'chase' | 'over';

export interface SimOptions {
  seed: number;
  day?: number;
  place?: PlaceName;
  relaxed?: boolean;
  /** ID pemain untuk ronde bersama. Tanpa ini, satu pemain ditemani makanan lain. */
  crew?: readonly number[];
  /** Karakter tiap pemain, urutannya sama dengan `crew`. */
  foods?: readonly FoodName[];
  /** Hanya untuk pengujian. */
  invincible?: boolean;
}

/** Satu hari di satu tempat, dari pagi sampai magrib atau sampai tidak ada yang tersisa. */
export class Simulation {
  readonly seed: number;
  readonly day: number;
  readonly place: Place;
  /** Lama hari ini dalam detik. */
  readonly round: number;
  readonly relaxed: boolean;
  readonly shared: boolean;
  readonly survivors: readonly Survivor[];
  /** Pemain yang dilihat lewat `player`, `lives`, `danger`, dan lainnya. Penonton boleh menggantinya. */
  me: Survivor;
  readonly covers: Covers;
  readonly crumbs: Crumbs;
  readonly friends: Friends;
  readonly hens: Hens;
  /** Umpan dari skill roti dan kuaci. */
  decoys: Decoy[] = [];
  private lastDecoy = 0;
  /** Pengali kecepatan ayam, kewaspadaannya, dan singkatnya ancang-ancang. Naik tiap hari. */
  readonly fury: number;
  /** Negatif selama persiapan. */
  tick = -PREP;
  result: Result | null = null;
  events: SimEvent[] = [];
  private readonly invincible: boolean;
  private readonly arrivals: { at: number; rooster?: boolean }[];

  constructor(o: SimOptions) {
    this.seed = o.seed;
    this.day = o.day ?? 1;
    this.place = PLACES[o.place ?? 'halaman'];
    this.round = roundOf(this.day);
    this.relaxed = o.relaxed ?? false;
    this.invincible = o.invincible ?? false;
    this.shared = !!o.crew;
    const crew = o.crew ?? [0];
    if (!crew.length) throw new Error('Ronde butuh paling sedikit satu pemain.');
    this.survivors = crew.map((id, i) => new Survivor(id, o.foods?.[i]));
    this.me = this.survivors[0];
    this.fury = fury(this.day, this.shared);
    this.arrivals = flock(this.day, this.shared ? crew.length : 0);
    if (this.shared) this.survivors.forEach((who, i) => gather(this.place.solids, who.body, i, crew.length));
    // RNG terpisah supaya gerak pemain tidak mengubah susunan halaman.
    this.covers = new Covers(createRng(o.seed), this.place);
    this.crumbs = new Crumbs(createRng(o.seed ^ 0xbea4), this.place.solids);
    this.friends = new Friends(createRng(o.seed ^ 0x5eed), this.shared ? [] : this.covers.list, this.place.solids);
    this.hens = new Hens(createRng(o.seed ^ 0x1539), this.place, this.day, (e) => {
      if (e.type === 'spot' && e.hen.prey) e.hen.prey.spotted++;
      this.events.push(e);
    });
  }

  get time(): number {
    return Math.max(0, this.tick) / HZ;
  }

  get left(): number {
    return Math.max(0, this.round - this.time);
  }

  get player(): Player {
    return this.me.body;
  }

  get lives(): number {
    return this.me.lives;
  }

  get cover(): Cover | null {
    return this.me.cover;
  }

  get moving(): boolean {
    return this.me.moving(this.tick);
  }

  get mercy(): boolean {
    return this.me.mercy(this.tick);
  }

  /** Kecurigaan tertinggi terhadap `me`. */
  get alert(): number {
    return this.alertTo(this.me);
  }

  get danger(): Danger {
    return this.dangerOf(this.me);
  }

  alertTo(who: Survivor): number {
    return this.hens.list.reduce((m, h) => (h.prey === who ? Math.max(m, h.alert) : m), 0);
  }

  dangerOf(who: Survivor): Danger {
    if (this.result || !who.alive) return 'over';
    if (this.hens.list.some((h) => h.prey === who && h.alert >= 1 && h.state !== 'seek')) return 'chase';
    if (who.vanished(this.tick)) return 'hidden';
    if (who.cover) return this.hens.list.some((h) => h.state === 'scratch' && h.cover === who.cover) ? 'suspect' : 'hidden';
    if (this.alertTo(who) > 0.3) return 'suspect';
    return who.disguised && !who.moving(this.tick) ? 'hidden' : 'open';
  }

  /** Maju satu tick untuk ronde sendirian. */
  step(action: Action): void {
    this.advance(() => action);
  }

  /** Maju satu tick. `actionOf` ditanya sekali untuk tiap pemain yang masih bertahan. */
  advance(actionOf: (id: number) => Action): void {
    if (this.result) return;
    const t = this.tick;
    if (this.decoys.length) this.decoys = this.decoys.filter((d) => t < d.until);
    for (const who of this.survivors) if (who.alive) this.act(who, actionOf(who.id), t);

    if (t >= 0) {
      for (const h of this.arrivals) if (t === ticks(h.at)) this.hens.spawn(!!h.rooster, t);
      for (const who of this.survivors) if (who.alive) this.linger(who, t);
      this.hens.step(this);
      if (t % 6 === 0 && t < ticks(this.round)) {
        for (const who of this.survivors) if (who.alive) who.trail.sample(t / ticks(this.round), this.dangerOf(who));
      }
      if (t === ticks(this.round - DUSK)) this.events.push({ type: 'dusk' });
      if (!this.result && t >= ticks(this.round)) this.finish(true);
    }
    if (!this.result) this.tick++;
  }

  /** Pemain keluar di tengah ronde bersama. */
  leave(id: number): void {
    const who = this.survivors.find((s) => s.id === id);
    if (who?.alive && !this.result) this.lose(who, null);
  }

  /** Dipanggil saat paruh menyentuh tanah. Mengembalikan true kalau ada yang kena. */
  peck(h: Hen): boolean {
    this.crumbs.bite(h.tx, h.ty);
    const lost = this.friends.peck(h.tx, h.ty, HEN.hit);
    for (const friend of lost) this.events.push({ type: 'lost', friend });
    // Satu paruh hanya muat satu butir: yang paling dekat dengan titik patukan.
    let who: Survivor | null = null;
    let min: number = HEN.hit;
    for (const s of this.survivors) {
      const d = Math.hypot(s.body.x - h.tx, s.body.y - h.ty);
      if (!s.alive || s.mercy(this.tick) || s.beyond(this.tick) || this.invincible || d > min) continue;
      who = s;
      min = d;
    }
    if (!who) return lost.length > 0;
    if (skillOn(who.body, this.tick) === 'peanut') {
      who.body.skillUntil = this.tick;
      who.hurtUntil = this.tick + SKILL.blocked;
      this.events.push({ type: 'block', who, hen: h });
      return true;
    }
    // Dua ayam bisa mematuk di detik yang sama. Yang terakhir tidak ikut ditelan, supaya juaranya selalu ada dan cuma satu.
    if (who.lives === 1 && this.shared && this.survivors.length > 1 && !this.survivors.some((s) => s !== who && s.alive)) return false;
    who.lives--;
    who.trail.hit(this.tick / ticks(this.round), who.lives > 0 ? 'hurt' : 'eaten');
    if (who.lives <= 0) {
      this.lose(who, h);
      return true;
    }
    // Tersangkut di paruh, lalu terlempar menjauh dari ayam.
    const p = who.body;
    const a = Math.atan2(p.y - h.y, p.x - h.x);
    p.vx = Math.cos(a) * PLAYER.fling;
    p.vy = Math.sin(a) * PLAYER.fling;
    p.jumpTick = this.tick;
    p.flungUntil = this.tick + ticks(0.45);
    who.hurtUntil = this.tick + PLAYER.mercy;
    this.events.push({ type: 'hurt', who, hen: h });
    return true;
  }

  private act(who: Survivor, action: Action, t: number): void {
    const p = who.body;
    if (stepPlayer(this.place.solids, p, action, t)) this.events.push({ type: 'jump', who });
    this.perform(who, t);

    const cover = this.covers.at(p.x, p.y, t);
    if (cover !== who.cover) {
      who.cover = cover;
      if (cover) this.events.push({ type: 'hide', who, cover });
    }
    if (t % 6 === 0) who.disguised = this.crumbs.near(p.x, p.y, CRUMBS.hideRadius) >= CRUMBS.hideCount;

    const call = !!action.call && t - who.callAt >= CALL_COOLDOWN;
    if (!this.shared) for (const friend of this.friends.step(p, t, call)) this.events.push({ type: 'join', friend });
    if (call) {
      who.callAt = t;
      this.events.push({ type: 'call', who, heard: this.hens.hear(p.x, p.y, t) });
    }
  }

  /** Akibat skill terhadap halaman dan ayam. Gerakannya sendiri ada di `stepPlayer`. */
  private perform(who: Survivor, t: number): void {
    const p = who.body;
    if (p.skillTick === t) {
      this.events.push({ type: 'skill', who });
      if (p.food === 'bread') {
        const to = { x: p.x + Math.cos(p.dir) * SKILL.toss, y: p.y + Math.sin(p.dir) * SKILL.toss };
        confine(this.place.solids, to, PLAYER.r);
        this.drop('crumbs', p, to, t + SKILL.tossTime, SKILL.crumbs);
      } else if (p.food === 'seed') this.hens.fool(who, this.drop('husk', p, p, t, SKILL.husk), t);
    }
    if (skillOn(p, t) === 'chili') {
      const hen = this.hens.burn(p, t);
      if (hen) {
        p.skillUntil = t;
        this.events.push({ type: 'spicy', who, hen });
      }
    }
    if (p.food === 'popcorn' && t === p.skillUntil) this.events.push({ type: 'land', who, heard: this.hens.hear(p.x, p.y, t) });
    if (p.food === 'bread') for (const d of this.decoys) if (d.kind === 'crumbs' && d.landAt === t) this.hens.hear(d.x, d.y, t, true);
  }

  private drop(kind: Decoy['kind'], from: { x: number; y: number }, to: { x: number; y: number }, landAt: number, lasts: number): Decoy {
    const d: Decoy = { id: ++this.lastDecoy, kind, x: to.x, y: to.y, fromX: from.x, fromY: from.y, landAt, until: landAt + lasts };
    this.decoys.push(d);
    return d;
  }

  /** Kelamaan di sekitar satu titik mengundang ayam. */
  private linger(who: Survivor, t: number): void {
    const p = who.body;
    if (Math.hypot(p.x - who.anchor.x, p.y - who.anchor.y) > COVER.stayR) {
      who.anchor.x = p.x;
      who.anchor.y = p.y;
      who.stay = 0;
    } else if (++who.stay === COVER.stale) this.events.push({ type: 'stale', who });
    if (who.stay >= COVER.smelled) {
      this.hens.smell(p, who.cover, t);
      who.stay = COVER.stale + 1;
    }
  }

  private lose(who: Survivor, hen: Hen | null): void {
    who.goneAt = this.tick;
    who.hen = hen;
    if (this.shared) this.events.push({ type: 'eaten', who, hen });
    if (!this.survivors.some((s) => s.alive)) this.finish(false);
  }

  private finish(won: boolean): void {
    const { me } = this;
    this.result = { won, day: this.day, time: Math.min(this.round, this.time), friends: this.friends.following, spotted: me.spotted, hen: me.hen, trail: me.trail.marks };
    this.events.push({ type: 'result', result: this.result });
  }
}

/** Titik mulai ronde bersama: melingkar supaya butirnya tidak bertumpuk. */
function gather(solids: readonly Solid[], p: Player, i: number, n: number): void {
  if (n < 2) return;
  const a = (i / n) * Math.PI * 2;
  const r = 0.25 + n * 0.06;
  p.x = PLAYER.startX + Math.cos(a) * r;
  p.y = PLAYER.startY + Math.sin(a) * r;
  confine(solids, p, PLAYER.r);
  p.prevX = p.x;
  p.prevY = p.y;
}
