import { describe, expect, it } from 'vitest';
import { parse } from '../server/tally';
import { compare, dailyNumber, dailyRound, decode, encode, FULL, toScore } from '../src/game/challenge';
import { Simulation } from '../src/game/simulation';
import { MARKS } from '../src/game/trail';
import { shareText } from '../src/platform/share';
import { hider, roamer, run } from './bots';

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

describe('tautan tantangan', () => {
  it('bolak-balik tanpa berubah', () => {
    const daily = { round: dailyRound(12), score: { time: 523, friends: 2 } };
    const plain = { round: { daily: null, seed: 2 ** 32 - 1, day: 14, relaxed: true }, score: { time: FULL, friends: 5 } };
    expect(encode(daily)).toBe('h12-523-2');
    expect(decode(encode(daily), 12)).toEqual(daily);
    expect(decode(encode(plain), 1)).toEqual(plain);
  });

  it('menolak yang ngawur', () => {
    for (const bad of [null, '', 'h12', 'h0-10-0', 'h13-10-0', 'h12-751-0', 'h12-10-6', 'szzzzzzz.1-10-0', 's1.0-10-0', '<b>-1-1', 'h12-10-0x']) expect(decode(bad, 12), String(bad)).toBeNull();
  });

  it('hanya yang selamat mendapat waktu penuh, dan teman jadi penentu seri', () => {
    expect(toScore({ won: false, time: 74.999, friends: 0 }).time).toBe(FULL - 1);
    expect(toScore({ won: true, time: 75, friends: 0 }).time).toBe(FULL);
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
    run(lose, roamer);
    const { trail, time } = lose.result!;
    const end = trail.indexOf('eaten');
    expect(end).toBe(Math.floor((time / 75) * MARKS));
    expect(trail.slice(end + 1).every((m) => m === 'none')).toBe(true);
    expect(trail.slice(0, end)).not.toContain('none');
  });

  it('masuk ke teks bagikan bersama tautan', () => {
    const s = new Simulation(dailyRound(1));
    run(s, roamer);
    const lines = shareText(s.result!, dailyRound(1), 2, 'https://contoh.test/').split('\n');
    expect(lines).toHaveLength(4);
    expect(lines[1]).toContain('Percobaan ke-2');
    expect([...lines[2]]).toHaveLength(MARKS);
    const code = new URL(lines[3].slice(lines[3].indexOf('https'))).searchParams.get('lawan');
    expect(decode(code, 1)!.score).toEqual(toScore(s.result!));
  });
});

describe('penghitung', () => {
  it('hanya menerima nama, label, dan angka yang dikenal', () => {
    expect(parse('[["kunjungan","tautan",1],["lama","",42]]')).toHaveLength(2);
    for (const bad of ['', '{}', '[["x","",1]]', '[["toString","",1]]', '[["mulai","email",1]]', '[["lama","","1"]]', '[["lama","",-1]]', '[null]']) expect(parse(bad), bad).toHaveLength(0);
  });
});
