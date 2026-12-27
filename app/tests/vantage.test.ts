import { YARD } from '@ayam/game/config';
import { PLACE_NAMES, PLACES } from '@ayam/game/places';
import { describe, expect, it } from 'vitest';
import { ROOM, vantage } from '../src/view/vantage';

const FAR = 11;
const ANGLE = 0.86;

describe('kamera main', () => {
  it.each(PLACE_NAMES)('selalu di dalam pagar, di belakang pemain, dan menatap dari atas: %s', (name) => {
    const { solids } = PLACES[name];
    for (let x = -YARD.w; x <= YARD.w; x += 1) for (let z = -YARD.h; z <= YARD.h; z += 1) for (let turn = 0; turn < 6.28; turn += 0.35) {
      const eye = vantage({ x, z }, turn, FAR, ANGLE, solids);
      expect(Math.abs(eye.x)).toBeLessThanOrEqual(ROOM.w + 1e-6);
      expect(Math.abs(eye.z)).toBeLessThanOrEqual(ROOM.h + 1e-6);
      expect(eye.y).toBeGreaterThan(4);
      // Tidak bergeser ke samping, supaya arah gerak tetap cocok dengan layar.
      expect((eye.x - x) * Math.cos(turn) + (eye.z - z) * Math.sin(turn)).toBeCloseTo(0);
      expect(-(eye.x - x) * Math.sin(turn) + (eye.z - z) * Math.cos(turn)).toBeGreaterThanOrEqual(0);
    }
  });

  it('naik saat membelakangi pagar', () => {
    const open = vantage({ x: 0, z: 0 }, 0, FAR, ANGLE, []);
    const near = vantage({ x: 0, z: YARD.h }, 0, FAR, ANGLE, []);
    expect(near.y).toBeGreaterThan(open.y + 2);
    expect(near.z - YARD.h).toBeLessThan(0.5);
  });

  it('melihat lewat atas benda di belakang pemain, dan tidak masuk ke batang pohon', () => {
    const pot = PLACES.halaman.solids.find((s) => s.kind === 'pot')!;
    const at = { x: pot.x, z: pot.y - pot.r - 1 };
    const eye = vantage(at, 0, FAR, ANGLE, [pot]);
    expect(((eye.y - 0.3) / (eye.z - at.z)) * 0.7).toBeGreaterThan(1.9);
    const tree = PLACES.halaman.solids.find((s) => s.kind === 'tree')!;
    const under = { x: tree.x, z: tree.y - 3 };
    expect(vantage(under, 0, FAR, ANGLE, [tree]).z).toBeLessThan(tree.y - tree.r);
  });

  it('turun ke bawah tajuk', () => {
    const shade = PLACES.pantai.solids.find((s) => s.kind === 'umbrella')!;
    expect(vantage({ x: shade.x, z: shade.y - 1 }, 0, FAR, ANGLE, [shade]).y).toBeLessThan(6.3);
  });
});
