import { COVER, DT, HEN, RELAXED, TEMPER, temper, ticks, YARD } from './config.ts';
import type { Place, Solid } from './places.ts';
import { confine, type Player } from './player.ts';
import type { Simulation } from './simulation.ts';
import type { Rng } from './rng.ts';
import { SKILL, type Decoy } from './skills.ts';
import type { Survivor } from './survivor.ts';
import type { Cover } from './yard.ts';

/**
 * walk: jalan ke suatu tempat. graze: mematuk remah, kepala di bawah. look: kepala tegak, mengamati.
 * scratch: mengais tempat ngumpet, tidak melihat apa-apa. chase: mengejar. seek: ke tempat terakhir terlihat.
 * aim: ancang-ancang. strike: mematuk. recover: paruh tertancap atau mengunyah. flee: kepedasan, lari menjauh.
 */
export type HenState = 'walk' | 'graze' | 'look' | 'scratch' | 'chase' | 'seek' | 'aim' | 'strike' | 'recover' | 'flee';

export interface Hen {
  id: number;
  rooster: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  dir: number;
  prevDir: number;
  /** Arah kepala relatif ke badan. */
  look: number;
  state: HenState;
  since: number;
  until: number;
  /** Tujuan jalan, tempat curiga, atau titik patukan. */
  tx: number;
  ty: number;
  alert: number;
  cover: Cover | null;
  curious: boolean;
  lost: number;
  speed: number;
  /** Pemain yang dicurigai atau dikejar. */
  prey: Survivor | null;
  /** Kulit kuaci yang dikira mangsanya. */
  bait: Decoy | null;
}

export type HenEvent =
  | { type: 'enter'; hen: Hen }
  | { type: 'suspect'; hen: Hen }
  | { type: 'spot'; hen: Hen }
  | { type: 'lose'; hen: Hen }
  | { type: 'rustle'; hen: Hen; cover: Cover }
  | { type: 'toss'; hen: Hen; cover: Cover }
  | { type: 'nibble'; hen: Hen }
  | { type: 'aim'; hen: Hen }
  | { type: 'peck'; hen: Hen };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Jarak titik ke ruas garis, untuk memeriksa pandangan yang terhalang. */
function clear(solids: readonly Solid[], ax: number, ay: number, bx: number, by: number): boolean {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  return solids.every((s) => {
    const t = Math.min(1, Math.max(0, ((s.x - ax) * dx + (s.y - ay) * dy) / len2));
    return Math.hypot(ax + dx * t - s.x, ay + dy * t - s.y) > s.r * 0.9;
  });
}

export class Hens {
  readonly list: Hen[] = [];

  private readonly rng: Rng;
  private readonly place: Place;
  private readonly emit: (e: HenEvent) => void;
  private readonly sight: number;
  private readonly drift: number;
  private readonly pry: number;
  private readonly calm: number;
  private readonly hunting: number;

  constructor(rng: Rng, place: Place, day: number, emit: (e: HenEvent) => void) {
    this.sight = temper(day, TEMPER.sight);
    this.drift = temper(day, TEMPER.drift);
    this.pry = temper(day, TEMPER.pry);
    this.calm = temper(day, TEMPER.calm);
    this.hunting = temper(day, TEMPER.hunt);
    this.rng = rng;
    this.place = place;
    this.emit = emit;
  }

  spawn(rooster: boolean, tick: number): void {
    const { x, y } = this.place.coop;
    const h: Hen = {
      id: this.list.length, rooster, x, y, prevX: x, prevY: y, dir: Math.PI / 2, prevDir: Math.PI / 2, look: 0,
      state: 'walk', since: tick, until: tick + ticks(9), tx: x - Math.sign(x) * (2 + this.rng() * 5), ty: y + 3.5 + this.rng() * 2.5, alert: 0, cover: null, curious: false, lost: 0, speed: 0, prey: null, bait: null,
    };
    this.list.push(h);
    this.emit({ type: 'enter', hen: h });
  }

  /** Pandangan sekarang: jangkauan 0 berarti kepala sedang di bawah. */
  view(h: Hen): { range: number; half: number } {
    if (h.state === 'chase' || h.state === 'aim') return { range: HEN.chaseView * this.sight, half: HEN.chaseAngle };
    if (h.state === 'walk' || h.state === 'look' || h.state === 'seek') return { range: HEN.view * this.sight, half: HEN.viewAngle };
    return { range: 0, half: 0 };
  }

