import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config.ts';
import type { Action } from '../src/player.ts';
import type { FoodName } from '../src/protocol.ts';
import { decode, encode } from '../src/challenge.ts';
import { Simulation, type SimEvent } from '../src/simulation.ts';
import { SKILLS } from '../src/skills.ts';
import { IDLE } from './bots.ts';

const USE: Action = { ...IDLE, skill: true };

/** Halaman dengan satu ayam yang sedang mengejar pemain dari jarak `gap`. */
function chased(food: FoodName, gap = 3) {
  const s = new Simulation({ seed: 5, foods: [food] });
  while (s.tick < 5) s.step(IDLE);
  s.events.length = 0;
  // Tanpa tempat ngumpet dan benda keras, supaya yang diuji hanya skillnya.
  s.covers.list.length = 0;
  Object.assign(s.place, { solids: [] });
  Object.assign(s.player, { x: 0, y: 4, prevX: 0, prevY: 4, dir: Math.PI / 2 });
  const [h] = s.hens.list;
  Object.assign(h, { x: 0, y: 4 - gap, dir: Math.PI / 2, state: 'chase', since: s.tick, until: s.tick + 9999, alert: 1, prey: s.me });
  return { s, h };
}

function play(s: Simulation, seconds: number, first = USE, rest = IDLE): SimEvent[] {
  const log: SimEvent[] = [];
  for (let i = 0; i < seconds * 60; i++) {
    s.step(i ? rest : first);
    log.push(...s.events);
    s.events.length = 0;
  }
  return log;
}
const has = (log: SimEvent[], type: SimEvent['type']) => log.some((e) => e.type === type);

describe('skill', () => {
  it('tanpa skill, yang diam saat dikejar pasti kepatuk', () => {
    const { s } = chased('rice');
    expect(has(play(s, 2.5, IDLE), 'hurt')).toBe(true);
  });

  it('beras: ayam kehilangan jejak, dan bergerak membatalkannya', () => {
    const { s, h } = chased('rice');
    const log = play(s, 2.5);
    expect(has(log, 'lose')).toBe(true);
    expect(has(log, 'hurt')).toBe(false);
    expect(h.state).not.toBe('chase');
    const b = chased('rice').s;
    play(b, 0.3, USE, { x: 1, y: 0, jump: false });
    expect(b.me.vanished(b.tick)).toBe(true);
    play(b, 0.3, IDLE, { x: 1, y: 0, jump: false });
    expect(b.me.vanished(b.tick)).toBe(false);
  });

  it('ulat: tidak bisa dipatuk di dalam tanah dan jalannya pelan', () => {
    const { s } = chased('worm', 2);
    const y = s.player.y;
    expect(has(play(s, 1.9, USE, { x: 0, y: 1, jump: true }), 'hurt')).toBe(false);
    expect(s.player.y - y).toBeLessThan(PLAYER.speed * 1.9 * 0.6);
  });

  it('kacang: menahan satu patukan tanpa kehilangan nyawa', () => {
    const { s } = chased('peanut', 2);
    const log = play(s, 1.5);
    expect(log.filter((e) => e.type === 'block')).toHaveLength(1);
    expect(s.lives).toBe(PLAYER.lives);
  });

  it('cabai: ayam di dekatnya kabur, yang jauh tidak', () => {
    const { s, h } = chased('chili', 2);
    expect(has(play(s, 1), 'spicy')).toBe(true);
    expect(h.state).toBe('flee');
    expect(Math.hypot(h.x - s.player.x, h.y - s.player.y)).toBeGreaterThan(3);
    const far = chased('chili', 9);
    far.h.state = 'graze';
    expect(has(play(far.s, 1), 'spicy')).toBe(false);
  });

  it('kuaci: yang mengejar mematuk kulitnya, bukan pemainnya', () => {
    const { s, h } = chased('seed', 4);
    const log = play(s, 2.2, { ...USE, x: 1, y: 0 }, { x: 1, y: 0, jump: false });
    const peck = log.find((e) => e.type === 'peck');
    expect(peck).toBeDefined();
    expect(Math.hypot(h.tx, h.ty - 4)).toBeLessThan(0.3);
    expect(s.decoys).toHaveLength(0);
    expect(s.lives).toBe(PLAYER.lives);
  });

  it('roti: ayam yang santai makan remahnya', () => {
    const { s, h } = chased('bread', 6);
    Object.assign(h, { state: 'walk', alert: 0, prey: null, tx: -9, ty: 0, dir: Math.PI });
    Object.assign(s.player, { dir: 0 });
    // Tidak terlihat, supaya yang diuji hanya umpannya.
    s.me.hurtUntil = 1e6;
    play(s, 0.1);
    const [crumbs] = s.decoys;
    let fed = false;
    for (let i = 0; i < 330 && !fed; i++) {
      s.step(IDLE);
      fed = h.state === 'graze' && Math.hypot(h.x - crumbs.x, h.y - crumbs.y) < 3;
    }
    expect(fed).toBe(true);
  });

  it('jagung lebih jauh dari lari, popcorn melewati patukan dan mendarat berisik', () => {
    const corn = chased('corn', 9).s;
    corn.player.y = -4;
    corn.player.dir = 0;
    corn.player.x = -6;
    const x = corn.player.x;
    play(corn, 1);
    expect(corn.player.x - x).toBeGreaterThan(PLAYER.speed * 1.5);
    const { s } = chased('popcorn', 2);
    const log = play(s, 1);
    expect(has(log, 'hurt')).toBe(false);
    expect(has(log, 'land')).toBe(true);
  });

  it('tidak bisa dipakai lagi sebelum terisi', () => {
    for (const food of Object.keys(SKILLS) as FoodName[]) {
      const s = new Simulation({ seed: 5, foods: [food], invincible: true });
      let n = 0;
      const total = SKILLS[food].cooldown * 2 + 10;
      for (let i = 0; i < total; i++) {
        s.step(USE);
        n += s.events.filter((e) => e.type === 'skill').length;
        s.events.length = 0;
      }
      expect(n, food).toBe(3);
    }
  });

  it('tautan tantangan menyebut karakternya, dan yang lama tetap terbaca', () => {
    const old = decode('h1-523-2', 5)!;
    expect(old.food).toBeUndefined();
    expect(decode(encode({ ...old, food: 'worm' }), 5)!.food).toBe('worm');
    expect(decode('h1-523-2z', 5)).toBeNull();
  });
});
