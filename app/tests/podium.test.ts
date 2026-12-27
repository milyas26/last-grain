import { expect, it } from 'vitest';
import { describe as tell, heading, type Ranked } from '../src/view/podium';

const crew = (...places: number[]): Ranked[] => places.map((place, i) => ({ id: i + 1, name: `P${i + 1}`, food: 'rice', alive: place === 1, day: 2, time: 200 - place * 10, place }));

it('waktu juara tidak disebut, dan pemilik HP ditandai', () => {
  const text = tell(crew(1, 2, 3), 2);
  expect(text).toBe('Kartu podium. 1. P1. 2. P2 (kamu), 3 mnt 0 dtk. 3. P3, 2 mnt 50 dtk.');
});

it('hanya sampai juara tiga', () => {
  expect(heading(crew(1, 2, 3, 4))).toBe('P1 juara!');
  expect(tell(crew(1, 2, 3, 4), 4)).not.toContain('P4');
});
