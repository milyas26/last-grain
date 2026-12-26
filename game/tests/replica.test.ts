import { describe, expect, it } from 'vitest';
import { Match } from '../src/match.ts';
import { dayOf, eatenSince, eventsOf, snapOf } from '../src/mirror.ts';
import { skillReady, type Action } from '../src/player.ts';
import { FOODS, JUMP_BIT, SKILL_BIT, type FoodName, type Press } from '../src/protocol.ts';
import { Replica } from '../src/replica.ts';
import { createRng } from '../src/rng.ts';
import { IDLE } from './bots.ts';

const copy = <T>(o: T): T => JSON.parse(JSON.stringify(o));

/** Server dan HP dengan jaringan buatan. `lag` dan `jitter` dalam tick sekali jalan. */
function wire(lag: number, jitter: number, food: FoodName = 'rice') {
  const rng = createRng(5);
  const match = new Match(3, [1, 2], 'sawah', new Map([[1, food]]));
  const { sim } = match;
  const phone = new Replica();
  phone.hello(1);
  phone.day(copy(dayOf(sim)));
  const known = new Uint8Array(sim.crumbs.eaten.length);
  let down: { at: number; run: () => void }[] = [];
  let up: { at: number; run: () => void }[] = [];
  let queue: { seq: number; p: Press }[] = [];
  let ack = 0;
  let hold: Press = [0, 0, 0];
  let now = 0;
  const post = (list: typeof down, run: () => void) => list.push({ at: Math.max(list.at(-1)?.at ?? 0, now + lag + Math.floor(rng() * (jitter + 1))), run });
  const step = (action: Action, other: Action = IDLE) => {
    now++;
    for (const m of up.filter((o) => o.at <= now)) m.run();
    up = up.filter((o) => o.at > now);
    match.advance((id) => {
      if (id !== 1) return other;
      const next = queue.shift();
      if (next) {
        ack = next.seq;
        hold = next.p;
      }
      const [x, y, b] = next?.p ?? [hold[0], hold[1], 0];
      return { x, y, jump: !!(b & JUMP_BIT), skill: !!(b & SKILL_BIT) };
    });
    const e = eventsOf(sim.events);
    sim.events.length = 0;
    const eaten = eatenSince(sim, known);
    if (sim.tick % 3 === 0 || e.length) {
      const s = copy(snapOf(sim));
      const a = ack;
      post(down, () => phone.snap(s, a));
    }
    if (e.length || eaten.length) post(down, () => phone.events(copy(e), eaten));
    for (const m of down.filter((o) => o.at <= now)) m.run();
    down = down.filter((o) => o.at > now);
    phone.step(action);
    const out = phone.flush(3);
    if (out) post(up, () => out.a.forEach((p, i) => queue.push({ seq: out.seq + i, p })));
  };
  return { sim, phone, step };
}

const RIGHT: Action = { x: 1, y: 0, jump: false };

