import type { FoodName } from '@ayam/game/protocol';

/** Nama, penjelasan satu baris, dan gambar tombol tiap skill. Aturannya di game/src/skills.ts. */
export const SKILL_CARDS: Record<FoodName, { name: string; about: string; icon: string }> = {
  rice: { name: 'Butir Biasa', about: 'diam, dikira beras biasa', icon: 'M3 9q9 9 18 0M6 13l-2 3M12 14v4M18 13l2 3' },
  bread: { name: 'Tebar Remah', about: 'lempar umpan buat ayam', icon: 'M3 17Q8 4 15 12M17 16h.01M21 14h.01M20 19h.01M15 19h.01' },
  corn: { name: 'Gelinding', about: 'meluncur kencang', icon: 'M21 12a5 5 0 1 1-10 0a5 5 0 1 1 10 0M3 8h5M2 12h5M3 16h5' },
  peanut: { name: 'Kulit Keras', about: 'tahan satu patukan', icon: 'M12 3l7 3v6q0 6-7 9q-7-3-7-9V6z' },
  seed: { name: 'Tinggal Kulit', about: 'ayam ngejar kulitmu', icon: 'M8 4q-7 8 0 16q7-8 0-16M16 8l5 4l-5 4' },
  popcorn: { name: 'Meletup', about: 'lompat jauh, tapi berisik', icon: 'M12 17V4M6 10l6-6l6 6M4 21h16' },
  chili: { name: 'Kepedesan', about: 'ayam di dekatmu kabur', icon: 'M12 3q6 5 6 11a6 6 0 0 1-12 0q0-3 2-5q1 2 2.500 2.500Q10 7 12 3z' },
  worm: { name: 'Nyusup', about: 'ngumpet di dalam tanah', icon: 'M12 3v11M7 9l5 5l5-5M3 20h18' },
};
