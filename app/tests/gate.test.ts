import { expect, test } from 'vitest';
import { Floor } from '../src/platform/gate';

const run = (f: Floor, seconds: number, mine: number, theirs: number, held = false) => {
  for (let t = 0; t < seconds; t += 0.02) f.step(0.02, mine, theirs * f.hear, held);
};

test('suara teman yang masuk lagi lewat mic tidak dikirim balik', () => {
  const f = new Floor();
  run(f, 1, 0.002, 0);
  for (let i = 0; i < 100; i++) {
    f.step(0.02, i > 5 ? 0.06 : 0.002, 0.1, false);
    expect(f.send).toBe(0);
  }
  // Gaung yang tersisa setelah teman berhenti.
  run(f, 0.3, 0.03, 0);
  expect(f.send).toBe(0);
});

test('bicara duluan tetap terkirim walau teman menyela, dan suara teman dipelankan', () => {
  const f = new Floor();
  run(f, 1, 0.002, 0);
  run(f, 0.1, 0.08, 0);
  run(f, 1, 0.08, 0.1);
  expect([f.send, f.hear < 0.3]).toEqual([1, true]);
  run(f, 0.7, 0.002, 0.1);
  expect([f.send, f.hear]).toEqual([0, 1]);
});

test('musik game yang bocor ke mic berhenti dikirim, suara orang di atasnya tetap terkirim', () => {
  const f = new Floor();
  run(f, 4, 0.012, 0);
  expect(f.send).toBe(0);
  run(f, 0.1, 0.09, 0);
  expect(f.send).toBe(1);
});

test('tombol yang ditahan selalu dapat giliran', () => {
  const f = new Floor();
  run(f, 1, 0.002, 0.1);
  run(f, 0.04, 0.002, 0.1, true);
  expect([f.owner, f.send]).toEqual(['me', 1]);
});