  sees(h: Hen, who: Survivor, tick: number): boolean {
    const p = who.body;
    if (!who.alive || who.cover || who.mercy(tick) || who.vanished(tick)) return false;
    const { range, half } = this.view(h);
    const d = Math.hypot(p.x - h.x, p.y - h.y);
    if (d > range) return false;
    if (Math.abs(wrap(Math.atan2(p.y - h.y, p.x - h.x) - h.dir - h.look)) > half) return false;
    return clear(this.place.solids, h.x, h.y, p.x, p.y);
  }

  /** Suara menarik ayam yang belum mengejar. Remah roti (`tasty`) juga menarik yang sedang mengais atau mencari. */
  hear(x: number, y: number, tick: number, tasty = false): number {
    let n = 0;
    for (const h of this.list) {
      if (h.state !== 'walk' && h.state !== 'graze' && h.state !== 'look' && !(tasty && (h.state === 'scratch' || h.state === 'seek'))) continue;
      if (Math.hypot(h.x - x, h.y - y) > HEN.hear) continue;
      if (tasty) h.alert = 0;
      this.goSee(h, x, y, tick);
      n++;
    }
    return n;
  }

  /** Kelamaan di satu tempat: ayam terdekat yang santai datang memeriksa. */
  smell(at: { x: number; y: number }, c: Cover | null, tick: number): void {
    const free = this.list.filter((h) => h.state === 'walk' || h.state === 'graze' || h.state === 'look');
    free.sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
    if (!free[0]) return;
    if (c) this.goScratch(free[0], c, tick);
    else this.goSee(free[0], at.x, at.y, tick);
  }

  /** Satu ayam mengira kulit ini mangsanya: yang sedang mengejar dulu, kalau tidak ada yang terdekat datang melihat. */
  fool(who: Survivor, husk: Decoy, tick: number): void {
    const near = this.list.filter((h) => h.prey === who && h.alert >= 1 && h.state !== 'seek').sort((a, b) => Math.hypot(a.x - husk.x, a.y - husk.y) - Math.hypot(b.x - husk.x, b.y - husk.y));
    if (!near[0]) return this.smell(husk, null, tick);
    near[0].bait = husk;
    near[0].prey = null;
  }

  /** Ayam terdekat yang kena pedasnya lari menjauh. */
  burn(at: { x: number; y: number }, tick: number): Hen | null {
    let hot: Hen | null = null;
    let min = SKILL.heat;
    for (const h of this.list) {
      const d = Math.hypot(h.x - at.x, h.y - at.y);
      if (h.state === 'flee' || d > min) continue;
      hot = h;
      min = d;
    }
    if (!hot) return null;
    const a = Math.atan2(hot.y - at.y, hot.x - at.x);
    Object.assign(hot, { alert: 0, prey: null, bait: null, cover: null, curious: false });
    hot.tx = Math.min(YARD.w - 1, Math.max(1 - YARD.w, hot.x + Math.cos(a) * 9));
    hot.ty = Math.min(YARD.h - 1, Math.max(1 - YARD.h, hot.y + Math.sin(a) * 9));
    this.enter(hot, 'flee', tick, SKILL.flee);
    return hot;
  }

  step(sim: Simulation): void {
    const t = sim.tick;
    for (const h of this.list) {
      h.prevX = h.x;
      h.prevY = h.y;
      h.prevDir = h.dir;
      h.speed = 0;
      this.notice(h, sim);
      this.act(h, sim, t);
      confine(this.place.solids, h, HEN.body);
    }
    for (const a of this.list) {
      for (const b of this.list) {
        if (a.id >= b.id) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1e-3;
        const push = (HEN.apart - d) * 0.1;
        if (push <= 0) continue;
        a.x -= (dx / d) * push;
        a.y -= (dy / d) * push;
        b.x += (dx / d) * push;
        b.y += (dy / d) * push;
      }
    }
  }

  /** Pemain yang paling mencolok di mata ayam ini, dan seberapa cepat kecurigaannya naik. */
  private glimpse(h: Hen, sim: Simulation): { who: Survivor; gain: number } | null {
    let best: { who: Survivor; gain: number } | null = null;
    for (const who of sim.survivors) {
      if (!this.sees(h, who, sim.tick)) continue;
      const d = Math.hypot(who.body.x - h.x, who.body.y - h.y);
      const moving = who.moving(sim.tick);
      if (who.disguised && !moving && d > HEN.sniff) continue;
      const near = 1.5 - (0.9 * d) / (HEN.view * this.sight);
      const gain = (DT / (moving ? HEN.noticeMoving : HEN.noticeStill)) * near * (sim.relaxed ? RELAXED.notice : 1) * sim.fury;
      if (!best || gain > best.gain) best = { who, gain };
    }
    return best;
  }

