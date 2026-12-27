import { describe, expect, it } from 'vitest';
import { CREW, flock, fury, HEN, PLAYER, TEMPER, temper } from '../src/config.ts';
import { Simulation } from '../src/simulation.ts';
import { hider, late, run } from './bots.ts';

const days = Array.from({ length: 14 }, (_, i) => i + 1);

describe('ayam makin galak tiap hari', () => {
  it('hari pertama tidak berubah, lalu naik terus tanpa pernah turun', () => {
    expect(fury(1, false)).toBe(1);
    expect(temper(1, TEMPER.drift)).toBe(HEN.drift);
    expect(fury(2, false)).toBeGreaterThan(fury(1, false));
    for (const day of days) {
      expect(fury(day + 1, false)).toBeGreaterThanOrEqual(fury(day, false));
      for (const k of ['sight', 'drift', 'pry', 'hunt'] as const) expect(temper(day + 1, TEMPER[k])).toBeGreaterThanOrEqual(temper(day, TEMPER[k]));
      expect(temper(day + 1, TEMPER.calm)).toBeLessThanOrEqual(temper(day, TEMPER.calm));
      expect(flock(day + 1, 0).length).toBeGreaterThanOrEqual(flock(day, 0).length);
      expect(flock(day, 0).length).toBeLessThanOrEqual(CREW.hens);
    }
  });

  it('ancang-ancangnya selalu cukup lama untuk dihindari', () => {
    for (const day of days) expect((HEN.tell / fury(day, false)) * PLAYER.speed).toBeGreaterThan(HEN.hit * 2);
  });

  it('pemain yang sama lebih sering dikejar di hari kelima', () => {
    const chased = (day: number) => {
      let n = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const s = new Simulation({ seed, day, invincible: true });
        n += run(s, late(14, hider)).filter((e) => e.type === 'spot').length / s.round;
      }
      return n;
    };
    expect(chased(5)).toBeGreaterThan(chased(1) * 2);
  });
});
