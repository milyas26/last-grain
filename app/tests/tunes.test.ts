import { expect, it } from 'vitest';
import { DANCE_BEAT, FEAST_BEAT, GRIP, Tape, tune, TUNE_RATE, TUNES } from '../src/platform/tunes';
import { LOST } from '../src/view/cinema';
import { ROUTINE } from '../src/view/dance';

const rms = (v: Float32Array) => Math.sqrt(v.reduce((s, x) => s + x * x, 0) / v.length);

it('tiap lagu terdengar, tidak pecah, dan selalu sama', () => {
  for (const name of TUNES) {
    const v = tune(name);
    expect(v.every(Number.isFinite)).toBe(true);
    expect(v.reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeLessThanOrEqual(0.901);
    expect(rms(v)).toBeGreaterThan(0.06);
    expect(tune(name)).toEqual(v);
  }
});

it('sambungan ulangnya mulus, tanpa klik', () => {
  for (const name of TUNES) {
    const v = tune(name);
    let step = 0;
    for (let i = 1; i < v.length; i++) step = Math.max(step, Math.abs(v[i] - v[i - 1]));
    expect(Math.abs(v[0] - v[v.length - 1])).toBeLessThan(step * 0.5);
  }
});

it('lapisan tegang sepanjang lagu halamannya', () => {
  expect(tune('rush').length).toBe(tune('yard').length);
});

it('musik adegan ditelan pas dengan babaknya, dan putaran joget pas dengan lagunya', () => {
  expect(GRIP).toEqual({ toss: LOST.toss, snap: LOST.snap, end: LOST.dance });
  expect(tune('grip').length).toBe(Math.round(LOST.dance * TUNE_RATE));
  const beats = tune('dance').length / TUNE_RATE / DANCE_BEAT;
  expect(beats % ROUTINE).toBeCloseTo(0, 2);
});

it('lagu pesta dan joget lebih ramai dari lagu lain, dan birama pembukanya langsung keras', () => {
  for (const [name, beat] of [['feast', FEAST_BEAT], ['dance', DANCE_BEAT]] as const) {
    const v = tune(name);
    expect((v.length / TUNE_RATE / beat) % 4).toBeCloseTo(0, 2);
    for (const calm of ['home', 'yard', 'rush'] as const) expect(rms(v), calm).toBeGreaterThan(rms(tune(calm)) * 1.1);
    expect(rms(v.subarray(0, Math.round(beat * 8 * TUNE_RATE)))).toBeGreaterThan(rms(v) * 0.9);
  }
});

it('senar petik setala dengan bilah bambu', () => {
  const rate = 24000;
  for (let note = 52; note <= 72; note++) {
    const want = 440 * 2 ** ((note - 69) / 12);
    const tape = new Tape(rate, 1, 1);
    tape.pluck(0, note, 1);
    // Kekuatan nada di sekitar yang diminta. Puncaknya harus paling jauh 6 sen dari situ.
    const power = (hz: number) => {
      let re = 0;
      let im = 0;
      for (let i = 0; i < rate * 0.8; i++) {
        const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (rate * 0.8));
        re += tape.samples[i] * window * Math.cos((2 * Math.PI * hz * i) / rate);
        im += tape.samples[i] * window * Math.sin((2 * Math.PI * hz * i) / rate);
      }
      return Math.hypot(re, im);
    };
    let best = 0;
    let top = 0;
    for (let cents = -40; cents <= 40; cents += 2) {
      const p = power(want * 2 ** (cents / 1200));
      if (p > top) [top, best] = [p, cents];
    }
    expect(Math.abs(best), `nada ${note}`).toBeLessThanOrEqual(6);
  }
});
