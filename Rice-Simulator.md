# The Last Grain — Rice Simulator

**Dokumen desain game dan spesifikasi teknis · MVP 1.0 · Browser HP dan laptop**

> Satu piring. Lima ratus butir nasi. Satu orang yang diajarin dari kecil supaya nasinya selalu habis.

Pemain mengendalikan sebutir nasi di piring nasi telur. Setiap suapan mengurangi kerumunan dan membuka ruang gerak, tapi juga menghilangkan tempat bersembunyi. Begitu tinggal satu butir, sendok berhenti. Suara kursi bergeser. Sebuah jari turun.

**Menang** jika berhasil menghindari tiga percobaan terakhir si jari. **Kalah** jika terangkat sendok atau tertangkap jari. Satu ronde penuh berlangsung sekitar 75 detik. Sekali tekan untuk mengulang.

## 1. Keputusan produk

| Keputusan | Alasan |
|---|---|
| Kamera tetap dari atas, ilustrasi 2D dengan bayangan dan animasi ketinggian | Seluruh piring terbaca di layar kecil. Pemain tak perlu mengatur kamera. |
| Satu arena, satu sendok, satu telur ceplok, satu jari | Uji dulu apakah satu piring cukup seru untuk langsung dimainkan ulang. |
| 499 butir latar dan satu pemain | Kerumunan bisa menyusut tanpa menyimulasikan 500 benda fisik. |
| Bergerak dan melompat | Dua ibu jari cukup. Pemain juga bisa menyelesaikan ronde dengan gerakan saja. |
| Satu nyawa, tanpa checkpoint | Gagal harus jelas penyebabnya dan cepat diulang. |
| Bahasa Indonesia, tanpa akun atau server permainan | Tautan langsung membuka layar main. Simpan rekor di perangkat. |

Angka waktu, ukuran, dan anggaran performa di bawah adalah nilai awal untuk prototipe. Validasi lewat playtest dan pengukuran perangkat fisik sebelum rilis.

## 2. Pengalaman satu ronde

### Lima belas detik pertama

1. Layar awal langsung memperlihatkan piring. Nasi pemain berkedip di bawah telur. Tombol **Main** memulai audio dan simulasi.
2. Detik 0–3. Tampilkan petunjuk sesuai input, misalnya “Geser buat gerak · Ketuk buat lompat”. Lingkaran putus-putus menunjukkan posisi awal. Waktu persiapan ini terpisah dari timer 75 detik.
3. Detik 3–6. Sendok pertama menyapu sisi jauh piring. Pemain yang diam di titik awal aman. Tampilkan jumlah nasi yang ikut terangkat.
4. Detik 6–12. Sendok mengarah ke kerumunan dekat pemain. Garis arsir menunjukkan lintasan sapuan. Telur menghalangi sendok, jadi sisi seberang telur aman.
5. Detik 12–15. Sendok membidik posisi pemain lalu mengunci arah. Pemain bisa bergerak menyamping atau melompat saat ujung sendok datang. Petunjuk menghilang setelah aksi berhasil.

### Jadwal setelah persiapan

| Waktu | Aksi | Nasi tersisa, termasuk pemain |
|---|---|---|
| 0–18 dtk | 6 sapuan, setiap 3 dtk, masing-masing mengangkat 50 butir | 500 → 200 |
| 18–38 dtk | 10 sapuan, setiap 2 dtk, masing-masing 15 butir | 200 → 50 |
| 38–54 dtk | 8 sapuan, setiap 2 dtk, masing-masing 5 butir | 50 → 10 |
| 54–63 dtk | 3 sapuan terarah, setiap 3 dtk, masing-masing 3 butir | 10 → 1 |
| 63–66 dtk | Sendok pergi. Teks “Kok masih ada satu?” Jari muncul dari tepi atas. | 1 |
| 66–75 dtk | Tiga tekanan jari, setiap 3 detik | 1 jika selamat |

