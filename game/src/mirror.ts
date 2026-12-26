import type { Hen, HenState } from './hens.ts';
import type { PlaceName } from './places.ts';
import type { FoodName } from './protocol.ts';
import type { Decoy } from './skills.ts';
import { Simulation, type SimEvent } from './simulation.ts';
import type { Cover } from './yard.ts';

/** Isi halaman untuk yang baru masuk. Susunan awal dibangun ulang dari seed, sisanya menimpa. */
export interface DayState {
  seed: number;
  day: number;
  place: PlaceName;
  crew: number[];
  foods: FoodName[];
  covers: WireCover[];
  eaten: number[];
}

type WireCover = [id: number, x: number, y: number, angle: number, fromX: number, fromY: number, landAt: number];
type WirePlayer = [id: number, x: number, y: number, vx: number, vy: number, jumpTick: number, bufferUntil: number, flungUntil: number, lives: number, hurtUntil: number, cover: number, disguised: number, goneAt: number | null, skillTick: number, skillUntil: number, dir: number];
type WireDecoy = [id: number, husk: number, x: number, y: number, fromX: number, fromY: number, landAt: number, until: number];
type WireHen = [id: number, rooster: number, x: number, y: number, dir: number, look: number, state: number, since: number, until: number, tx: number, ty: number, alert: number, speed: number, cover: number, prey: number, curious: number];

export interface Snap {
  k: number;
  p: WirePlayer[];
  h: WireHen[];
  /** Umpan, hanya kalau ada. */
  d?: WireDecoy[];
}

type EventType = Exclude<SimEvent['type'], 'join' | 'lost' | 'result'>;
export interface WireEvent {
  type: EventType;
  hen?: number;
  who?: number;
  cover?: number;
  heard?: number;
  /** Letak baru tempat ngumpet yang dikais. */
  to?: WireCover;
}

const STATES: readonly HenState[] = ['walk', 'graze', 'look', 'scratch', 'chase', 'seek', 'aim', 'strike', 'recover', 'flee'];
const r = (n: number) => Math.round(n * 1000) / 1000;
const coverOf = (c: Cover): WireCover => [c.id, r(c.x), r(c.y), r(c.angle), r(c.fromX), r(c.fromY), c.landAt];

/** Nomor remah yang sudah dimakan. `known` diisi supaya panggilan berikutnya hanya memberi yang baru. */
export function eatenSince(sim: Simulation, known: Uint8Array): number[] {
  const list: number[] = [];
  sim.crumbs.eaten.forEach((v, i) => {
    if (!v || known[i]) return;
    known[i] = 1;
    list.push(i);
  });
  return list;
}

export const dayOf = (sim: Simulation): DayState => ({
  seed: sim.seed,
  day: sim.day,
  place: sim.place.name,
  crew: sim.survivors.map((w) => w.id),
  foods: sim.survivors.map((w) => w.body.food),
  covers: sim.covers.list.map(coverOf),
  eaten: eatenSince(sim, new Uint8Array(sim.crumbs.eaten.length)),
});

export const snapOf = (sim: Simulation): Snap => ({
  k: sim.tick,
  p: sim.survivors.map((w) => {
    const b = w.body;
    return [w.id, r(b.x), r(b.y), r(b.vx), r(b.vy), b.jumpTick, b.bufferUntil, b.flungUntil, w.lives, w.hurtUntil, w.cover?.id ?? -1, Number(w.disguised), w.goneAt, b.skillTick, b.skillUntil, r(b.dir)];
  }),
  h: sim.hens.list.map((h) => [h.id, Number(h.rooster), r(h.x), r(h.y), r(h.dir), r(h.look), STATES.indexOf(h.state), h.since, h.until, r(h.tx), r(h.ty), r(h.alert), r(h.speed), h.cover?.id ?? -1, h.prey?.id ?? -1, Number(h.curious)]),
  ...(sim.decoys.length && { d: sim.decoys.map((d): WireDecoy => [d.id, Number(d.kind === 'husk'), r(d.x), r(d.y), r(d.fromX), r(d.fromY), d.landAt, d.until]) }),
});

