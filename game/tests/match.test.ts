import { describe, expect, it } from 'vitest';
import { CREW, HEN, HZ, PLAYER, roundOf, ticks } from '../src/config.ts';
import type { Hen } from '../src/hens.ts';
import { Match } from '../src/match.ts';
import { Simulation } from '../src/simulation.ts';
import { hider, IDLE, late } from './bots.ts';

const ids = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** Ronde bersama dengan satu ayam di tengah, tanpa tempat ngumpet dan remah. */
function yard(...at: [number, number][]): { s: Simulation; h: Hen } {
  const s = new Simulation({ seed: 1, crew: ids(at.length) });
  while (!s.hens.list.length) s.advance(() => IDLE);
  s.covers.list.forEach((c) => (c.x = 100));
  s.crumbs.eaten.fill(1);
  at.forEach(([x, y], i) => Object.assign(s.survivors[i].body, { x, y }));
  s.survivors.forEach((w) => (w.disguised = false));
  const h = s.hens.list[0];
  Object.assign(h, { x: 0, y: 0, dir: 0, look: 0, state: 'look', curious: false, alert: 0, since: s.tick, until: s.tick + 9999 });
  s.events.length = 0;
  return { s, h };
}

function play(m: Match, bots = new Map<number, ReturnType<typeof late>>()): void {
  while (m.phase !== 'over') {
    const { sim } = m;
    m.advance((id) => bots.get(id)?.(sim, sim.survivors.find((w) => w.id === id)) ?? IDLE);
    sim.events.length = 0;
  }
}

describe('ronde bersama', () => {
  it('tiap pemain digerakkan oleh tombolnya sendiri', () => {
    const s = new Simulation({ seed: 3, crew: [4, 9] });
    const from = s.survivors.map((w) => w.body.x);
    for (let i = 0; i < 30; i++) s.advance((id) => ({ x: id === 4 ? 1 : -1, y: 0, jump: false }));
    expect(s.survivors[0].body.x).toBeGreaterThan(from[0]);
    expect(s.survivors[1].body.x).toBeLessThan(from[1]);
  });

  it('ayam mengejar yang terlihat, dan berpaling ke yang jauh lebih dekat', () => {
    const { s, h } = yard([5, 0], [-5, 0]);
    while (h.state !== 'chase') s.advance(() => IDLE);
    expect(h.prey).toBe(s.survivors[0]);
    expect(s.dangerOf(s.survivors[0])).toBe('chase');
    expect(s.dangerOf(s.survivors[1])).toBe('open');
    s.survivors[1].body.x = h.x + 1.4;
    s.survivors[1].body.y = h.y + 0.3;
    s.advance(() => IDLE);
    expect(h.prey).toBe(s.survivors[1]);
  });

  it('satu patukan hanya mengenai satu pemain, yang paling dekat', () => {
    const { s, h } = yard([2, 0.3], [2, 0.1]);
    Object.assign(h, { tx: 2, ty: 0 });
    expect(s.peck(h)).toBe(true);
    expect(s.survivors.map((w) => w.lives)).toEqual([PLAYER.lives, PLAYER.lives - 1]);
  });

  it('yang ditelan berhenti ikut, dan ronde jalan terus untuk yang lain', () => {
    const { s, h } = yard([2, 0], [-8, 5]);
    s.survivors[0].lives = 1;
    Object.assign(h, { tx: 2, ty: 0 });
    s.peck(h);
    expect(s.survivors[0]).toMatchObject({ alive: false, hen: h });
    expect(s.events.some((e) => e.type === 'eaten' && e.who.id === 1)).toBe(true);
    expect(s.result).toBeNull();
    expect(s.hens.sees(h, s.survivors[0], s.tick)).toBe(false);
    const { x } = s.survivors[0].body;
    s.advance(() => ({ x: 1, y: 0, jump: false }));
    expect(s.survivors[0].body.x).toBe(x);
    s.leave(2);
    expect(s.result).toMatchObject({ won: false });
  });
});

