# The Last Grain

Game 3D di browser. Kamu makanan ayam di halaman belakang: beras, remah roti, atau jagung. Bertahan 75 detik sampai magrib, saat ayam masuk kandang.

```bash
npm install
npm run dev      # server pengembangan
npm test         # tes simulasi
npm run build    # hasil statis di dist/
```

| Aksi | Laptop | HP |
|---|---|---|
| Jalan | WASD atau panah | Geser di sisi kiri |
| Putar kamera | Geser mouse | Geser di sisi kanan |
| Lompat | Spasi | Tombol Lompat atau ketuk sisi kanan |
| Panggil teman | E | Tombol Panggil |

## Aturan

- **Ngumpet:** daun, tumpukan ranting, dan batok kelapa menutupimu dari pandangan. Batu, pohon, pot, ember, dan gembor menghalangi pandangan.
- **Menyamar:** diam di tengah remah yang berserakan, kecuali ayamnya sangat dekat.
- **Dikais:** ayam mengais tempat ngumpet sampai terlempar. Selama mengais dia tidak melihat, jadi itu saatnya pindah. Diam di satu tempat lebih dari 7 detik mengundang ayam terdekat.
- **Dikejar:** lingkaran merah menandai titik patukan, dibidik ke depan arah larimu. Belok untuk lolos.
- **Nyawa:** tiga. Kepatuk membuatmu terpental dan kebal 2,2 detik.
- **Suara:** ayam terdengar dari arahnya dan makin keras saat dekat. Nada naik berarti curiga, petokan keras berarti kamu ketahuan.
- **Teman:** lima, ikut setelah disentuh atau dipanggil. Ayam dalam jarak 8,5 satuan ikut mendengar panggilan.
- **Hari:** tiap menang, hari berikutnya ayamnya lebih banyak. Mulai hari kedua ada jago yang lebih cepat.

Jenis makanan hanya mengubah tampilan. Angka keseimbangan ada di `src/game/config.ts`, perilaku ayam di `src/game/hens.ts`, model 3D di `src/view/models.ts`.

[Rice-Simulator.md](Rice-Simulator.md) adalah rancangan awal dan tidak lagi menggambarkan game ini. Versi piring nasi sebelumnya disimpan di `arsip/pura-pura-nasi.tar.gz`.

## Alat bantu uji

| Parameter URL | Guna |
|---|---|
| `?seed=8` | Susunan halaman tetap |
| `?hari=3` | Mulai dari hari tertentu |
| `?debug` | Rekor tidak dicatat. `lastGrain.freeze(detik)` di console melompat ke detik itu lalu membekukan. `lastGrain.freeze()` melanjutkan. |
| `?debug&kebal` | Pemain tidak bisa kepatuk |
