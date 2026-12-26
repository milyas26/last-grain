import { expect, it } from 'vitest';
import { wayFor } from '../src/platform/install';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const PIXEL = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const way = (ua: string, more = {}) => wayFor({ ua, touchPoints: 5, prompt: false, installed: false, ...more });

it('memilih cara pasang sesuai browsernya', () => {
  expect(way(IPHONE)).toBe('ios');
  expect(way(IPHONE.replace('Version/18.5', 'Version/26.1'))).toBe('ios-menu');
  expect(way(IPHONE.replace('Version/18.5', 'CriOS/140.0.0.0'))).toBe('ios-side');
  expect(way(MAC)).toBe('ios-side');
  expect(way(PIXEL)).toBe('android');
  expect(way(PIXEL, { prompt: true })).toBe('prompt');
  expect(way(`${IPHONE} Instagram 350.0`)).toBe('inapp');
  expect(way(PIXEL.replace('Pixel 8)', 'Pixel 8; wv)'))).toBe('inapp');
});

it('tidak menawarkan kalau sudah terpasang atau di laptop yang tidak bisa', () => {
  expect(way(IPHONE, { installed: true })).toBeNull();
  expect(way(PIXEL, { installed: true, prompt: true })).toBeNull();
  expect(way(MAC, { touchPoints: 0 })).toBeNull();
  expect(way(MAC, { touchPoints: 0, prompt: true })).toBe('prompt');
});
