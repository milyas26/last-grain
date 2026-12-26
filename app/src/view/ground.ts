import { YARD } from '@ayam/game/config';
import type { PlaceName } from '@ayam/game/places';

/** 0 tanah gundul, 1 rumput. Bagian tengah gundul karena sering dikais. */
export function grassy(place: PlaceName, x: number, z: number): number {
  if (place === 'pantai' || place === 'pasar') return 0;
  const n = Math.sin(x * 0.7 + 1) * Math.cos(z * 0.8) + Math.sin(x * 0.33 - z * 0.45 + 2) * 0.9;
  const rim = Math.max(Math.abs(x) / YARD.w, Math.abs(z) / YARD.h);
  if (place === 'sawah') return Math.min(1, Math.max(0, (rim - 0.86) * 5 + n * 0.12));
  return Math.min(1, Math.max(0, 0.25 + n * 0.55 + (rim - 0.6) * 1.9));
}