  /** Sasaran kejaran. Pindah kalau yang lama hilang atau ada yang jauh lebih dekat. */
  private quarry(h: Hen, sim: Simulation): Survivor | null {
    const far = (who: Survivor) => Math.hypot(who.body.x - h.x, who.body.y - h.y);
    const seen = sim.survivors.filter((who) => this.sees(h, who, sim.tick));
    if (!seen.length) return null;
    const near = seen.reduce((a, b) => (far(b) < far(a) ? b : a));
    const old = h.prey;
    if (old && seen.includes(old) && far(near) > far(old) * HEN.tempted) return old;
    if (near !== old) {
      h.prey = near;
      if (old) this.emit({ type: 'spot', hen: h });
    }
    return near;
  }

  private notice(h: Hen, sim: Simulation): void {
    if (h.state === 'chase' || h.state === 'aim' || h.state === 'strike' || h.state === 'recover' || h.state === 'flee') return;
    const before = h.alert;
    const found = this.glimpse(h, sim);
    if (found) {
      h.prey = found.who;
      h.alert += found.gain;
      if (h.alert > 0.3 && h.state !== 'seek') {
        h.tx = found.who.body.x;
        h.ty = found.who.body.y;
      }
    } else h.alert = Math.max(0, h.alert - this.calm * DT);
    if (h.alert >= 1) {
      h.alert = 1;
      h.cover = null;
      this.enter(h, 'chase', sim.tick, 30);
      this.emit({ type: 'spot', hen: h });
    } else if (before <= 0.3 && h.alert > 0.3 && h.state === 'walk') {
      h.cover = null;
      h.curious = true;
      this.enter(h, 'look', sim.tick, 1.5);
      this.emit({ type: 'suspect', hen: h });
    }
  }

