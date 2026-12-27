import { dailyRound, decode, toScore } from '@ayam/game/challenge';
import { Simulation } from '@ayam/game/simulation';
import { MARKS } from '@ayam/game/trail';
import { expect, it } from 'vitest';
import { roamer, run } from '../../game/tests/bots.ts';
import { crownText, daysBefore, shareText } from '../src/platform/share';

it('teks bagikan memuat jejak dan tautan yang bisa dibaca lagi', () => {
  const s = new Simulation(dailyRound(1));
  run(s, roamer);
  const lines = shareText(s.result!, dailyRound(1), 2, 'chili', 'https://contoh.test/').split('\n');
  expect(lines).toHaveLength(4);
  expect(lines[1]).toContain('Percobaan ke-2');
  expect([...lines[2]]).toHaveLength(MARKS);
  const code = new URL(lines[3].slice(lines[3].indexOf('https'))).searchParams.get('lawan');
  expect(decode(code, 1)!.score).toEqual(toScore(s.result!));
});

it('teks juara menyebut lama bertahan, jumlah lawan, dan tautannya', () => {
  const text = crownText(83, 4, 'https://contoh.test/');
  expect(text).toContain('83 detik, ngalahin 4 pemain');
  expect(text.endsWith('https://contoh.test/')).toBe(true);
});

it('hari yang dilewati ikut disebut, kecuali di hari pertama dan di tantangan', () => {
  const round = { ...dailyRound(1), daily: null, day: 6 };
  expect(daysBefore(round, false)).toBe(5);
  expect(daysBefore({ ...round, day: 1 }, false)).toBe(0);
  expect(daysBefore(round, true)).toBe(0);
  expect(daysBefore(dailyRound(1), false)).toBe(0);
  const s = new Simulation(round);
  while (!s.result) s.step({ x: 0, y: 0, jump: false, call: false, skill: false });
  const dead = { ...s.result, won: false, time: 77.4 };
  const text = (days: number) => shareText(dead, round, 1, 'chili', 'https://contoh.test/', days);
  expect(text(5)).toContain('Aku bertahan 5 hari 77 detik,');
  expect(text(0)).toContain('Aku bertahan 77 detik,');
});
