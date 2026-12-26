import { HZ } from './config.ts';
import { openDay, putEaten, putEvents, putSnap, type DayState, type Snap, type WireEvent } from './mirror.ts';
import { createPlayer, stepPlayer, type Action, type Player } from './player.ts';
import { CALL_BIT, JUMP_BIT, SKILL_BIT, type Press } from './protocol.ts';
import type { Simulation } from './simulation.ts';
import type { Survivor } from './survivor.ts';

/** Jeda putar dalam tick. Kabar yang datang tidak rata membuatnya melebar. */
const DELAY = 6;
const DELAY_MAX = 18;
/** Tombol yang belum dijawab server sebanyak ini berarti sambungan macet: butir sendiri berhenti dulu. */
const STALLED = 50;
/** Geseran sejauh ini langsung dipindah, tidak dihaluskan. */
const LEAP = 1.6;

const round = (n: number) => Math.round(Math.min(1, Math.max(-1, n)) * 1000) / 1000;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/**
 * Halaman di HP selama main bareng. Ayam dan pemain lain diputar sedikit terlambat supaya mulus.
 * Butir sendiri dihitung langsung dari tombol, lalu dicocokkan dengan jawaban server.
 */
export class Replica {
  sim: Simulation | null = null;
  you = 0;
  private seq = 0;
  private pending: { seq: number; action: Action }[] = [];
  private outbox: Press[] = [];
  private own: Player = createPlayer();
  private shift = { x: 0, y: 0 };
  private snaps: Snap[] = [];
  private queue: { k: number; run: (sim: Simulation) => void }[] = [];
  private tick = 0;
  private age = 0;
  private lag = 0;
  private delay = DELAY;
  private placed: Snap | null = null;
  private last = { x: 0, y: 0 };
  private under: Survivor['cover'] = null;

  /** Sambungan baru: server menghitung tombol dari awal lagi. */
  hello(you: number): void {
    this.you = you;
    this.seq = 0;
    this.outbox = [];
    this.pending = [];
  }

  day(state: DayState): void {
    this.sim = openDay(state);
    this.snaps = [];
    this.queue = [];
    this.pending = [];
    this.outbox = [];
    this.placed = null;
    this.shift = { x: 0, y: 0 };
    this.lag = 0;
    const me = this.me;
    this.sim.me = me ?? this.sim.survivors[0];
    if (me) this.own = { ...me.body };
  }

  snap(s: Snap, ack: number): void {
    const { sim } = this;
    if (!sim) return;
    const newest = this.snaps.at(-1);
    if (newest && s.k < newest.k) return;
    if (newest?.k === s.k) this.snaps.pop();
    this.snaps.push(s);
    this.age = 0;
    if (!newest) {
      this.tick = s.k;
      this.place(s);
    }
    this.reconcile(s, ack);
  }

  events(e: readonly WireEvent[], eaten: readonly number[]): void {
    // Lompatan, skill, dan tempat ngumpet sendiri sudah terasa saat tombolnya ditekan.
    const news = e.filter((o) => !(o.who === this.you && (o.type === 'jump' || o.type === 'skill' || o.type === 'hide')));
    this.after((sim) => {
      putEaten(sim, eaten);
      putEvents(sim, news);
    });
  }

  /** Semua kabar yang sudah datang selesai diputar. */
  get settled(): boolean {
    return !!this.snaps.length && this.tick >= this.snaps.at(-1)!.k && !this.queue.length;
  }

  /** Jalankan setelah kabar yang sudah datang selesai diputar. */
  private after(run: (sim: Simulation) => void): void {
    const k = this.snaps.at(-1)?.k;
    if (k === undefined) {
      if (this.sim) run(this.sim);
    } else this.queue.push({ k, run });
  }

  /** Pemain milik HP ini, atau null kalau sedang menonton sejak awal hari. */
  get me(): Survivor | null {
    return this.sim?.survivors.find((w) => w.id === this.you) ?? null;
  }

  /** Maju satu tick. `action` null berarti tidak sedang mengendalikan apa-apa. */
  step(action: Action | null): void {
    const { sim } = this;
    if (!sim || !this.snaps.length) return;
    if (action) this.drive(action);
    this.play(sim);
    const now = this.queue.filter((o) => o.k <= this.tick);
    if (now.length) {
      this.queue = this.queue.filter((o) => o.k > this.tick);
      for (const o of now) o.run(sim);
    }
    this.show(sim);
  }

  /** Tombol yang belum dikirim, atau null kalau belum cukup banyak. */
  flush(min: number): { seq: number; a: Press[] } | null {
    if (this.outbox.length < min || !this.outbox.length) return null;
    const a = this.outbox;
    this.outbox = [];
    return { seq: this.seq - a.length + 1, a };
  }

  private drive(raw: Action): void {
    const { sim, me } = this;
    if (!sim || !me?.alive || sim.result || this.pending.length >= STALLED) return;
    const action: Action = { x: round(raw.x), y: round(raw.y), jump: raw.jump, call: raw.call, skill: raw.skill };
    this.seq++;
    this.pending.push({ seq: this.seq, action });
    this.outbox.push([action.x, action.y, (action.jump ? JUMP_BIT : 0) | (action.call ? CALL_BIT : 0) | (action.skill ? SKILL_BIT : 0)]);
    if (stepPlayer(sim.place.solids, this.own, action, this.seq)) sim.events.push({ type: 'jump', who: me });
    if (this.own.skillTick === this.seq) sim.events.push({ type: 'skill', who: me });
  }

