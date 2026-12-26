import { tune, TUNES } from './tunes';

// Meracik semua lagu butuh beberapa detik di HP lambat, jadi dikerjakan di luar jalur gambar dan sentuhan.
for (const name of TUNES) {
  const tape = tune(name);
  self.postMessage({ name, tape }, { transfer: [tape.buffer] });
}
self.close();