describe('permainan bersama', () => {
  it('setelah magrib menunggu istirahatnya habis, lalu hari baru dengan nyawa penuh dan tanpa yang sudah ditelan', () => {
    const m = new Match(5, [1, 2, 3]);
    m.sim.survivors[1].lives = 2;
    m.leave(1);
    m.sim.tick = ticks(roundOf(1));
    m.advance(() => IDLE);
    expect(m.phase).toBe('rest');
    expect(m.restLeft).toBe(CREW.rest / HZ);
    const old = m.sim;
    for (let i = 0; i < CREW.rest; i++) m.advance(() => IDLE);
    expect(m).toMatchObject({ phase: 'day', day: 2 });
    expect(m.sim).not.toBe(old);
    expect(m.sim.left).toBe(75);
    expect(m.standings()[0].time).toBe(60);
    expect(m.sim.survivors.map((w) => [w.id, w.lives])).toEqual([[2, PLAYER.lives], [3, PLAYER.lives]]);
  });

  it('urutan dihitung dari lamanya bertahan, dan yang pergi bersamaan tidak berbagi tempat', () => {
    const m = new Match(5, [1, 2, 3, 4]);
    for (let i = 0; i < 300; i++) m.advance(() => IDLE);
    m.leave(3);
    m.leave(1);
    expect(m.standings().map((s) => [s.id, s.alive, s.place])).toEqual([[2, true, 1], [4, true, 1], [1, false, 3], [3, false, 4]]);
  });

  it('juaranya tetap satu walau dua pemain terakhir dipatuk di detik yang sama', () => {
    const m = new Match(5, [1, 2]);
    while (m.sim.hens.list.length < 2) m.advance(() => IDLE);
    const { sim } = m;
    sim.survivors.forEach((w, i) => {
      w.lives = 1;
      w.hurtUntil = -1;
      w.body.x = i ? 6 : -6;
      Object.assign(sim.hens.list[i], { x: w.body.x - 1.5, y: w.body.y, tx: w.body.x, ty: w.body.y, dir: 0, state: 'strike', since: sim.tick - 100, until: sim.tick });
    });
    m.advance(() => IDLE);
    expect(m.phase).toBe('over');
    expect(m.standings().map((s) => [s.alive, s.place])).toEqual([[true, 1], [false, 2]]);
  });

  it('begitu tinggal satu, permainan tamat dan dia juaranya', () => {
    const m = new Match(5, [1, 2, 3]);
    for (let i = 0; i < 300; i++) m.advance(() => IDLE);
    m.leave(3);
    expect(m.phase).toBe('day');
    m.leave(1);
    expect(m.phase).toBe('over');
    expect(m.standings()[0]).toMatchObject({ id: 2, alive: true, place: 1, day: 1 });
    const { tick } = m.sim;
    m.advance(() => IDLE);
    expect(m.sim.tick).toBe(tick);
  });

  it('juga tamat kalau lawan terakhir pergi saat istirahat, dan tidak lanjut ke hari berikutnya', () => {
    const m = new Match(5, [1, 2]);
    m.sim.tick = ticks(roundOf(1));
    m.advance(() => IDLE);
    expect(m.phase).toBe('rest');
    m.leave(1);
    for (let i = 0; i < CREW.rest; i++) m.advance(() => IDLE);
    expect(m).toMatchObject({ phase: 'over', day: 1 });
    expect(m.standings().map((s) => [s.id, s.place])).toEqual([[2, 1], [1, 2]]);
  });

  it('menolak daftar yang kepenuhan, kosong, atau dobel', () => {
    for (const crew of [ids(CREW.max + 1), [], [1, 1]]) expect(() => new Match(1, crew)).toThrow();
  });

  it('seed dan tombol yang sama menghasilkan permainan yang sama', () => {
    const go = () => {
      const m = new Match(11, ids(3));
      play(m, new Map(ids(3).map((id) => [id, late(20 + id * 5)])));
      return m.standings();
    };
    expect(go()).toEqual(go());
  });

  it('sepuluh pemain tamat dalam beberapa hari, tidak langsung habis dan tidak berlarut', () => {
    const days = [1, 2, 3, 4, 5, 6].map((seed) => {
      const m = new Match(seed, ids(10));
      play(m, new Map(ids(10).map((id) => [id, late(12 + id * 2)])));
      return m.day;
    });
    expect(Math.min(...days)).toBeGreaterThanOrEqual(2);
    expect(Math.max(...days)).toBeLessThanOrEqual(9);
  }, 30000);

  it('jumlah ayam dibatasi supaya kuat digambar di HP', () => {
    const s = new Simulation({ seed: 1, day: 30, crew: ids(10), invincible: true });
    while (!s.result) s.advance((id) => hider(s, s.survivors[id - 1]));
    expect(s.hens.list).toHaveLength(CREW.hens);
    expect(HEN.tell / s.fury).toBeGreaterThan(0.2);
  });
});
