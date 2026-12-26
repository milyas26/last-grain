import { roundOf } from '@ayam/game/config';
import { dayOf, openDay } from '@ayam/game/mirror';
import { Simulation } from '@ayam/game/simulation';
import { expect, it } from 'vitest';
import { hum } from '../src/platform/ambience';
import { Forecast, forecastOf, SKIES, type Sky } from '../src/view/forecast';

const days = Array.from({ length: 400 }, (_, i) => new Forecast(i * 7919, roundOf(1 + (i % 5))));

it('seed yang sama selalu memberi cuaca yang sama', () => {
  for (let s = 0; s < 20; s++) expect(new Forecast(s, 90).spells).toEqual(new Forecast(s, 90).spells);
});

it('semua pemain main bareng melihat cuaca yang sama', () => {
  const sim = new Simulation({ seed: 77, day: 3, crew: [1, 2] });
  expect(forecastOf(openDay(dayOf(sim))).spells).toEqual(forecastOf(sim).spells);
});

it('keempat cuaca muncul sebagai pembuka, cerah paling sering, dan kebanyakan hari cuacanya berganti', () => {
  const first = new Map<Sky, number>(SKIES.map((s) => [s, 0]));
  for (const d of days) first.set(d.spells[0].sky, first.get(d.spells[0].sky)! + 1);
  for (const sky of SKIES) expect(first.get(sky)! / days.length, sky).toBeGreaterThan(0.12);
  expect(Math.max(...first.values())).toBe(first.get('cerah'));
  expect(days.filter((d) => d.spells.length > 1).length / days.length).toBeGreaterThan(0.7);
});

it('bergantinya halus, tidak pernah hujan dan salju bersamaan, dan selalu ada awannya', () => {
  for (const d of days.slice(0, 120)) {
    let last = d.at(0);
    for (let t = 0.1; t < 120; t += 0.1) {
      const now = d.at(t);
      for (const k of ['cloud', 'rain', 'snow', 'wet', 'white'] as const) {
        expect(now[k]).toBeGreaterThanOrEqual(0);
        expect(now[k]).toBeLessThanOrEqual(1);
        expect(Math.abs(now[k] - last[k])).toBeLessThan(0.06);
      }
      expect(Math.min(now.rain, now.snow)).toBeLessThan(0.001);
      if (Math.max(now.rain, now.snow) > 0.3) expect(now.cloud).toBeGreaterThan(0.3);
      last = now;
    }
  }
});

it('suara hujan dan angin terdengar, tidak pecah, dan sambungannya mulus', () => {
  for (const kind of ['rain', 'snow'] as const) {
    const v = hum(kind, 12000);
    let top = 0;
    let sum = 0;
    let step = 0;
    v.forEach((x, i) => {
      top = Math.max(top, Math.abs(x));
      sum += x * x;
      if (i) step = Math.max(step, Math.abs(x - v[i - 1]));
    });
    expect(top).toBeLessThan(0.9);
    expect(Math.sqrt(sum / v.length)).toBeGreaterThan(0.01);
    expect(Math.abs(v[0] - v[v.length - 1])).toBeLessThanOrEqual(step);
  }
});
