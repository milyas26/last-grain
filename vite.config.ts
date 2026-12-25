import { defineConfig } from 'vite';

export default defineConfig({
  // base relatif supaya hasil build bisa ditaruh di subfolder mana pun.
  base: './',
  // three.js sendiri sekitar 600 KB sebelum dikompresi.
  build: { chunkSizeWarningLimit: 700 },
});
