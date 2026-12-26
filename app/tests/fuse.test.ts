import * as THREE from 'three';
import { expect, it } from 'vitest';
import { fuse } from '../src/view/fuse';
import { std } from '../src/view/models';
import { bake } from '../src/view/places/bake';

const count = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;

it('menyatukan bentuk berindeks dan tidak berindeks, dengan letak dan warna aslinya', () => {
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), std(0xff0000));
  ball.position.x = 5;
  const comb = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1, 0), new THREE.Vector2(0, 1)]), { depth: 1 }), std(0x00ff00));
  const one = fuse([ball, comb], std(0xffffff));
  expect(count(one.geometry)).toBe(count(ball.geometry) + count(comb.geometry));
  one.geometry.computeBoundingBox();
  expect(one.geometry.boundingBox!.max.x).toBeCloseTo(6);
  const { color } = one.geometry.attributes;
  expect([color.getX(0), color.getY(0)]).toEqual([1, 0]);
  expect([color.getX(color.count - 1), color.getY(color.count - 1)]).toEqual([0, 1]);
});

it('latar yang digabung memakai ulang titik tanpa mengubah segitiganya', () => {
  const skin = { userData: { tile: 2 } };
  const root = new THREE.Group().add(
    new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), std(0xffffff, 1, skin)),
    new THREE.Mesh(new THREE.BoxGeometry(3, 1, 2), std(0xffffff, 1, skin)),
    new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), std(0xffffff, 1, skin)),
  );
  const before = root.children.reduce((n, o) => n + count((o as THREE.Mesh).geometry), 0);
  const [m] = bake(root).children as THREE.Mesh[];
  expect(count(m.geometry)).toBe(before);
  expect(m.geometry.attributes.position.count).toBeLessThan(before * 1.2);
});