  private act(h: Hen, sim: Simulation, t: number): void {
    const done = t >= h.until;
    if (h.state === 'walk') {
      h.look = Math.sin((t - h.since) * 0.035) * 0.45;
      const stop = h.cover ? HEN.graze : h.curious ? 2 : 0.5;
      if (this.go(h, h.tx, h.ty, h.curious ? HEN.curious : HEN.walk, HEN.turn) < stop) this.arrive(h, sim);
      else if (done) this.wander(h, sim);
    } else if (h.state === 'graze') {
      h.look = 0;
      if ((t - h.since) % 34 === 17) {
        const x = h.x + Math.cos(h.dir) * HEN.graze;
        const y = h.y + Math.sin(h.dir) * HEN.graze;
        sim.crumbs.bite(x, y);
        this.emit({ type: 'nibble', hen: h });
      }
      if (done) this.enter(h, 'look', t, 1.1 + this.rng() * 1.2);
    } else if (h.state === 'look') {
      const e = t - h.since;
      if (h.curious) {
        const to = wrap(Math.atan2(h.ty - h.y, h.tx - h.x) - h.dir);
        this.turn(h, h.dir + to, HEN.turn);
        h.look = Math.sin(e * 0.05) * 0.25;
      } else h.look = Math.sin(e * 0.045) * 1.1;
      if (!done) return;
      const c = h.curious ? sim.covers.near(h.tx, h.ty, 1.6, t) : null;
      if (h.curious && Math.hypot(h.tx - h.x, h.ty - h.y) > 2.6 && h.alert > 0.15) this.goSee(h, h.tx, h.ty, t);
      else if (c && this.rng() < 0.65) this.goScratch(h, c, t);
      else this.wander(h, sim);
    } else if (h.state === 'scratch') {
      h.look = 0;
      const c = h.cover!;
      this.turn(h, Math.atan2(c.y - h.y, c.x - h.x), HEN.turn);
      if (t < c.landAt) this.enter(h, 'look', t, 1);
      else if (done) {
        sim.covers.toss(c, t);
        this.emit({ type: 'toss', hen: h, cover: c });
        h.cover = null;
        h.curious = false;
        this.enter(h, 'look', t, 1.3);
      }
    } else if (h.state === 'flee') {
      h.look = 0;
      if (this.go(h, h.tx, h.ty, HEN.rooster, HEN.turnChase * 1.5) < 1 || done) this.enter(h, 'look', t, 1);
    } else if (h.state === 'chase' && h.bait && sim.decoys.includes(h.bait)) {
      h.look = h.lost = 0;
      h.tx = h.bait.x;
      h.ty = h.bait.y;
      this.hunt(h, { x: h.tx, y: h.ty, vx: 0, vy: 0 }, sim);
    } else if (h.state === 'chase') {
      h.look = 0;
      h.bait = null;
      const prey = this.quarry(h, sim);
      if (prey) {
        h.lost = 0;
        h.tx = prey.body.x;
        h.ty = prey.body.y;
        this.hunt(h, prey.body, sim);
      } else if (++h.lost > 14) {
        this.enter(h, 'seek', t, this.hunting);
        this.emit({ type: 'lose', hen: h });
      } else this.go(h, h.tx, h.ty, HEN.chase * sim.fury, HEN.turnChase);
    } else if (h.state === 'seek') {
      h.look = 0;
      h.alert = Math.max(h.alert, 0.35);
      if (this.go(h, h.tx, h.ty, HEN.curious * 1.2, HEN.turnChase) < 1.8 || done) {
        const c = sim.covers.near(h.tx, h.ty, 1.5, t);
        if (c) this.goScratch(h, c, t);
        else {
          h.curious = false;
          this.enter(h, 'look', t, 1.8);
        }
      }
    } else if (h.state === 'aim') {
      this.turn(h, Math.atan2(h.ty - h.y, h.tx - h.x), HEN.turnChase);
      if (done) this.enter(h, 'strike', t, 0);
    } else if (h.state === 'strike') {
      const far = Math.hypot(h.tx - h.x, h.ty - h.y);
      const step = Math.max(0, far - HEN.reachMax - HEN.lunge) / Math.max(1, h.until + HEN.strike - t);
      h.x += ((h.tx - h.x) / (far || 1)) * step;
      h.y += ((h.ty - h.y) / (far || 1)) * step;
      if (t - h.since < HEN.strike) return;
      this.emit({ type: 'peck', hen: h });
      let hit = sim.peck(h);
      const { bait } = h;
      if (bait && Math.hypot(bait.x - h.tx, bait.y - h.ty) < HEN.hit) {
        // Kulitnya kosong, tapi terlanjur dikunyah.
        bait.until = t;
        h.bait = null;
        hit = true;
      }
      this.enter(h, 'recover', t, hit ? HEN.full : HEN.recover);
      if (hit) h.alert = 0;
    } else if (done) {
      if (h.alert >= 1) {
        h.lost = 0;
        this.enter(h, 'chase', t, 30);
      } else this.wander(h, sim);
    }
  }

  private hunt(h: Hen, p: Pick<Player, 'x' | 'y' | 'vx' | 'vy'>, sim: Simulation): void {
    const d = Math.hypot(p.x - h.x, p.y - h.y);
    const off = Math.abs(wrap(Math.atan2(p.y - h.y, p.x - h.x) - h.dir));
    if (d < HEN.reachMin) {
      // Kamu di kolongnya: dia mundur dulu.
      h.x -= Math.cos(h.dir) * 1.3 * DT;
      h.y -= Math.sin(h.dir) * 1.3 * DT;
      h.speed = 1.3;
      return;
    }
    if (d < HEN.reachMax && off < 0.6) {
      const tell = (HEN.tell * (sim.relaxed ? RELAXED.tell : 1)) / sim.fury;
      // Membidik ke depan arah lari, jadi lari lurus terus pasti kena.
      let x = p.x + p.vx * (tell + 0.12) * HEN.lead;
      let y = p.y + p.vy * (tell + 0.12) * HEN.lead;
      const k = Math.min(1, (HEN.reachMax + HEN.lunge + HEN.dash) / (Math.hypot(x - h.x, y - h.y) || 1));
      x = h.x + (x - h.x) * k;
      y = h.y + (y - h.y) * k;
      h.tx = x;
      h.ty = y;
      this.enter(h, 'aim', sim.tick, tell);
      this.emit({ type: 'aim', hen: h });
      return;
    }
    this.go(h, p.x, p.y, (h.rooster ? HEN.rooster : HEN.chase) * sim.fury, HEN.turnChase);
  }

