import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { HenPose } from '../src/view/chicken';
import { dance, ROUTINE } from '../src/view/dance';

const pose = (): HenPose => ({ head: new Vector3(), down: 0, look: 0, speed: 0, kick: false, angry: 0, snap: 8, gape: 0, dance: null });

it('joget menyambung tanpa sentakan, termasuk saat mengulang', () => {
  const step = 0.01;
  let last = dance(0, pose());
  for (let b = step; b <= ROUTINE * 2; b += step) {
    const d = dance(b, pose());
    for (const k of ['side', 'hop', 'roll', 'wag'] as const) expect(Math.abs(d[k] - last[k]), `${k} di ketukan ${b}`).toBeLessThan(0.06);
    for (const i of [0, 1]) expect(Math.abs(d.lift[i] - last.lift[i])).toBeLessThan(0.06);
    expect(Math.abs(Math.sin((d.turn - last.turn) / 2))).toBeLessThan(0.03);
    last = d;
  }
});

it('kaki menapak tepat di setiap ketukan', () => {
  for (let b = 0; b < ROUTINE; b++) {
    const d = dance(b, pose());
    expect(d.hop + d.lift[0] + d.lift[1]).toBeCloseTo(0, 5);
  }
});
