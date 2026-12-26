import { expect, it } from 'vitest';
import { Quality } from '../src/view/quality';

const feed = (q: Quality, ms: number, seconds: number) => {
  for (let t = 0; t < seconds * 1000; t += ms) q.sample(ms);
};
const DAY = 86_400_000;

it('turun setelah dua jendela lambat berturut-turut, dan tidak naik di tengah ronde', () => {
  const q = new Quality();
  feed(q, 16, 9);
  expect(q.level).toBe(0);
  feed(q, 32, 1.6);
  expect(q.level).toBe(0);
  feed(q, 32, 1.6);
  expect(q.level).toBe(1);
  feed(q, 16, 20);
  expect(q.level).toBe(1);
});

it('yang patah-patah langsung turun tanpa menunggu', () => {
  const q = new Quality();
  feed(q, 60, 1.6);
  expect(q.level).toBe(1);
});

it('frame yang ditahan browser tidak menurunkan kualitas', () => {
  const q = new Quality();
  feed(q, 1000, 60);
  expect(q.level).toBe(0);
});

it('HP mulai ringan, lalu naik di awal ronde kalau lancar', () => {
  const q = new Quality(true);
  expect(q.level).toBe(1);
  expect(q.rise()).toBe(false);
  feed(q, 16, 14);
  expect(q.rise()).toBe(true);
  expect(q.level).toBe(0);
});

it('tingkat yang pernah gagal tidak dicoba lagi sebelum tiga hari', () => {
  const q = new Quality(true);
  feed(q, 32, 3.4);
  expect(q.level).toBe(2);
  feed(q, 16, 20);
  expect(q.rise()).toBe(false);
  const soon = new Quality(true, q.gear(0), DAY);
  expect(soon.level).toBe(2);
  feed(soon, 16, 20);
  expect(soon.rise()).toBe(false);
  const later = new Quality(true, q.gear(0), 4 * DAY);
  feed(later, 16, 20);
  expect(later.rise()).toBe(true);
  expect(later.level).toBe(1);
});
