import type { Call } from './voice';

/** Letak tiap ucapan di dalam ayam.mp3: mulai dan lama, dalam detik. */
export const CUTS: Record<Call, [start: number, length: number][]> = {
  cluck: [[0.15, 0.27], [0.57, 0.44], [1.16, 0.26], [1.57, 0.36], [2.08, 0.46], [2.69, 0.44]],
  croon: [[3.28, 0.58], [4.01, 0.56], [4.72, 0.61]],
  wonder: [[5.48, 0.39], [6.02, 0.47], [6.64, 0.57], [7.36, 1.35]],
  petok: [[8.86, 1.0], [10.01, 0.8], [10.96, 0.92]],
  angry: [[12.03, 1.08], [13.26, 0.97], [14.38, 0.61], [15.14, 1.27], [16.56, 1.29], [18.0, 1.05]],
  squawk: [[19.2, 0.94], [20.29, 1.15], [21.59, 1.36]],
  crow: [[23.1, 2.6]],
};

export const RECORDINGS = new URL('../assets/ayam.mp3', import.meta.url).href;
