import { describe, expect, it } from 'vitest';
import { before, flock, roundOf } from '../src/config.ts';
import { compare, dailyNumber, dailyRound, decode, encode, fullOf, toScore } from '../src/challenge.ts';
import { PLACE_NAMES } from '../src/places.ts';
import { Simulation } from '../src/simulation.ts';
import { MARKS } from '../src/trail.ts';
import { hider, IDLE, run } from './bots.ts';

describe('tantangan harian', () => {
  it('berganti tengah malam WIB', () => {
    expect(dailyNumber(Date.parse('2026-12-26T00:00:00+07:00'))).toBe(1);
    expect(dailyNumber(Date.parse('2026-12-26T23:59:59+07:00'))).toBe(1);
    expect(dailyNumber(Date.parse('2026-12-27T00:00:00+07:00'))).toBe(2);
  });

  it('sama untuk semua orang dan bisa dimenangkan', () => {
    const seeds = new Set<number>();
    for (let n = 1; n <= 30; n++) {
      const s = new Simulation(dailyRound(n));
      seeds.add(dailyRound(n).seed);
      run(s, hider);
      expect(s.result!.won, `harian ${n}`).toBe(true);
    }
    expect(seeds.size).toBe(30);
  });
});

describe('lama hari', () => {
  it('mulai 60 detik dan bertambah 15 tiap hari', () => {
    expect([1, 2, 3, 4, 10].map(roundOf)).toEqual([60, 75, 90, 105, 195]);
    expect([1, 2, 3, 4].map(before)).toEqual([0, 60, 135, 225]);
  });

  it('semua ayam sempat datang sebelum magrib', () => {
    for (const crew of [0, 2, 5, 10]) for (let day = 1; day <= 12; day++) for (const h of flock(day, crew)) expect(h.at).toBeLessThan(roundOf(day) - 15);
  });
});

describe('tautan tantangan', () => {
  it('bolak-balik tanpa berubah', () => {
    const daily = { round: dailyRound(12), score: { time: 523, friends: 2 } };
    const plain = { round: { daily: null, seed: 2 ** 32 - 1, day: 14, relaxed: true, place: 'pasar' as const }, score: { time: fullOf(14), friends: 5 } };
    expect(encode(daily)).toBe('h12-523-2');
    expect(decode(encode(daily), 12)).toEqual(daily);
    expect(decode(encode(plain), 1)).toEqual(plain);
    for (const place of PLACE_NAMES) expect(decode(encode({ ...plain, round: { ...plain.round, place } }), 1)!.round.place).toBe(place);
  });

  it('menolak yang ngawur', () => {
    for (const bad of [null, '', 'h12', 'h0-10-0', 'h13-10-0', 'h12-1201-0', 'h12-12000-0', 'h12-10-6', 'szzzzzzz.1-10-0', 's1.0-10-0', '<b>-1-1', 'h12-10-0x']) expect(decode(bad, 12), String(bad)).toBeNull();
  });

  it('tautan dari saat semua hari masih 120 detik tetap bisa dibuka', () => {
    expect(decode('h12-1200-1', 12)!.score).toEqual({ time: 750, friends: 1 });
    expect(decode('s1.1-400-0', 12)).toMatchObject({ round: { place: 'halaman' }, score: { time: 400 } });
  });

  it('hanya yang selamat mendapat waktu penuh, dan teman jadi penentu seri', () => {
    expect(toScore({ won: false, day: 2, time: roundOf(2) - 0.001, friends: 0 }).time).toBe(749);
    expect(toScore({ won: true, day: 2, time: roundOf(2), friends: 0 }).time).toBe(750);
    expect(compare({ time: 500, friends: 3 }, { time: 500, friends: 1 })).toBeGreaterThan(0);
    expect(compare({ time: 499, friends: 5 }, { time: 500, friends: 0 })).toBeLessThan(0);
  });
});

describe('jejak ronde', () => {
  it('penuh kalau selamat, putus di tempat ditelan kalau kalah', () => {
    const win = new Simulation(dailyRound(1));
    run(win, hider);
    expect(win.result!.trail).toHaveLength(MARKS);
    expect(win.result!.trail).not.toContain('none');
    expect(win.result!.trail).toContain('safe');

    const lose = new Simulation(dailyRound(1));
    run(lose, () => IDLE);
    const { trail, time } = lose.result!;
    const end = trail.indexOf('eaten');
    expect(end).toBe(Math.floor((time / lose.round) * MARKS));
    expect(trail.slice(end + 1).every((m) => m === 'none')).toBe(true);
    expect(trail.slice(0, end)).not.toContain('none');
  });
});
