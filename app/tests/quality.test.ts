import { expect, it } from 'vitest';
import { Quality } from '../src/view/quality';

const feed = (q: Quality, ms: number, seconds: number) => {
  for (let t = 0; t < seconds * 1000; t += ms) q.sample(ms);
};

it('turun setelah dua jendela lambat berturut-turut, dan tidak naik lagi', () => {
  const q = new Quality();
  feed(q, 16, 9);
  expect(q.level).toBe(0);
  feed(q, 40, 3.2);
  expect(q.level).toBe(0);
  feed(q, 40, 3.2);
  expect(q.level).toBe(1);
  feed(q, 16, 20);
  expect(q.level).toBe(1);
});

it('frame yang ditahan browser tidak menurunkan kualitas', () => {
  const q = new Quality();
  feed(q, 1000, 60);
  expect(q.level).toBe(0);
});