Setiap slot memuat peringatan, serangan, lalu jeda. Jangan memulai dua serangan sekaligus. Setelah serangan terakhir, tampilkan tangan menyerah dan piring didorong menjauh. Waktu berhenti saat kalah atau ketika ronde selesai.

### Cara kerumunan memengaruhi permainan

Saat posisi pemain berada dalam jarak 60 unit dari sedikitnya 8 butir latar, sendok biasa membidik pusat kelompok terpadat. Di luar kerumunan, sendok membidik pemain. Tampilkan ikon mata tertutup saat tersamarkan. Sapuan tetap berbahaya jika melintas. Untuk tiga sapuan terakhir, selalu bidik pemain.

Hitung kepadatan satu kali saat memilih sasaran memakai grid 60 × 60 unit. Saat sendok terangkat, ambil kuota dari butir terdekat sepanjang lintasan, lalu dari tetangga terdekat jika kurang. Geser butir tambahan ke sendok selama 180 ms agar tidak tiba-tiba lenyap. Efek ini hanya berlaku pada nasi latar. Pemain hanya kalah jika hitbox benar-benar menyentuhnya.

## 3. Arena dan aturan gerak

Gunakan koordinat logis 1.000 × 1.000, pusat piring (500, 500), sumbu Y ke bawah. Skalakan seragam sesuai ruang yang tersedia. Jangan ubah ukuran arena saat orientasi layar berubah.

| Elemen | Spesifikasi awal |
|---|---|
| Piring | Radius bagian dalam 450. Batasi pusat pemain hingga radius 434. Tepi membelokkan gerakan, tanpa memantul atau terjebak. |
| Nasi pemain | Posisi awal (500, 775), ukuran gambar 44 × 60, hitbox lingkaran radius 16. Mata, alis, garis luar gelap, dan penanda segitiga. |
| Telur | Pusat (440, 425), radius tumbukan 125. Pemain meluncur mengikuti tepi. Telur tidak bisa dilompati. |
| Nasi latar | Sebar dengan seed di dalam piring, di luar telur. Tidak menghalangi pemain. Ukuran gambar sekitar 16 × 30. |
| Gerak | Kecepatan maksimum 420 unit/detik. Capai maksimum dalam 0,10 detik dan berhenti dalam 0,08 detik. Normalisasi diagonal. |
| Lompat | Durasi 0,48 detik, tinggi visual 70 unit. Kebal sendok dari detik 0,08 hingga 0,40. Jeda 1,2 detik dihitung sejak lepas landas. Arah tetap bisa diubah. |

Gunakan kurva tinggi 4 × 70 × t × (1 − t), dengan t progres lompat dari 0 sampai 1. Bayangan tetap di lantai untuk menandai posisi tumbukan. Simpan input lompat maksimal 100 ms sebelum cooldown selesai. Menahan tombol tidak mengulang lompat.

### Sendok

- Tentukan jalur lurus dari tepi menuju sasaran. Pilih jalur pembuka horizontal di y = 220. Untuk serangan berikutnya, rotasi arah masuk dan hindari arah identik tiga kali berturut-turut.
- Hentikan pusat sendok saat menyentuh telur yang radiusnya diperbesar sebesar radius sendok. Gambar arsir hanya sampai titik berhenti. Ini membuat posisi berlindung bergantung pada arah serangan.
- Radius kepala sendok 55 unit. Peringatan 1,1 detik di fase awal, lalu 0,95 / 0,80 / 0,75 detik. Kunci lintasan sejak awal peringatan. Sapuan berlangsung 0,70 detik. Sisa slot adalah jeda.
- Cek jarak pusat pemain ke segmen gerak kepala sendok pada tiap langkah simulasi. Batas sentuh 71 unit. Gagang dan animasi mengangkat makanan aman.
- Jika pemain diam di balik telur, ambil arah terbuka pada giliran berikutnya. Jangan mengubah lintasan yang sudah diumumkan.

### Jari

