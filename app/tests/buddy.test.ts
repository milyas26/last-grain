import { expect, it } from 'vitest';
import { Buddy } from '../src/view/models';

it('badan kembali ke bentuk aslinya setelah mendarat, di HP cepat maupun lambat', () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 30, 0.1]) {
    const buddy = new Buddy(true, 'peanut');
    buddy.poke(-4.5);
    for (let t = 0; t < 1.5; t += dt) buddy.update(dt, t, 0, 0, 0, 0, 0);
    const { x, y } = buddy.root.children[0].scale;
    expect(x, `langkah ${dt}`).toBeCloseTo(1, 2);
    expect(y, `langkah ${dt}`).toBeCloseTo(1, 2);
  }
});
