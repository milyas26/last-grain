import { describe, expect, it } from 'vitest';
import { YARD } from '../src/game/config';
import { Simulation } from '../src/game/simulation';
import { blocked, fromHen, LEAF_SPOTS, LOSS_SPOTS, planLeaf, planLoss, planWin } from '../src/view/cinema';
import { grassy } from '../src/view/ground';

describe('adegan akhir', () => {
  it('kamera adegan ditelan tidak menembus pagar atau benda, di mana pun ayamnya', () => {
    let worst = 0;
    for (let x = -YARD.w + 1; x <= YARD.w - 1; x += 0.5) {
      for (let y = -YARD.h + 1; y <= YARD.h - 1; y += 0.5) {
        if (blocked(x, y) > 0) continue;
        const plan = planLoss({ x, y, dir: x * y });
        for (const [f, s] of LOSS_SPOTS) {
          const p = fromHen(plan, f, s);
          worst = Math.max(worst, blocked(p.x, p.z));
        }
      }
    }
    expect(worst).toBeLessThan(0.05);
  });

  it('babak daun direkam di tanah gundul yang lapang', () => {
    const plan = planLeaf();
    for (const [f, s] of LEAF_SPOTS) {
      const p = fromHen(plan, f, s);
      expect(blocked(p.x, p.z)).toBe(0);
      expect(grassy(p.x, p.z)).toBeLessThan(0.15);
    }
  });

  it('tempat pesta selalu lapang untuk kamera', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const at = planWin(new Simulation({ seed, day: 1, relaxed: false }));
      for (const az of [-0.5, 0, 0.5]) expect(blocked(at.x + Math.sin(az) * 3.2, at.z + Math.cos(az) * 3.2)).toBe(0);
    }
  });
});