describe('halaman di HP', () => {
  it('butir sendiri langsung bergerak tanpa menunggu server', () => {
    const { sim, phone, step } = wire(12, 0);
    for (let i = 0; i < 40; i++) step(IDLE);
    const from = phone.me!.body.x;
    const real = sim.survivors[0].body.x;
    for (let i = 0; i < 6; i++) step(RIGHT);
    expect(phone.me!.body.x).toBeGreaterThan(from + 0.02);
    expect(sim.survivors[0].body.x).toBe(real);
  });

  it('gerakannya mulus dan berakhir di tempat yang sama dengan server, walau jaringan tersendat', () => {
    for (const [lag, jitter] of [[1, 0], [6, 3], [12, 10]]) {
      const { sim, phone, step } = wire(lag, jitter);
      for (let i = 0; i < 40; i++) step(IDLE);
      let worst = 0;
      let jumps = 0;
      for (let i = 0; i < 90; i++) {
        const { x } = phone.me!.body;
        step({ ...RIGHT, jump: i === 30 });
        worst = Math.max(worst, Math.abs(phone.me!.body.x - x));
        jumps += phone.sim!.events.filter((e) => e.type === 'jump').length;
        phone.sim!.events.length = 0;
      }
      expect(jumps, `lag ${lag}`).toBe(1);
      // Laju tercepat 2,9 x 1,35 per detik, sekitar 0,065 per tick.
      expect(worst, `lag ${lag}`).toBeLessThan(0.14);
      for (let i = 0; i < 120; i++) step(IDLE);
      const real = sim.survivors[0].body;
      expect(Math.hypot(phone.me!.body.x - real.x, phone.me!.body.y - real.y), `lag ${lag}`).toBeLessThan(0.02);
    }
  });

  it('skill sendiri langsung terasa, sekali saja, dan sepakat dengan server', () => {
    for (const food of FOODS) {
      const { sim, phone, step } = wire(8, 4, food);
      for (let i = 0; i < 40; i++) step(IDLE);
      let worst = 0;
      const seen = { skill: 0, land: 0 };
      for (let i = 0; i < 240; i++) {
        const { x, y } = phone.me!.body;
        step({ x: 0, y: i < 90 ? -1 : 0, jump: false, skill: i === 20 || i === 60 });
        worst = Math.max(worst, Math.hypot(phone.me!.body.x - x, phone.me!.body.y - y));
        for (const e of phone.sim!.events) if (e.type in seen) seen[e.type as 'skill']++;
        if (i === 20) expect(seen.skill, food).toBe(1);
        phone.sim!.events.length = 0;
      }
      expect(seen, food).toEqual({ skill: 1, land: Number(food === 'popcorn') });
      expect(worst, food).toBeLessThan(0.2);
      const [mine, real] = [phone.me!.body, sim.survivors[0].body];
      expect(Math.hypot(mine.x - real.x, mine.y - real.y), food).toBeLessThan(0.02);
      expect(skillReady(mine, phone.sim!.tick), food).toBeCloseTo(skillReady(real, sim.tick), 1);
      expect(phone.sim!.decoys.length, food).toBe(sim.decoys.length);
    }
  });

  it('teman diputar mulus, sedikit terlambat', () => {
    const { sim, phone, step } = wire(6, 3);
    for (let i = 0; i < 60; i++) step(IDLE);
    const mate = phone.sim!.survivors[1].body;
    const moves: number[] = [];
    for (let i = 0; i < 90; i++) {
      step(IDLE, RIGHT);
      moves.push(mate.x - mate.prevX);
    }
    expect(Math.min(...moves)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...moves)).toBeLessThan(0.12);
    expect(moves.slice(45).filter((m) => m === 0).length).toBeLessThan(4);
    expect(sim.survivors[1].body.x - mate.x).toBeLessThan(1.3);
  });

  it('kejadian datang lengkap, tanpa isi kosong', () => {
    const { sim, phone, step } = wire(1, 0);
    const seen: string[] = [];
    for (let i = 0; i < 1500; i++) {
      step(IDLE);
      for (const e of phone.sim!.events) {
        seen.push(e.type);
        for (const [key, value] of Object.entries(e)) expect(value, `${e.type}.${key}`).toBeDefined();
      }
      phone.sim!.events.length = 0;
    }
    expect(seen).toEqual(expect.arrayContaining(['enter', 'suspect', 'spot', 'aim', 'peck', 'hurt']));
    expect(phone.me!.lives).toBe(sim.survivors[0].lives);
  });

  it('berhenti sendiri kalau server tidak menjawab', () => {
    const { phone, step } = wire(1, 0);
    for (let i = 0; i < 20; i++) step(IDLE);
    for (let i = 0; i < 300; i++) phone.step(RIGHT);
    const { x } = phone.me!.body;
    for (let i = 0; i < 60; i++) phone.step(RIGHT);
    expect(phone.me!.body.x).toBeCloseTo(x, 5);
  });
});
