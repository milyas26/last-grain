import { FOODS } from '@ayam/game/protocol';
import { describe, expect, it } from 'vitest';
import { everyLine, line, type Moment } from '../src/view/lines';

/** Panjang terbanyak supaya muat di layar 360 piksel. */
const LIMIT: Partial<Record<Moment, number>> = { snap: 8, full: 14, gone: 37, early: 30, middle: 34, late: 30, everyone: 30, spotted: 32, unseen: 32, byHen: 50, byRooster: 50, withFriends: 50, byMyself: 50 };
const BUBBLE = 27;

describe('kalimat acak', () => {
  it('muat di tempatnya, tidak ada yang kembar, dan tanpa tanda pisah panjang', () => {
    const all = everyLine();
    expect(all.filter(([m, l]) => l.length > (LIMIT[m] ?? BUBBLE))).toEqual([]);
    expect(all.filter(([, l]) => /[\u2013\u2014]/.test(l))).toEqual([]);
    const seen = all.map(([m, l]) => `${m}: ${l}`);
    expect(seen.filter((l, i) => seen.indexOf(l) !== i)).toEqual([]);
  });

  it('nama pemain selalu disebut dan tidak ada isian yang tertinggal', () => {
    for (const m of ['gone', 'join'] as const) for (let i = 0; i < 60; i++) expect(line(m, 'rice', { nama: '$& Budi' })).toContain('$& Budi');
    for (let i = 0; i < 30; i++) expect(line('withFriends', 'rice', { n: 3 })).toMatch(/3/);
  });

  it('tidak mengulang kalimat yang baru saja keluar', () => {
    for (const m of ['peek', 'snap', 'middle'] as const) {
      let before = '';
      for (let i = 0; i < 200; i++) {
        const now = line(m, 'corn');
        expect(now).not.toBe(before);
        before = now;
      }
    }
  });

  it('tiap karakter punya permohonan sendiri', () => {
    const begs = FOODS.map((food) => new Set(Array.from({ length: 300 }, () => line('beg', food))));
    begs.forEach((set, i) => expect([...set].filter((l) => begs.every((other, j) => i === j || !other.has(l))).length).toBeGreaterThanOrEqual(3));
  });
});