Setiap tekanan mengunci posisi pemain saat tanda lingkaran muncul. Radius bahaya 90 unit ditambah radius pemain 16. Peringatan berturut-turut 1,1 / 0,95 / 0,80 detik. Jari aktif selama 0,22 detik. Lompat tidak melindungi pemain. Tampilkan “Jari! Geser keluar lingkaran!” sebelum tekanan pertama. Jari bisa turun dari atas di kedua sisi telur.

**Aturan adil.** Pada konfigurasi tersulit, pemain dari diam di area terbuka bisa bergerak sekitar 315 unit dalam 0,8 detik. Uji juga posisi sempit dekat telur dan bibir piring. Sediakan setidaknya satu jalur aman sebelum menampilkan tanda bahaya. Jika buntu, pilih sasaran lain atau tambah waktu peringatan.

## 4. Kontrol dan antarmuka

| Aksi | HP | Laptop |
|---|---|---|
| Bergerak | Joystick mengambang di area kiri, radius 48 CSS px, zona mati 8 px | WASD atau tombol panah |
| Lompat | Tombol kanan 72 × 72 CSS px | Spasi |
| Jeda / lanjut | Tombol 48 × 48 di atas, lalu Lanjut | Esc atau tombol Jeda |
| Ulang setelah hasil | Main lagi | Enter atau klik |

**Portrait.** HUD di atas, piring di tengah, area kontrol di bawah piring. Pada lebar 360 px, sisakan margin horizontal 8 px dan prioritaskan diameter piring sekitar 310 px. Sembunyikan teks tambahan sebelum mengecilkan arena.

**Landscape.** Pakai tinggi yang tersedia untuk arena di tengah. Tempatkan kontrol di kedua sisi. Perhitungkan safe area dan perubahan tinggi toolbar browser. Di laptop, tampilkan petunjuk keyboard tanpa joystick sampai ada input sentuh.

**Input.** Gunakan Pointer Events dengan pointer ID terpisah untuk gerak dan lompat. Tangkap pointer saat mulai menggeser. Reset saat pointercancel, blur, atau pergantian orientasi. Batasi touch-action pada area bermain. Jeda otomatis saat tab tersembunyi atau layar berputar, lalu minta ketukan untuk lanjut. Kosongkan input lama.

**Keterbacaan.** Tampilkan penghitung “Nasi tersisa 200”, indikator lompat siap, tombol suara dan jeda. Hindari HUD menutupi piring. Tanda serangan memakai bentuk, arsir, dan bunyi. Sediakan opsi tanpa getaran layar, kontrol kidal, serta mode santai dengan peringatan 25% lebih panjang. Pertahankan durasi slot dan kurangi jeda. Pisahkan rekor mode santai.

## 5. Gaya visual, suara, dan humor

Piring enamel putih gading dengan dua garis hijau khas warung. Taplak kotak-kotak biru kusam, telur ceplok berpinggir renyah, sendok stainless yang memantulkan cahaya. Pakai bayangan pendek yang konsisten ke kanan bawah. Mata pemain selalu terlihat di atas kerumunan.

| Warna | Penggunaan |
|---|---|
| #173B36 | Garis luar dan teks |
| #F5EAD2 | Piring |
| #FFFFFF | Butir nasi |
| #F5AA24 | Kuning telur dan penanda pemain |
| #B93224 | Arsir serangan |
| #27695B | Tombol dan tepi piring |

Buat satu atlas berisi tiga variasi nasi latar, ekspresi pemain tenang/panik/lega, sendok, jari dan bayangan. Gambar piring, telur, dan meja sekali saat ukuran berubah. Animasi sendok memakai rotasi dan skala. Jari menekan lalu memipih. Batasi serpihan maksimal 12.

Audio pendek berupa denting sendok sebelum sapuan, gesekan keramik, bunyi lompat, ketukan jari, dan kursi bergeser. Aktifkan sesudah pemain menekan Main. Jika audio gagal dimuat, permainan tetap berjalan. Tidak perlu musik untuk MVP.

**Teks kontekstual**

