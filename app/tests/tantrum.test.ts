import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CREW, HZ } from '@ayam/game/config';
import { PLACE_NAMES, PLACES } from '@ayam/game/places';
import type { HenPose } from '../src/view/chicken';
import { blocked, type Shot, SUNSET, winShot, WON } from '../src/view/cinema';
import { DOOR, fury, SLAM, swing } from '../src/view/tantrum';

const pose = (): HenPose => ({ head: new Vector3(), down: 0, look: 0, speed: 0, kick: false, angry: 0, snap: 8, gape: 0, dance: null });
const each = (from: number, to: number, run: (t: number) => void) => { for (let t = from; t < to; t += 0.02) run(t); };

describe.each(PLACE_NAMES)('adegan magrib di %s', (name) => {
  const place = PLACES[name];

  it('ayam dan kamera tidak menembus benda', () => {
    const shot: Shot = { eye: new Vector3(), look: new Vector3(), fov: 0 };
    each(0, WON.door, (t) => {
      const hen = fury(t, place.coop.x, pose());
      expect(blocked(place, hen.x, hen.z, 0.7), `ayam di detik ${t}`).toBe(0);
    });
    for (const narrow of [true, false]) each(0, WON.peek, (t) => {
      winShot(t, { x: 0, z: 0 }, place.coop.x, 0, narrow, shot);
      expect(blocked(place, shot.eye.x, shot.eye.z, 0.3), `kamera di detik ${t}`).toBe(0);
    });
  });

  it('kepalanya keluar dari pintu, lalu badannya sudah masuk sebelum pintunya menutup', () => {
    const p = pose();
    const glare = fury(WON.door + 0.8, place.coop.x, p);
    expect(glare.x).toBe(place.coop.x);
    expect(glare.z + p.head.z).toBeGreaterThan(DOOR.z + 1);
    const gone = fury(WON.door + SLAM, place.coop.x, p);
    expect(gone.z + p.head.z + 0.5).toBeLessThan(DOOR.z);
  });
});

it('paruhnya berhenti dekat pemain tapi tidak pernah menyentuh', () => {
  let near = Infinity;
  each(0, WON.rage, (t) => {
    const p = pose();
    const hen = fury(t, 0, p);
    const tip = [hen.x + p.head.z + Math.cos(p.down * 1.35) * 0.93, p.head.y - Math.sin(p.down * 1.35) * 0.93];
    near = Math.min(near, Math.hypot(tip[0] - SUNSET.x, tip[1] - 0.45));
  });
  expect(near).toBeGreaterThan(0.15);
  expect(near).toBeLessThan(0.7);
});

it('pintunya terbuka, terbanting, lalu diam', () => {
  expect(swing(WON.door + 1)).toBeGreaterThan(1.5);
  expect(swing(WON.door + SLAM)).toBeCloseTo(0, 5);
  expect(swing(WON.peek)).toBeLessThan(0.03);
});

it('istirahat main bareng cukup untuk adegannya dan hitung mundur 5 detik', () => {
  expect(CREW.rest / HZ - WON.party).toBeGreaterThanOrEqual(5);
});