  /** Mulai dari posisi menurut server, lalu ulangi tombol yang belum sampai di sana. */
  private reconcile(s: Snap, ack: number): void {
    const mine = s.p.find((p) => p[0] === this.you);
    if (!mine) return;
    const [, x, y, vx, vy, jumpTick, bufferUntil, flungUntil] = mine;
    const [skillTick, skillUntil, dir] = mine.slice(13) as [number, number, number];
    const before = { x: this.own.x + this.shift.x, y: this.own.y + this.shift.y };
    // Waktu butir sendiri dihitung dalam nomor tombol, bukan tick server.
    const d = ack - (s.k - 1);
    this.own = { ...this.own, x, y, prevX: x, prevY: y, vx, vy, dir, jumpTick: jumpTick + d, bufferUntil: bufferUntil + d, flungUntil: flungUntil + d, skillTick: skillTick + d, skillUntil: skillUntil + d };
    this.pending = this.pending.filter((p) => p.seq > ack);
    for (const p of this.pending) stepPlayer(this.sim!.place.solids, this.own, p.action, p.seq);
    this.shift = { x: before.x - this.own.x, y: before.y - this.own.y };
    if (Math.hypot(this.shift.x, this.shift.y) > LEAP) this.shift = { x: 0, y: 0 };
  }

  private play(sim: Simulation): void {
    const newest = this.snaps.at(-1)!.k;
    this.age++;
    const target = newest + this.age - this.delay;
    this.lag += (target - this.tick - this.lag) * 0.06;
    let go = 1;
    if (Math.abs(target - this.tick) > HZ / 2) {
      go = Math.max(0, target - this.tick);
      this.lag = 0;
    } else if (this.lag > 1.5) {
      go = 2;
      this.lag--;
    } else if (this.lag < -1.5) {
      go = 0;
      this.lag++;
    }
    // Kehabisan kabar saat masih main: beri jeda lebih supaya tidak tersendat lagi.
    if (this.tick + go > newest && !sim.result && this.age > this.delay) this.delay = Math.min(DELAY_MAX, this.delay + 0.25);
    this.tick = Math.min(newest, this.tick + go);
    while (this.snaps.length > 1 && this.snaps[1].k <= this.tick) this.snaps.shift();

    const [a, b] = this.snaps;
    const was = new Map(sim.hens.list.map((h) => [h.id, { x: h.x, y: h.y, dir: h.dir }]));
    const stood = new Map(sim.survivors.map((w) => [w.id, { x: w.body.x, y: w.body.y }]));
    if (this.placed !== a) this.place(a);
    sim.tick = this.tick;
    const k = b ? Math.max(0, (this.tick - a.k) / (b.k - a.k)) : 0;

    for (const h of sim.hens.list) {
      const from = a.h.find((o) => o[0] === h.id);
      const to = b?.h.find((o) => o[0] === h.id);
      if (from) {
        h.x = to ? mix(from[2], to[2], k) : from[2];
        h.y = to ? mix(from[3], to[3], k) : from[3];
        h.dir = to ? turn(from[4], to[4], k) : from[4];
        h.look = to ? mix(from[5], to[5], k) : from[5];
      }
      const old = was.get(h.id);
      const near = old && Math.hypot(old.x - h.x, old.y - h.y) < LEAP;
      h.prevX = near ? old.x : h.x;
      h.prevY = near ? old.y : h.y;
      h.prevDir = near ? old.dir : h.dir;
    }
    for (const w of sim.survivors) {
      const from = a.p.find((o) => o[0] === w.id);
      const to = b?.p.find((o) => o[0] === w.id);
      if (from) {
        w.body.x = to ? mix(from[1], to[1], k) : from[1];
        w.body.y = to ? mix(from[2], to[2], k) : from[2];
      }
      const old = stood.get(w.id)!;
      const near = Math.hypot(old.x - w.body.x, old.y - w.body.y) < LEAP;
      w.body.prevX = near ? old.x : w.body.x;
      w.body.prevY = near ? old.y : w.body.y;
    }
    // Butir sendiri memakai posisi terakhir yang digambar, bukan posisi server.
    const me = this.me;
    if (me) this.last = stood.get(me.id)!;
  }

  private show(sim: Simulation): void {
    const me = this.me;
    if (!me?.alive || sim.result) return;
    this.shift.x *= 0.86;
    this.shift.y *= 0.86;
    const { own, last } = this;
    const d = this.tick - 1 - this.seq;
    Object.assign(me.body, own, {
      x: own.x + this.shift.x,
      y: own.y + this.shift.y,
      prevX: last.x,
      prevY: last.y,
      jumpTick: own.jumpTick + d,
      flungUntil: own.flungUntil + d,
      bufferUntil: own.bufferUntil + d,
      skillTick: own.skillTick + d,
      skillUntil: own.skillUntil + d,
    });
    if (Math.hypot(last.x - me.body.x, last.y - me.body.y) > LEAP) Object.assign(me.body, { prevX: me.body.x, prevY: me.body.y });
    const cover = sim.covers.at(me.body.x, me.body.y, this.tick);
    if (cover && cover !== this.under) sim.events.push({ type: 'hide', who: me, cover });
    this.under = me.cover = cover;
  }

  private place(s: Snap): void {
    this.placed = s;
    putSnap(this.sim!, s);
  }
}