- Suapan pertama — “50 teman berangkat duluan.”
- Sepuluh tersisa — “Sekarang kita bisa absen satu-satu.”
- Kalah oleh sendok — “Ikut suapan terakhir.” Jika masih banyak nasi, pakai “Belum sempat kenalan sama telurnya.”
- Kalah oleh jari — “Katanya tadi udah kenyang.”
- Menang — “Piring bersih. Hampir.”

Layar hasil menunjukkan waktu bertahan, penyebab kalah atau kemenangan, jumlah serangan yang dilewati, rekor lokal dan tombol Main lagi. Hitung serangan setelah fase aktif selesai. Hindari menghitung kegagalan sebagai keberhasilan.

## 6. Implementasi browser ringan

**Stack rekomendasi:** Vite, TypeScript strict, Canvas 2D untuk arena, HTML/CSS untuk menu dan HUD, Web Audio untuk efek. Build statis bisa di-host di Cloudflare Pages. Tidak perlu physics engine, backend, atau framework UI untuk satu layar ini.

| Modul | Tanggung jawab |
|---|---|
| game/config.ts | Ukuran, durasi, kuota, preset dan seed |
| game/simulation.ts | State ronde, waktu, urutan serangan, hasil |
| game/player.ts | Gerak, batas piring, telur dan lompat |
| game/attacks.ts | Pemilihan jalur, peringatan, hitbox dan tekanan jari |
| game/grains.ts | Posisi, kepadatan dan pengurangan kerumunan |
| platform/input.ts | Pemetaan keyboard dan multitouch ke aksi yang sama |
| platform/audio.ts dan storage.ts | Efek suara, pengaturan, rekor lokal berversi |
| view/renderer.ts | Layer statis, sprite, animasi, debug hitbox |
| view/ui.ts | Menu, kontrol, HUD dan fokus keyboard |

### Siklus simulasi

1. Muat aset inti → siap → persiapan → sapuan → transisi → jari → hasil. Jeda menyimpan fase sebelumnya. Ulang membuat state ronde baru tanpa memasang ulang listener.
2. Jalankan satu requestAnimationFrame. Gunakan langkah simulasi tetap 1/60 detik, maksimum 5 langkah per frame. Batasi delta dan buang akumulasi berlebih saat terjadi stall agar pemain tidak tiba-tiba mati.
3. Baca aksi, perbarui posisi, selesaikan batas arena, jalankan serangan, cek tumbukan, lalu terapkan hasil. Jika serangan terakhir mengenai pemain, kalah diproses sebelum menang.
4. Gambar satu kali per frame visual. HUD berubah hanya saat nilai yang ditampilkan berubah. Bekukan waktu saat jeda dan reset timestamp saat lanjut.
5. Simpan hanya pengaturan dan rekor lokal. Jika penyimpanan ditolak, gunakan memori sampai tab ditutup. Jangan blokir tombol Main.

### Anggaran dan degradasi visual

| Metrik | Target penerimaan awal |
|---|---|
| Unduhan awal tanpa cache | Maksimal 1 MB terkompresi termasuk aset dan audio awal |
| JavaScript awal | Maksimal 100 KB gzip |
| HP kelas menengah | Target 60 FPS, minimal 30 FPS stabil pada kualitas rendah |
| Laptop dengan GPU terintegrasi | Target 60 FPS pada layar 60 Hz |
| Waktu siap dimainkan | Maksimal 3 detik pada simulasi 5 Mbps, RTT 100 ms, tanpa cache |
| Ulang ronde | Maksimal 300 ms, tanpa request jaringan baru |
| Buffer gambar | Sisi terpanjang canvas arena maksimal 1.536 piksel fisik, DPR maksimal 1,5 |

Pisahkan layer meja dan piring, kerumunan, serta objek bergerak. Cache kerumunan di canvas terpisah dan gambar ulang hanya saat kuota berubah. Animasi nasi yang terangkat memakai sprite terpisah. Hindari filter blur, pembacaan piksel dan alokasi array per frame. Gunakan font sistem.

