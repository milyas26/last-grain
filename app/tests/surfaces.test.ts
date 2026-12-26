import * as THREE from 'three';
import { expect, it } from 'vitest';
import { fit } from '../src/view/surfaces';

const span = (geo: THREE.BufferGeometry, axis: 'getX' | 'getY') => {
  const uv = geo.attributes.uv;
  const all = Array.from({ length: uv.count }, (_, i) => uv[axis](i));
  return Math.max(...all) - Math.min(...all);
};

it('papan panjang mengulang tekstur sesuai panjangnya, dan serat rebah menukar arahnya', () => {
  const up = new THREE.BoxGeometry(1, 4, 1).toNonIndexed();
  fit(up, 2, false);
  expect(span(up, 'getX')).toBeCloseTo(0.5);
  expect(span(up, 'getY')).toBeCloseTo(2);
  const flat = new THREE.BoxGeometry(1, 4, 1).toNonIndexed();
  fit(flat, 2, true);
  expect(span(flat, 'getX')).toBeCloseTo(2);
  expect(span(flat, 'getY')).toBeCloseTo(0.5);
});

it('di batang bulat jumlah ulangannya bulat, supaya sambungannya tidak putus', () => {
  const trunk = new THREE.CylinderGeometry(1, 1, 7, 18, 6).toNonIndexed();
  fit(trunk, 2.2, false);
  const around = span(trunk, 'getX');
  expect(around).toBeGreaterThan(1);
  expect(around).toBeCloseTo(Math.round(around), 5);
});

it('tiap bahan lengkap tiga gambar: warna, relief, dan kekasaran', () => {
  const files = Object.keys(import.meta.glob('../src/assets/bahan/*.webp')).map((f) => f.split('/').pop()!);
  const names = new Set(files.map((f) => f.slice(0, -7)));
  expect(names.size).toBeGreaterThan(0);
  for (const n of names) for (const k of ['w', 'n', 'k']) expect(files, n).toContain(`${n}-${k}.webp`);
});