export function eventsOf(events: readonly SimEvent[]): WireEvent[] {
  const list: WireEvent[] = [];
  for (const e of events) {
    // Teman tidak ada di ronde bersama, dan hasilnya dikabarkan lewat pesan ruangan.
    if (e.type === 'join' || e.type === 'lost' || e.type === 'result') continue;
    const w: WireEvent = { type: e.type };
    if ('hen' in e && e.hen) w.hen = e.hen.id;
    if ('who' in e) w.who = e.who.id;
    if ('cover' in e) w.cover = e.cover.id;
    if ('heard' in e) w.heard = e.heard;
    if (e.type === 'toss') w.to = coverOf(e.cover);
    list.push(w);
  }
  return list;
}

function putCover(sim: Simulation, [id, x, y, angle, fromX, fromY, landAt]: WireCover): void {
  Object.assign(sim.covers.list[id], { x, y, angle, fromX, fromY, landAt });
}

/** Halaman tiruan di HP. Tidak pernah dilangkahkan, hanya diisi dari kabar server. */
export function openDay(s: DayState): Simulation {
  const sim = new Simulation({ seed: s.seed, day: s.day, place: s.place, crew: s.crew, foods: s.foods });
  s.covers.forEach((c) => putCover(sim, c));
  putEaten(sim, s.eaten);
  return sim;
}

export function putEaten(sim: Simulation, eaten: readonly number[]): void {
  for (const i of eaten) sim.crumbs.eaten[i] = 1;
  if (eaten.length) sim.crumbs.version++;
}

export function putSnap(sim: Simulation, s: Snap): void {
  const cover = (id: number) => sim.covers.list[id] ?? null;
  sim.tick = s.k;
  for (const [id, x, y, vx, vy, jumpTick, bufferUntil, flungUntil, lives, hurtUntil, under, disguised, goneAt, skillTick, skillUntil, dir] of s.p) {
    const w = sim.survivors.find((o) => o.id === id);
    if (!w) continue;
    Object.assign(w.body, { prevX: x, prevY: y, x, y, vx, vy, jumpTick, bufferUntil, flungUntil, skillTick, skillUntil, dir });
    Object.assign(w, { lives, hurtUntil, goneAt, cover: cover(under), disguised: !!disguised });
  }
  sim.decoys = (s.d ?? []).map(([id, husk, x, y, fromX, fromY, landAt, until]): Decoy => ({ id, kind: husk ? 'husk' : 'crumbs', x, y, fromX, fromY, landAt, until }));
  for (const [id, rooster, x, y, dir, look, state, since, until, tx, ty, alert, speed, under, prey, curious] of s.h) {
    const at: Hen = {
      id, x, y, dir, look, since, until, tx, ty, alert, speed,
      prevX: x, prevY: y, prevDir: dir, lost: 0, bait: null,
      rooster: !!rooster, curious: !!curious, state: STATES[state], cover: cover(under),
      prey: sim.survivors.find((o) => o.id === prey) ?? null,
    };
    const h = sim.hens.list.find((o) => o.id === id);
    if (h) Object.assign(h, at);
    else sim.hens.list.push(at);
  }
}

/** Pasang akibat kejadian, lalu taruh kejadiannya di `sim.events` untuk suara dan gambar. */
export function putEvents(sim: Simulation, events: readonly WireEvent[]): void {
  for (const e of events) {
    if (e.to) putCover(sim, e.to);
    const hen = sim.hens.list.find((o) => o.id === e.hen);
    const who = sim.survivors.find((o) => o.id === e.who);
    const cover = e.cover === undefined ? undefined : sim.covers.list[e.cover];
    if (e.hen !== undefined && !hen) continue;
    if (e.type === 'eaten' && who) who.hen = hen ?? null;
    if (e.type === 'spot' && hen?.prey) hen.prey.spotted++;
    // Hanya isi yang memang ada, karena pembacanya memeriksa dengan `'who' in e`.
    sim.events.push({ type: e.type, ...((hen || e.type === 'eaten') && { hen: hen ?? null }), ...(who && { who }), ...(cover && { cover }), ...(e.heard !== undefined && { heard: e.heard }) } as SimEvent);
  }
}
