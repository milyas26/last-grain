import { dailyRound, decode, toScore } from '@ayam/game/challenge';
import { Simulation } from '@ayam/game/simulation';
import { MARKS } from '@ayam/game/trail';
import { expect, it } from 'vitest';
import { roamer, run } from '../../game/tests/bots.ts';
import { crownText, shareText } from '../src/platform/share';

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
