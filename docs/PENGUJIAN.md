# Catatan pengujian versi halaman belakang · 26 Desember 2026

## Sudah diuji

Tes otomatis (`npm test`, 81 tes) mencakup gerak, pandangan ayam, penyamaran, patukan, pengaisan, suara ayam, musik latar, teman, determinisme, keseimbangan, dan tantangan.

Ayam dibuat lebih galak setelah masukan pemain. Bot ngumpet dengan reaksi terlambat, menang dari 60 seed:

| Reaksi terlambat | Hari 1 sebelum | Hari 1 sekarang | Hari 2 sekarang | Hari 3 sekarang |
|---|---|---|---|---|
| Tidak ada | 60 | 60 | 60 | 60 |
| 0,25 detik | 60 | 60 | 57 | 56 |
| 0,4 detik | 42 | 29 | 20 | 13 |
| 0,55 detik | 50 | 32 | 13 | 10 |

Tabel diukur saat remah masih 900. Setelah dikurangi jadi 280, reaksi 0,4 detik menang 30, 22, dan 9 dari 60 di hari 1 sampai 3.

Bot tahu semua posisi, jadi angka ini hanya untuk membandingkan setelan, bukan ukuran kesulitan bagi orang. Bot yang diam di tempat tidak pernah menang.

Pemeriksaan di browser desktop (Chromium dalam aplikasi, macOS):

| Skenario | Hasil |
|---|---|
| Interval frame 12 detik, lima ayam, 1366x768 | Median 8,3 ms, p95 8,8 ms, paling lama 25 ms (layar 120 Hz), diukur dengan model ayam lama |
| Satu frame dengan model ayam berbulu, lima ayam, 1366x768 | Median 3,6 ms, p95 4,6 ms, 721 panggilan gambar. Mode kualitas rendah 2,6 ms |
| Dikais, dikejar, kepatuk, ditelan, menang | Tampil benar, tanpa galat console |
| Ukuran 360x640 dan 640x360 | Menu dan permainan muat |

Adegan akhir (ditelan 10,4 detik termasuk ayam joget, selamat 8 detik) dicek per babak di 1366x768 dan 360x640, termasuk tombol Lewati dan mulai ulang. Suaranya belum didengarkan orang.

Tayang di https://ayam.hubbit.city sejak 26 Desember 2026. Berkasnya sudah dibandingkan dan sama persis dengan build.

Tantangan harian, tautan teman, layar hasil, dan salin hasil di laptop dicek dengan `wrangler dev` di 360x640, 640x360, dan 1200x630. Bot ngumpet memenangkan 30 tantangan harian pertama.

Ronde bersama diukur dengan bot yang reaksinya telat 0,2 sampai 0,55 detik, 11 permainan per baris:

| Pemain | Tamat di hari (nilai tengah) | Lama | Lolos hari 1 | Yang kalah pertama menunggu |
|---|---|---|---|---|
| 2 | 4 | 5,3 menit | 91% | 3,4 menit |
| 4 | 5 | 6,7 menit | 77% | 5,7 menit |
| 7 | 5 | 6,6 menit | 79% | 5,8 menit |
| 10 | 5 | 6,6 menit | 85% | 5,7 menit |

Bot tahu semua posisi, jadi permainan orang kemungkinan lebih singkat.

Angka di atas diukur saat satu hari masih 75 detik. Sejak satu hari jadi 120 detik, ayam datang lebih bertahap, peluang ayam jalan ke arah pemain turun dari 0,55 ke 0,45, dan kebal setelah kepatuk naik dari 2,2 ke 3 detik. Bot ngumpet, menang dari 60 seed:

| Reaksi | Hari 1, 75 dtk | Hari 1, 120 dtk | Hari 2, 75 dtk | Hari 2, 120 dtk | Hari 3, 75 dtk | Hari 3, 120 dtk |
|---|---|---|---|---|---|---|
| 0,25 detik | 59 | 60 | 60 | 57 | 56 | 56 |
| 0,4 detik | 30 | 22 | 22 | 23 | 9 | 12 |
| 0,55 detik | 25 | 10 | 28 | 12 | 19 | 6 |

Ronde bersama sampai tinggal satu, nilai tengah 9 permainan: 3,4 menit untuk 2 pemain, 3,9 menit untuk 4, dan 5,7 menit untuk 10.

Dua ukuran di atas dibuat saat semua hari sama panjang. Sekarang hari pertama 60 detik dan tiap hari tambah 15 detik, dengan jadwal ayam yang disesuaikan. Bot ngumpet, menang dari 60 seed:

