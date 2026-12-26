import { expect, test } from 'vitest';
import { Canceller, HOP, RATE } from '../src/platform/echo';

/** Suara mirip ucapan: suku kata berdengung dengan nada `pitch`, diselingi jeda. */
function speech(seconds: number, pitch: number, syllable: number): Float32Array {
  const out = new Float32Array(seconds * RATE);
  let phase = 0;
  let breath = pitch * 7919;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const n = Math.floor(t * syllable);
    phase += (2 * Math.PI * pitch * (1 + 0.25 * Math.sin(n * 2.3))) / RATE;
    const loud = n % 5 === 4 ? 0 : Math.sin(Math.PI * ((t * syllable) % 1));
    let v = 0;
    for (let h = 1; h <= 18; h++) v += Math.sin(phase * h + h * h) * (0.3 + Math.abs(Math.sin(h * (n % 7) + 1))) / h ** 0.7;
    // Desis napas, supaya tidak sebersih nada mesin.
    breath = (breath * 16807 + 11) % 2147483647;
    out[i] = (v + (breath / 2147483647 - 0.5) * 2) * loud * 0.07;
  }
  return out;
}
/** Speaker ke mic: terlambat 150 ms, lalu gaung ruangan. */
function room(x: Float32Array, loud: number): Float32Array {
  const out = new Float32Array(x.length);
  for (let k = 0; k < 60; k++) {
    const late = 3600 + Math.floor(((k * 7919) % 100) * 18);
    const g = loud * (k ? 0.4 * Math.cos(k * 12.9) * Math.exp(-(late - 3600) / 500) : 1);
    for (let i = late; i < x.length; i++) out[i] += x[i - late] * g;
  }
  return out;
}
const power = (a: Float32Array, from: number, to: number) => 10 * Math.log10(a.subarray(from * RATE, to * RATE).reduce((s, v) => s + v * v, 0) / ((to - from) * RATE) + 1e-12);
function run(far: Float32Array, mic: Float32Array): Float32Array {
  const c = new Canceller(2);
  const out = new Float32Array(mic.length);
  const quiet = new Float32Array(HOP);
  for (let i = 0; i + HOP <= mic.length; i += HOP) c.process([far.subarray(i, i + HOP), quiet], mic.subarray(i, i + HOP), out.subarray(i, i + HOP));
  return out;
}
const noise = (i: number) => (((i * 16807) % 2147) / 2147 - 0.5) * 0.001;

test('suara teman yang memantul dibuang, termasuk di kata pertamanya', () => {
  const far = speech(10, 130, 4.1);
  const mic = room(far, 1).map((v, i) => v + noise(i));
  const out = run(far, mic);
  expect(power(mic, 0, 2) - power(out, 0, 2)).toBeGreaterThan(20);
  expect(power(mic, 3, 10) - power(out, 3, 10)).toBeGreaterThan(20);
});

test('dua orang bicara bersamaan: suara kita tetap terkirim utuh', () => {
  const far = speech(12, 130, 4.1);
  const me = speech(12, 210, 3.3).map((v, i) => (i > 5 * RATE ? v : 0));
  const echo = room(far, 0.7);
  const out = run(far, echo.map((v, i) => v + me[i] + noise(i)));
  let both = 0;
  let mine = 0;
  let all = 0;
  for (let i = 6 * RATE; i < 11 * RATE; i++) {
    both += me[i] * out[i + HOP];
    mine += me[i] ** 2;
    all += out[i + HOP] ** 2;
  }
  expect(both / Math.sqrt(mine * all)).toBeGreaterThan(0.8);
  expect(power(me, 6, 11) - power(out, 6, 11)).toBeLessThan(5);
});

test('memakai headset, mic diteruskan apa adanya', () => {
  const far = speech(8, 130, 4.1);
  const me = speech(8, 210, 3.3);
  const out = run(far, me.map((v, i) => v + noise(i)));
  expect(Math.abs(power(me, 3, 8) - power(out, 3, 8))).toBeLessThan(1);
});
