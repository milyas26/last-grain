import { YARD } from '@ayam/game/config';

/** 0 tanah gundul, 1 rumput. Tengah halaman gundul karena sering dikais. */
export function grassy(x: number, z: number): number {
  const n = Math.sin(x * 0.7 + 1) * Math.cos(z * 0.8) + Math.sin(x * 0.33 - z * 0.45 + 2) * 0.9;
  const rim = Math.max(Math.abs(x) / YARD.w, Math.abs(z) / YARD.h);
  return Math.min(1, Math.max(0, 0.25 + n * 0.55 + (rim - 0.6) * 1.9));
}