  private arrive(h: Hen, sim: Simulation): void {
    const t = sim.tick;
    if (h.cover) {
      const c = h.cover;
      if (this.list.some((o) => o !== h && o.state === 'scratch' && o.cover === c) || t < c.landAt) {
        h.cover = null;
        this.enter(h, 'look', t, 1.2);
        return;
      }
      this.enter(h, 'scratch', t, (COVER[c.kind].windup * (sim.relaxed ? RELAXED.tell : 1)) / sim.fury);
      this.emit({ type: 'rustle', hen: h, cover: c });
    } else if (h.curious && sim.decoys.some((d) => d.kind === 'crumbs' && Math.hypot(d.x - h.tx, d.y - h.ty) < 0.6)) {
      h.curious = false;
      this.enter(h, 'graze', t, 3);
    } else if (h.curious) this.enter(h, 'look', t, 1.4);
    else this.enter(h, 'graze', t, 1.7 + this.rng() * 1.8);
  }

  private wander(h: Hen, sim: Simulation): void {
    h.curious = false;
    h.bait = null;
    const crumbs = sim.decoys.find((d) => d.kind === 'crumbs' && sim.tick >= d.landAt && Math.hypot(d.x - h.x, d.y - h.y) < HEN.hear);
    if (crumbs) return this.goSee(h, crumbs.x, crumbs.y, sim.tick);
    const near = sim.covers.list.filter((c) => sim.tick >= c.landAt && Math.hypot(c.x - h.x, c.y - h.y) < 7);
    if (near.length && this.rng() < this.pry) {
      this.goScratch(h, near[Math.floor(this.rng() * near.length)], sim.tick);
      return;
    }
    h.cover = null;
    const spots = sim.crumbs.clusters;
    const s = spots[Math.floor(this.rng() * spots.length)];
    const alive = sim.survivors.filter((who) => who.alive);
    const drawn = alive.length > 1 ? alive[Math.floor(this.rng() * alive.length)] : alive[0];
    const by = this.rng() < this.drift && drawn ? drawn.body : s;
    const wide = by === s ? 2 : 6;
    h.tx = Math.min(YARD.w - 1, Math.max(1 - YARD.w, by.x + (this.rng() - 0.5) * wide));
    h.ty = Math.min(YARD.h - 1, Math.max(1 - YARD.h, by.y + (this.rng() - 0.5) * wide));
    this.enter(h, 'walk', sim.tick, 9);
  }

  private goSee(h: Hen, x: number, y: number, tick: number): void {
    h.cover = null;
    h.curious = true;
    h.tx = x;
    h.ty = y;
    this.enter(h, 'walk', tick, 7);
  }

  private goScratch(h: Hen, c: Cover, tick: number): void {
    h.cover = c;
    h.tx = c.x;
    h.ty = c.y;
    this.enter(h, 'walk', tick, 9);
  }

  private enter(h: Hen, state: HenState, tick: number, seconds: number): void {
    h.state = state;
    h.since = tick;
    h.until = tick + ticks(seconds);
  }

  private turn(h: Hen, to: number, rate: number): number {
    const off = wrap(to - h.dir);
    h.dir = wrap(h.dir + Math.sign(off) * Math.min(Math.abs(off), rate * DT));
    return off;
  }

  /** Jalan ke tujuan sambil memutari benda keras. Mengembalikan sisa jarak. */
  private go(h: Hen, x: number, y: number, speed: number, rate: number): number {
    const d = Math.hypot(x - h.x, y - h.y);
    let to = Math.atan2(y - h.y, x - h.x);
    for (const s of this.place.solids) {
      const sx = s.x - h.x;
      const sy = s.y - h.y;
      const sd = Math.hypot(sx, sy);
      if (sd > s.r + 2 || sd > d + s.r) continue;
      const off = wrap(Math.atan2(sy, sx) - to);
      const block = Math.asin(Math.min(1, (s.r + HEN.body + 0.1) / Math.max(sd, s.r + HEN.body + 0.1)));
      if (Math.abs(off) < block) to += off > 0 ? off - block : off + block;
    }
    const off = this.turn(h, to, rate);
    h.speed = speed * Math.max(0.1, Math.cos(off));
    h.x += Math.cos(h.dir) * h.speed * DT;
    h.y += Math.sin(h.dir) * h.speed * DT;
    h.x = Math.min(YARD.w, Math.max(-YARD.w, h.x));
    return d;
  }
}