| Reaksi | Hari 1 | Hari 2 | Hari 3 | Hari 4 | Hari 5 | Hari 6 |
|---|---|---|---|---|---|---|
| 0,25 detik | 60 | 60 | 60 | 57 | 55 | 49 |
| 0,4 detik | 52 | 40 | 19 | 20 | 12 | 5 |
| 0,55 detik | 56 | 41 | 26 | 6 | 3 | 0 |
| 0,7 detik | 53 | 35 | 19 | 8 | 2 | 0 |

Ronde bersama sampai tinggal satu, nilai tengah 9 permainan: 2,3 menit untuk 2 pemain, 3,6 menit untuk 4, dan 5,1 menit untuk 10.

Empat tempat diukur dengan cara yang sama. Menang dari 60 seed di hari 1 sampai 5:

| Reaksi | Halaman | Sawah | Pantai | Pasar |
|---|---|---|---|---|
| 0,25 detik | 60 60 60 57 55 | 60 60 60 56 54 | 60 59 58 53 51 | 60 60 60 57 46 |
| 0,4 detik | 52 40 19 20 12 | 55 46 32 20 12 | 55 39 27 14 5 | 55 38 20 20 11 |
| 0,55 detik | 56 41 26 6 3 | 55 40 16 12 2 | 55 41 16 9 3 | 55 48 19 13 1 |

Panggilan gambar terbanyak saat main, 1280x720 dengan dua ayam: halaman 340, sawah 350, pantai 331, pasar 363. Segitiganya 426, 526, 436, dan 532 ribu. Versi satu peta sebelumnya 424 panggilan dan 499 ribu segitiga.

Remah lalu dikurangi lagi dari 280 jadi 95: lima tumpukan berisi 15, sisanya berserakan. Menyamar sekarang butuh 5 remah di sekitar, sebelumnya 8. Tempat menyamar menyusut dari 21,9 jadi 12,6 satuan luas. Menang dari 300 seed di hari 1 sampai 3, sebelum lalu sesudah, bot ngumpet dengan reaksi 0,4 detik: halaman 90 76 46% lalu 91 72 50%, pantai 90 70 47% lalu 89 69 43%. Yang diam di tempat tetap tidak pernah menang.

Mutu gambar punya empat tingkat (`app/src/view/quality.ts`): 0 penuh, 1 untuk HP (kerapatan piksel 1,15 dan bayangan 1024), 2 tanpa bayangan dan relief, 3 kerapatan 0,8 dan 30 FPS. HP mulai dari tingkat 1. Kalau patah-patah, tingkatnya turun dalam 1,5 sampai 3 detik, lalu diingat. Naiknya hanya di awal ronde. Waktu gambar di Chrome laptop, layar 412x915 dengan piksel dilipatgandakan supaya terukur, versi sebelumnya lalu tingkat 1, 2, 3: halaman 3,18 lalu 2,31, 2,05, 1,58 ms; pasar 4,63 lalu 2,33, 2,01, 1,66 ms. Belum diukur di HP asli.

Waktu buka diukur di Chrome laptop dengan prosesor diperlambat 6 kali, dua kali ulang. Layar sibuk total 4,8 dan 4,6 detik di versi sebelumnya, lalu 1,5 dan 1,6 detik setelah lagu diracik di worker dan program gambar disiapkan tanpa menahan sentuhan. Jeda terpanjang saat menekan main 83 ms, sama dengan sebelumnya. Kalau worker gagal, lagunya diracik di jalur utama seperti dulu.

Server diukur 42 detik di laptop, tiap ruangan berisi 10 bot yang tersambung lewat WebSocket:

| Ruangan | Bot | CPU (satu inti) | Memori | Data turun per HP | Jeda kabar p99 |
|---|---|---|---|---|---|
| 1 | 10 | 2,9% | 103 MB | 16,5 KB/dtk | 52 ms |
| 20 | 200 | 18,6% | 129 MB | 16,7 KB/dtk | 56 ms |

Belum diukur di VPS dan lewat jaringan HP.

Skill diukur dengan bot ngumpet yang memakai skillnya pada saat yang masuk akal. Menang dari 150 seed di hari 1 sampai 5 (halaman belakang):

