import { describe, expect, it } from 'vitest';
import { DT, JUMP, PLAYER, YARD } from '../src/config.ts';
import { PLACE_NAMES, PLACES } from '../src/places.ts';
import { createPlayer, jumpAge, jumpHeight, stepPlayer } from '../src/player.ts';
import { FixedStepper } from '../src/stepper.ts';

const { solids } = PLACES.halaman;

describe('pemain', () => {
  it.each(PLACE_NAMES)('tidak pernah keluar pagar atau masuk benda keras di %s', (name) => {
    const { solids } = PLACES[name];
    const p = createPlayer();
    for (let t = 0; t < 20000; t++) {
      const a = Math.floor(t / 70) * 2.399;
      stepPlayer(solids, p, { x: Math.cos(a), y: Math.sin(a), jump: t % 90 === 0 }, t);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(YARD.w);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(YARD.h);
      for (const s of solids) expect(Math.hypot(p.x - s.x, p.y - s.y)).toBeGreaterThan(s.r - 0.05);
    }
  });

  it('butuh waktu untuk mencapai laju penuh dan berhenti', () => {
    const p = createPlayer();
    stepPlayer(solids, p, { x: 1, y: 0, jump: false }, 0);
    expect(p.vx).toBeLessThan(PLAYER.speed * 0.2);
    for (let t = 1; t < 30; t++) stepPlayer(solids, p, { x: 1, y: 0, jump: false }, t);
    expect(p.vx).toBeCloseTo(PLAYER.speed, 3);
    stepPlayer(solids, p, { x: 0, y: 0, jump: false }, 30);
    expect(p.vx).toBeGreaterThan(PLAYER.speed * 0.8);
  });

  it('lompat punya jeda', () => {
    const p = createPlayer();
    expect(stepPlayer(solids, p, { x: 0, y: 0, jump: true }, 0)).toBe(true);
    expect(jumpHeight(jumpAge(p, 14))).toBeGreaterThan(0.4);
    expect(stepPlayer(solids, p, { x: 0, y: 0, jump: true }, 40)).toBe(false);
    expect(stepPlayer(solids, p, { x: 0, y: 0, jump: true }, JUMP.cooldown)).toBe(true);
  });

  it('langkah simulasi tetap untuk frame rate berbeda', () => {
    for (const fps of [30, 60, 144]) {
      const s = new FixedStepper();
      let n = 0;
      for (let i = 0; i < fps * 2; i++) s.advance(1 / fps, () => n++);
      expect(Math.abs(n - 2 / DT)).toBeLessThanOrEqual(1);
    }
  });
});