Jika waktu antarframe persentil ke-95 melebihi 25 ms selama dua jendela berturut-turut masing-masing 3 detik, turunkan DPR ke 1 dan matikan partikel. Jika masih lambat, batasi render ke 30 FPS. Pertahankan simulasi, jumlah nasi, tanda bahaya, dan aturan serangan. Jangan menaikkan kualitas otomatis di tengah ronde.

## 7. Urutan pengerjaan

| ID | Hasil kerja | Syarat selesai |
|---|---|---|
| R01 | Piring, nasi, telur dari bentuk sederhana | Arena muat di portrait dan landscape. Pemain tidak keluar batas atau masuk telur. |
| R02 | Kontrol HP dan laptop | Dua sentuhan bersamaan bisa bergerak dan melompat. Tidak ada gerak tersangkut saat jari dilepas. |
| R03 | Satu serangan sendok dan retry | Arsir sama dengan jalur aktual. Pemain bisa menghindar, terlindung telur, kalah dan mengulang. |
| R04 | Kerumunan dan fase | Dengan pemain kebal untuk pengujian, penghitung tepat mencapai 200, 50, 10, 1. |
| R05 | Final jari dan hasil | Lompat di tempat gagal. Menghindari tiga tekanan memberi satu kemenangan. |
| R06 | Visual, suara, aksesibilitas | Ronde dapat dipahami tanpa suara. Mode kidal dan santai berfungsi. |
| R07 | Profiling dan rilis statis | Catatan pengujian perangkat tersedia dan target performa terpenuhi atau ada daftar masalah terbuka. |

**Gerbang setelah R03.** Beri lima orang kesempatan main tanpa penjelasan. Target awal empat orang mengenali nasinya dan memahami arah sendok dalam dua percobaan. Kalau gagal, perbaiki penanda dan timing sebelum membuat aset final.

## 8. Pengujian sebelum rilis

| Skenario | Hasil yang harus terlihat |
|---|---|
| Seed sama, input direkam ulang, render 30 dan 60 FPS | Urutan target, posisi akhir dan hasil sama pada tick simulasi yang sama. |
| Lompat sebelum, di tengah dan setelah jendela kebal | Hanya kontak di dalam jendela kebal yang aman. |
| Sendok melewati satu diameter pemain dalam frame lambat | Cek segmen tetap mendeteksi benturan. |
| Jari menyentuh tepat di akhir ronde | Satu hasil kalah, tanpa layar menang sesudahnya. |
| Telepon masuk, pindah tab, atau rotasi saat diserang | Game dijeda, tidak ada lompatan waktu atau input tertinggal. |
| Audio dan penyimpanan diblokir | Masih bisa main sampai selesai dan mengulang. |
| Ulang 20 kali | Satu loop, jumlah listener tetap, memori setelah pembersihan tidak terus naik. |

**Matriks minimum.** Uji Chrome Android kelas menengah, Safari iPhone, Chrome atau Edge laptop Windows dengan grafis terintegrasi, dan Safari macOS. Cek viewport 360 × 640, 390 × 844, 640 × 360, serta 1366 × 768. Gunakan HP fisik untuk mengukur multitouch, panas dan frame time.

**Protokol performa.** Ukur tiga kali cold load, lalu main lima ronde beruntun per perangkat. Catat model, OS, browser, resolusi, DPR, total transfer, waktu siap, median dan p95 interval frame selama bermain, serta jumlah frame di atas 50 ms. Patokan awal p95 maksimal 35 ms di mode 30 FPS dan 20 ms di mode 60 FPS. Pisahkan waktu jeda dari sampel. Semua hasil masih menunggu build.

## 9. Setelah MVP

Pilih satu eksperimen tiap iterasi. Nasi Padang menambah arus kuah yang mendorong pemain. Nasi goreng memperpanjang jarak pengereman. Anak kos akhir bulan menambah satu sapuan setelah pemain mengira ronde berakhir, dengan peringatan yang jelas.

Tunda fisika per butir, kamera bebas, multiplayer, leaderboard online dan simulasi cairan. Tambah variasi kalau pemain sudah bisa membaca ancaman, mengerti alasan kalah, dan ingin mencoba lagi di piring yang sama.
