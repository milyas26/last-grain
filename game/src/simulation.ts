import { CALL_COOLDOWN, COVER, CRUMBS, DAYS, DUSK, HEN, HZ, JUMP, PLAYER, PREP, ROUND, ticks } from './config.ts';
import { Friends, type Friend } from './friends.ts';
import { Hens, type Hen, type HenEvent } from './hens.ts';
import { createPlayer, jumpAge, stepPlayer, type Action, type Player } from './player.ts';
import { createRng } from './rng.ts';
import { Trail, type Mark } from './trail.ts';
import { Covers, Crumbs, type Cover } from './yard.ts';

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
  | { type: 'jump' }
  | { type: 'call'; heard: number }
  | { type: 'hide'; cover: Cover }
  | { type: 'stale' }
  | { type: 'hurt'; hen: Hen }
  | { type: 'join'; friend: Friend }
  | { type: 'lost'; friend: Friend }
  | { type: 'dusk' }
  | { type: 'result'; result: Result };

/** Keadaan pemain untuk HUD: aman tersembunyi, terbuka, dicurigai atau tempatnya dikais, dikejar, atau ronde selesai. */
export type Danger = 'hidden' | 'open' | 'suspect' | 'chase' | 'over';

export interface SimOptions {
  seed: number;
  day?: number;
  relaxed?: boolean;
  /** Hanya untuk pengujian. */
  invincible?: boolean;
}

export class Simulation {
  readonly day: number;
  readonly relaxed: boolean;
  readonly player: Player = createPlayer();
  readonly covers: Covers;
  readonly crumbs: Crumbs;
  readonly friends: Friends;
  readonly hens: Hens;
  /** Negatif selama persiapan. */
  tick = -PREP;
  lives = PLAYER.lives;
  /** Tempat ngumpet yang sedang menaungi pemain. */
  cover: Cover | null = null;
  /** Dikelilingi remah lain, jadi tidak dikenali selama diam. */
  disguised = false;
  spotted = 0;
  result: Result | null = null;
  events: SimEvent[] = [];
  private readonly trail = new Trail();
  private readonly invincible: boolean;
  private hurtUntil = -9999;
  private callAt = -9999;
  private stay = 0;
  private readonly anchor = { x: 0, y: 0 };

  constructor(o: SimOptions) {
    this.day = o.day ?? 1;
    this.relaxed = o.relaxed ?? false;
    this.invincible = o.invincible ?? false;
    // RNG terpisah supaya gerak pemain tidak mengubah susunan halaman.
    this.covers = new Covers(createRng(o.seed));
    this.crumbs = new Crumbs(createRng(o.seed ^ 0xbea4));
    this.friends = new Friends(createRng(o.seed ^ 0x5eed), this.covers.list);
    this.hens = new Hens(createRng(o.seed ^ 0x1539), (e) => {
      if (e.type === 'spot') this.spotted++;
      this.events.push(e);
    });
  }

  get time(): number {
    return Math.max(0, this.tick) / HZ;
  }

  get left(): number {
    return Math.max(0, ROUND - this.time);
  }

  get moving(): boolean {
    return Math.hypot(this.player.vx, this.player.vy) > PLAYER.moving || jumpAge(this.player, this.tick) < JUMP.duration;
  }

  get mercy(): boolean {
    return this.tick < this.hurtUntil;
  }

  /** Kecurigaan tertinggi di antara semua ayam. */
  get alert(): number {
    return this.hens.list.reduce((m, h) => Math.max(m, h.alert), 0);
  }

  get danger(): Danger {
    if (this.result) return 'over';
    const hunted = this.hens.list.some((h) => h.alert >= 1 && h.state !== 'seek');
    if (hunted) return 'chase';
    if (this.cover) return this.hens.list.some((h) => h.state === 'scratch' && h.cover === this.cover) ? 'suspect' : 'hidden';
    if (this.alert > 0.3) return 'suspect';
    return this.disguised && !this.moving ? 'hidden' : 'open';
  }

  step(action: Action): void {
    if (this.result) return;
    const t = this.tick;
    const p = this.player;
    if (stepPlayer(p, action, t)) this.events.push({ type: 'jump' });

    const cover = this.covers.at(p.x, p.y, t);
    if (cover !== this.cover) {
      this.cover = cover;
      if (cover) this.events.push({ type: 'hide', cover });
    }
    if (t % 6 === 0) this.disguised = this.crumbs.near(p.x, p.y, CRUMBS.hideRadius) >= CRUMBS.hideCount;

    const call = !!action.call && t - this.callAt >= CALL_COOLDOWN;
    for (const friend of this.friends.step(p, t, call)) this.events.push({ type: 'join', friend });
    if (call) {
      this.callAt = t;
      this.events.push({ type: 'call', heard: this.hens.hear(p.x, p.y, t) });
    }

    if (t >= 0) {
      const plan = DAYS[Math.min(this.day, DAYS.length) - 1];
      // Setelah hari terakhir di daftar, ayam datang makin cepat.
      const rush = 1 + Math.max(0, this.day - DAYS.length) * 0.25;
      for (const h of plan) if (t === ticks(h.at / rush)) this.hens.spawn(!!h.rooster, t);
      if (Math.hypot(p.x - this.anchor.x, p.y - this.anchor.y) > COVER.stayR) {
        this.anchor.x = p.x;
        this.anchor.y = p.y;
        this.stay = 0;
      } else if (++this.stay === COVER.stale) this.events.push({ type: 'stale' });
      if (this.stay >= COVER.smelled) {
        this.hens.smell(p, cover, t);
        this.stay = COVER.stale + 1;
      }
      this.hens.step(this);
      if (!this.result && t % 6 === 0 && t < ticks(ROUND)) this.trail.sample(t / ticks(ROUND), this.danger);
      if (t === ticks(ROUND - DUSK)) this.events.push({ type: 'dusk' });
      if (!this.result && t >= ticks(ROUND)) this.finish(true, null);
    }
    if (!this.result) this.tick++;
  }

  /** Dipanggil saat paruh menyentuh tanah. Mengembalikan true kalau ada yang kena. */
  peck(h: Hen): boolean {
    this.crumbs.bite(h.tx, h.ty);
    const lost = this.friends.peck(h.tx, h.ty, HEN.hit);
    for (const friend of lost) this.events.push({ type: 'lost', friend });
    const p = this.player;
    if (this.mercy || this.invincible || Math.hypot(p.x - h.tx, p.y - h.ty) > HEN.hit) return lost.length > 0;
    this.lives--;
    this.trail.hit(this.tick / ticks(ROUND), this.lives > 0 ? 'hurt' : 'eaten');
    if (this.lives <= 0) {
      this.finish(false, h);
      return true;
    }
    // Tersangkut di paruh, lalu terlempar menjauh dari ayam.
    const a = Math.atan2(p.y - h.y, p.x - h.x);
    p.vx = Math.cos(a) * PLAYER.fling;
    p.vy = Math.sin(a) * PLAYER.fling;
    p.jumpTick = this.tick;
    p.flungUntil = this.tick + ticks(0.45);
    this.hurtUntil = this.tick + PLAYER.mercy;
    this.events.push({ type: 'hurt', hen: h });
    return true;
  }

  private finish(won: boolean, hen: Hen | null): void {
    this.result = { won, day: this.day, time: Math.min(ROUND, this.time), friends: this.friends.following, spotted: this.spotted, hen, trail: this.trail.marks };
    this.events.push({ type: 'result', result: this.result });
  }
}
