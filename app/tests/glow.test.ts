import * as THREE from 'three';
import { PLACES, PLACE_NAMES } from '@ayam/game/places';
import { expect, it } from 'vitest';
import { halo, halos, Soles } from '../src/view/glow';

it('pendar dikumpulkan jadi satu benda memakai letaknya di dunia', () => {
  const root = new THREE.Group();
  const lamp = new THREE.Group();
  lamp.position.set(3, 1, 0);
  lamp.add(halo(0, 2, 0, 1.5));
  root.add(lamp, halo(0, 0.05, 4, 3, true));
  const { geometry } = halos(root)!;
  expect([...geometry.attributes.spot.array]).toEqual([3, 3, 0, 1.5, 0, expect.closeTo(0.05), 4, 3]);
  expect([...geometry.attributes.lies.array]).toEqual([0, 1]);
  expect(halos(new THREE.Group())).toBeNull();
});

it('bayangan halus tidak melewati jatahnya dan yang tembus tidak digambar', () => {
  const soles = new Soles(2);
  soles.begin();
  soles.put(0, 0, 1, 1, 0, 0);
  for (let i = 0; i < 5; i++) soles.put(i, 0, 1, 1, 0, 0.5);
  soles.end();
  expect(soles.mesh.count).toBe(2);
});

it('jatah bayangan cukup untuk semua benda, tempat ngumpet, dan pemain di tiap peta', () => {
  for (const name of PLACE_NAMES) {
    const { solids, covers } = PLACES[name];
    expect(solids.length + covers.leaf + covers.twigs + covers.shell + 10 + 6).toBeLessThanOrEqual(64);
  }
});