| Karakter | Reaksi 0,4 detik | Reaksi 0,55 detik | Jumlah dari 1500 |
|---|---|---|---|
| Tanpa skill | 136 112 68 37 29 | 139 103 64 22 3 | 713 |
| Popcorn | 138 117 73 43 23 | 132 108 52 31 7 | 724 |
| Beras | 141 119 93 55 28 | 131 103 53 13 6 | 742 |
| Roti | 144 123 74 42 23 | 138 98 57 35 10 | 744 |
| Jagung | 139 120 80 51 34 | 143 115 76 29 13 | 800 |
| Kuaci | 143 118 71 51 28 | 147 127 76 45 8 | 814 |
| Kacang | 146 130 94 61 46 | 141 111 71 28 5 | 833 |
| Cabai | 150 128 93 60 29 | 148 122 80 45 10 | 865 |
| Ulat | 143 126 96 65 33 | 143 128 88 49 17 | 888 |

Ronde bersama dengan skill, nilai tengah 15 permainan: 2,3 menit untuk 2 pemain, 3,9 menit untuk 4, dan 5,5 menit untuk 10. Tanpa skill: 2,1, 3,6, dan 5,1 menit.

## Masih terbuka

- Suara antar pemain diuji antar tiga browser di laptop dengan mikrofon tiruan, termasuk lewat internet di situs asli. Mikrofon Safari diuji di simulator iPhone (iOS 17.2) dengan mic laptop: ketuk ikon mic selagi disiapkan, headphone mati lalu nyala, masuk ruangan kedua kali, selama main, dan pindah aplikasi. Perbaikan untuk iPhone belum dicoba di HP asli. Pengeras suara teman diukur di Chrome laptop: suara -29 dB jadi -13 dB dengan puncak -7 dB. Belum dicoba di HP Android asli, termasuk kemungkinan gema. Pengatur volume diukur di Chrome laptop dan Safari iOS 17.2 (simulator): 50% turun sekitar 6 dB, 200% naik 4 sampai 6 dB tanpa pecah, 0% sunyi. Jalur loudspeaker Android diuji di Chrome laptop yang menyamar jadi Android, dengan speaker yang sengaja dipantulkan ke mic: pantulannya terkirim balik paling keras -30 dB, sedangkan suara orang sekitar -7 dB. Saat dua orang bicara bersamaan, suara dari Android tetap sampai 93% dari waktu bicaranya, atau 79% kalau bicaranya pelan, dan suara teman tidak dipelankan. Peredamnya diuji juga dengan ruangan tiruan di `app/tests/echo.test.ts`: gema keras, tanpa gema, dan bicara bersamaan. Di Safari simulator, suara teman naik dari sekitar -18 ke -7,5 dB. Jalur yang benar-benar dipakai HP hanya bisa dipastikan di HP asli. Server suaranya di laptop: 104 MB saat kosong, 446 MB dengan 20 ruangan berisi 10 orang, tanpa paket hilang.
- Efek cahaya (lampu, tepi, bayangan halus) tidak menambah waktu gambar yang terukur di laptop. Di HP asli belum diukur.
- Bahan permukaan dari Blender dicek di browser laptop dan ukuran layar HP. Kelancaran dan lama unduhnya di HP asli belum diukur.
- Cuaca dicek di browser laptop dan ukuran layar HP. Kelancaran hujan dan salju di HP asli, juga bunyinya, belum dinilai.
- Skill baru dimainkan bot dan dicoba di emulasi layar HP. Seru dan adilnya di tangan orang, juga bunyinya, belum dinilai.
- Empat tempat dicek di browser laptop dan emulasi layar HP. Kelancarannya di HP asli belum diukur.
- Menu bagikan bawaan HP dan pratinjau tautan di WhatsApp. Berkas dan tag pratinjaunya sudah benar di situs, tapi belum dicoba di aplikasinya.
- Playtest orang: apakah tegang, adil, dan jelas tanpa dijelaskan.
- HP fisik, Safari, dan laptop dengan grafis terintegrasi.
- Delapan karakter dan pilihannya dicek di emulasi 360x640, 740x360, dan 725x262, juga di ruangan berisi 10 orang. Belum digeser dengan jari di HP asli.
- Musik latar baru dicek dari ukuran: nada, keras, dan sambungan ulangnya, termasuk lagu pesta magrib. Enak atau tidaknya belum dinilai telinga orang.
- Suara ayam memakai rekaman asli yang dipotong dari bentuk gelombangnya. Pilihan potongan dan keras pelannya belum dinilai telinga orang.

Pemasangan di layar utama dicoba di simulator iPhone 15 Pro (iOS 17.2): ikon, nama, dan layar penuh sampai tepi bawah benar. Jendela pasang di Android baru dicoba dengan kejadian tiruan, belum di HP asli.
