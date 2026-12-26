import { describe, expect, it } from 'vitest';
import { CUTS } from '../src/platform/recordings';
import { CALLS, voice } from '../src/platform/voice';

const RATE = 44100;

function seeded(seed: number): () => number {
  let a = seed;
  return () => (a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

/** Berapa kali suara mulai lagi setelah nyaris diam. */
function onsets(v: Float32Array): number {
  const step = RATE / 200;
  let quiet = true;
  let n = 0;
  for (let i = 0; i + step < v.length; i += step) {
    const loud = Math.max(...v.subarray(i, i + step).map(Math.abs));
    if (quiet && loud > 0.25) n++;
    if (loud > 0.25) quiet = false;
    else if (loud < 0.12) quiet = true;
  }
  return n;
}

describe('rekaman ayam', () => {
  it('tiap ucapan punya potongan yang tidak saling tumpang tindih', () => {
    let end = 0;
    for (const [start, length] of CALLS.flatMap((c) => CUTS[c]).sort((a, b) => a[0] - b[0])) {
      expect(start - end).toBeGreaterThan(0.1);
      expect(length).toBeGreaterThan(0.2);
      end = start + length;
    }
    for (const call of CALLS) expect(CUTS[call].length).toBeGreaterThan(0);
  });
});

describe('suara cadangan', () => {
  it('semua ucapan terdengar, tidak pecah, dan tidak berakhir dengan klik', () => {
    for (const call of CALLS) for (let seed = 1; seed < 9; seed++) {
      const v = voice(call, RATE, seeded(seed));
      expect(v.every(Number.isFinite)).toBe(true);
      expect(Math.max(...v.map(Math.abs))).toBeCloseTo(0.9, 3);
      expect(Math.abs(v[v.length - 1])).toBeLessThan(0.02);
      expect(v.length / RATE).toBeLessThan(2.4);
    }
  });

  it('marah berbunyi "pok pok petok": minimal empat hentakan', () => {
    for (let seed = 1; seed < 9; seed++) expect(onsets(voice('angry', RATE, seeded(seed)))).toBeGreaterThanOrEqual(4);
  });

  it('dua ucapan sejenis tidak pernah persis sama', () => {
    expect(voice('angry', RATE, seeded(1))).not.toEqual(voice('angry', RATE, seeded(2)));
  });
});
