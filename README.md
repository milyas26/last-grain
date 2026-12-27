# Awas Ayam!

Game 3D di browser. Kamu makanan ayam: beras, roti, jagung, kacang, kuaci, popcorn, cabai, atau ulat. Bertahan sampai magrib di halaman belakang, sawah, pantai, atau pasar, saat ayam masuk kandang. Hari pertama 60 detik, tiap hari berikutnya tambah 15 detik.

| Folder | Isi |
|---|---|
| `app/` | Game di browser. Berkas statis di Cloudflare |
| `api/` | Server multiplayer (Fastify dan WebSocket). Ruangan disimpan di memori |
| `game/` | Aturan game yang dipakai `app` dan `api`, tanpa DOM atau Three.js |

Perlu Node 24. Semua perintah dijalankan dari folder ini.

```bash
npm install
npm run dev         # game
npm run dev:api     # server di http://127.0.0.1:3000
npm test            # periksa tipe dan semua tes
npm run build       # hasil statis di app/dist/
npm run deploy:app  # tes, build, lalu tayang di https://ayam.hubbit.city
```

Kode di `game/` dan `api/` dijalankan Node langsung tanpa build, jadi impornya memakai akhiran `.ts` dan tidak boleh memakai enum atau parameter properties.

| Aksi | Laptop | HP |
|---|---|---|
| Jalan | WASD atau panah | Geser di sisi kiri |
| Putar kamera | Geser mouse | Geser di sisi kanan |
| Lompat | Spasi | Tombol Lompat atau ketuk sisi kanan |
| Panggil teman | E | Tombol Panggil |

## Aturan

- **Ngumpet:** daun, tumpukan ranting, dan batok kelapa menutupimu dari pandangan. Batu, pohon, dan benda besar lain menghalangi pandangan. Bentuknya berbeda di tiap tempat.
- **Menyamar:** diam di tengah remah yang berserakan, kecuali ayamnya sangat dekat.
- **Dikais:** ayam mengais tempat ngumpet sampai terlempar. Selama mengais dia tidak melihat, jadi itu saatnya pindah. Diam di satu tempat lebih dari 7 detik mengundang ayam terdekat.
- **Dikejar:** lingkaran merah menandai titik patukan, dibidik ke depan arah larimu. Belok untuk lolos.
- **Nyawa:** tiga. Kepatuk membuatmu terpental dan kebal 2,2 detik.
- **Suara:** ayam terdengar dari arahnya dan makin keras saat dekat. Nada naik berarti curiga, petokan keras berarti kamu ketahuan, dan "pok pok petok" berulang berarti ayamnya marah dan memburumu.
- **Teman:** lima, ikut setelah disentuh atau dipanggil. Ayam dalam jarak 8,5 satuan ikut mendengar panggilan.
- **Hari:** tiap menang, hari berikutnya ayamnya lebih banyak dan lebih galak: larinya lebih kencang, pandangannya lebih jauh, lebih cepat curiga, patukannya lebih singkat ancang-ancangnya, lebih sering mendatangimu dan mengais tempat ngumpet, dan lebih lama mencari. Paling galak sekitar hari kesepuluh. Mulai hari kedua ada jago yang lebih cepat. Angkanya di `TEMPER`, `game/src/config.ts`.

## Kamera

Selama main kameranya dari atas miring dan selalu di dalam pagar. Kalau di belakang pemain ada pagar, kandang, atau benda, kameranya mendekat dan naik sampai melihat dari atas (`app/src/view/vantage.ts`), jadi tidak ada yang dibuat tembus pandang. Di bawah pohon dan payung kameranya turun ke bawah tajuk. Benda baru yang tinggi perlu ditambahkan ke `TALL` atau `CROWN` di berkas itu. Kalau ayam menutupi pemain, penanda oranyenya tetap kelihatan.

## Ukuran aset

Besar ayam dan tempat ngumpet diatur `SIZE` di `game/src/config.ts`, benda keras oleh `SOLID_SIZE` di `game/src/places.ts`, rumput dan hiasan tanah oleh `LOW` di `app/src/view/places/kit.ts`, dan butirnya oleh `SMALL` di `app/src/view/models.ts`. Jangkauan patuk dan tabrakan ikut berubah, jadi jalankan `npx vitest run game` setelah menggantinya.

## Tulisan di layar

Selama main hanya ada satu strip tipis: detik sampai magrib, nyawa, dan teman yang ikut (di main bareng teman diganti daftar pemain). Stripnya kuning di 15 detik terakhir. Pil status muncul saat ngumpet, mulai dicurigai, atau dikejar. Petunjuk cara main dan peringatan pertama tampil dua kali saja per perangkat, penjelasan skill sekali per karakter, dihitung `Store.teach`. Daftar tombol laptop pindah ke layar jeda.

## Aturan ronde bersama

Dimainkan lewat tombol "Main bareng". `Match` di `game/src/match.ts` memegang permainan penuh, `Simulation` memegang satu hari.

- Satu sampai sepuluh pemain. Tiap hari berakhir saat magrib, istirahat 13 detik (adegan magrib, pesta, lalu hitung mundur), lalu halaman baru dengan nyawa penuh. Tulisan "Hari 1 lolos!", hitung mundur, dan "Memasuki hari ke-2" sama dengan main sendiri.
- Yang ditelan jadi penonton sampai selesai. Begitu tinggal satu yang hidup, permainan tamat dan dia dirayakan sebagai juara. Urutannya dari lamanya bertahan.
- Ayam mengejar yang paling mencolok, dan berpaling ke pemain lain yang jauh lebih dekat. Satu patukan hanya mengenai satu pemain.
- Ayam bertambah tiap hari sampai delapan. Kecepatan, kewaspadaan, dan patukannya naik 20% per hari sampai 2,5 kali. Sifat lainnya sama dengan main sendiri. Angkanya ada di `CREW` dan `TEMPER`, `game/src/config.ts`.

## Server multiplayer

HP menyambung ke `/main` lewat WebSocket. Bentuk pesannya ada di `game/src/protocol.ts`, dan `game/src/mirror.ts` mengubah kabar server menjadi halaman yang bisa digambar.

- HP hanya mengirim tombol. Server menghitung 60 langkah per detik dan mengirim posisi 20 kali per detik.
- Kode ruangan lima huruf, paling banyak sepuluh orang. Tuan rumah yang memulai, minimal dua orang.
- Yang terputus ditahan tempatnya 20 detik. Lewat dari itu dihitung kalah.
- Yang masuk di tengah permainan menonton dulu, lalu ikut di permainan berikutnya.
- Server yang dimulai ulang menghapus semua ruangan.

| Variabel | Guna | Bawaan |
|---|---|---|
| `HOST`, `PORT` | Alamat server | `127.0.0.1`, `3000` |
| `ORIGINS` | Situs yang boleh menyambung, dipisah koma | `https://ayam.hubbit.city`. Localhost selalu boleh |
| `TRUST_PROXY` | Isi `1` hanya kalau server ada di belakang Caddy dan tidak bisa dibuka langsung | mati |
| `MAX_ROOMS` | Jumlah ruangan sekaligus. Kalau penuh, ruangan baru ditolak | `200`, di VPS `20` |

### Memasang di VPS

```bash
VPS=ubuntu@alamat-vps npm run deploy:api
```

Perintah ini menjalankan tes, mengirim file server ke `~/projects/ayam-api`, lalu membangun ulang kontainernya (`api/compose.yaml`). Ruangan yang sedang main akan terputus.

Kontainernya tidak membuka port. Caddy yang sudah ada di VPS menjangkaunya lewat jaringan Docker `charlottenim_default` (bisa diganti dengan `PROXY_NETWORK`), dengan blok ini di Caddyfile:

```
api-ayam.hubbit.city {
	reverse_proxy ayam-api:3000 {
		trusted_proxies <daftar alamat dari cloudflare.com/ips>
	}
}
```

`trusted_proxies` membuat server melihat alamat asli pemain walaupun lewat proxy Cloudflare. Tanpa itu, batas sambungan per alamat bisa menolak pemain yang tidak salah.

### Mencoba di laptop

Jalankan `npm run dev:api` dan `npm run dev` di dua terminal, lalu buka game di dua jendela browser. Untuk mengisi ruangan dengan teman bot:

```bash
npm run bots -- KODE 4
```

Tombol "Main bareng" hanya muncul kalau alamat server diketahui: otomatis saat pengembangan, dan dari `VITE_SERVER_URL` di `app/.env.production` saat build. `game/src/replica.ts` mengatur gerakannya di HP: butir sendiri langsung mengikuti tombol, yang lain diputar sekitar 0,1 detik terlambat supaya mulus. Alur layarnya ada di `app/src/party.ts`.

## Suara antar pemain

Pemain di satu ruangan bisa saling bicara, dari ruang tunggu sampai papan juara, lewat [LiveKit](https://livekit.io), server suara yang berjalan terpisah dari server game. Tombolnya hanya muncul kalau server game diberi `VOICE_URL`, `VOICE_KEY`, dan `VOICE_SECRET`.

- HP meminta izin lewat pesan `voice`, dan server game membalas dengan izin dua menit untuk mikrofon saja (`api/src/voice.ts`).
- Mikrofon mati sampai tombolnya ditahan, atau ikon mic diketuk supaya nyala terus. Pindah aplikasi mematikannya. Ikon headphone berhenti menerima suara dan membisukan mikrofon. Mikrofon diminta sekali per ruangan dan baru dilepas saat keluar: di Safari iPhone, permintaan kedua atau penggantian di tengah ruangan membuatnya mengirim sunyi. Di laptop: M untuk mic, N untuk suara teman. Paling banyak tiga orang bicara bersamaan, dijaga di HP (`app/src/platform/talk.ts`).
- Di ruang tunggu, ketuk nama pemain untuk membisukannya di HP sendiri.
- Yang sudah ditelan tetap bisa bicara selama menonton.
- Suara teman dijernihkan dan dikeraskan dengan pembatas supaya tidak pecah (`app/src/platform/louder.ts`).
- Supaya keluar dari loudspeaker, mic di Android diminta tanpa peredam gema bawaan. Kalau diminta, Chrome memindahkan semua suara ke jalur telepon yang pelan dan mendem. Gantinya peredam gema sendiri di `app/src/platform/echo.ts`, yang membuang suara teman dan suara game dari rekaman mic, jadi semua orang bisa bicara bersamaan. Kalau peredamnya gagal dimuat, mic dikirim apa adanya. Di iPhone peredamnya harus tetap menyala, karena tanpa itu suaranya keluar dari speaker telinga.
- Suara dikirim paling besar 32 kbps per orang yang bicara, dan berhenti saat diam.
- Volume "Suara teman" dan "Musik dan suasana" bisa diatur 0 sampai 200% di Pengaturan, dari beranda, jeda, ruang tunggu, atau jendela yang muncul saat menekan jeda di main bareng.
- Musik, hujan, dan angin turun jadi setengah selama mic atau suara teman menyala, dan seperlima saat ada yang bicara. Ayam pemburu tetap penuh.

Mencoba di laptop, sekali saja membangun LiveKit (perlu Go):

```bash
git clone --depth 1 --branch v1.14.1 https://github.com/livekit/livekit.git /tmp/livekit
(cd /tmp/livekit && go build -o "$OLDPWD/.suara/livekit-server" ./cmd/server)
```

Lalu `npm run dev:suara` sebagai ganti `npm run dev:api`. Pengaturannya di `api/suara/laptop.yaml` dan hanya membuka port di laptop sendiri.

Memasang di VPS, sekali saja:

1. Buka port UDP `7882` dan TCP `7881` di firewall Tencent.
2. `VPS=ubuntu@alamat-vps npm run deploy:suara`. Kuncinya dibuat di VPS dan disimpan di sana.
3. Di Caddyfile, taruh ini di dalam blok `api-ayam.hubbit.city`, sebelum `reverse_proxy`, lalu muat ulang Caddy:

```
	handle /rtc* {
		reverse_proxy ayam-suara:7880
	}
```

4. `VPS=ubuntu@alamat-vps npm run deploy:api`, supaya server game membaca kuncinya.

Mematikannya: hapus `~/projects/ayam-api/.suara.env`, jalankan langkah 4, lalu `sudo docker compose down` di `~/projects/ayam-suara`.

## Pasang di layar utama

`app/public/manifest.webmanifest` membuat gamenya bisa dipasang dan terbuka tanpa bilah browser. Tombolnya ada di Pengaturan, dan beranda di HP menyarankannya sampai ditutup (diam tujuh hari). Kalau browser punya jendela pasang sendiri, itu yang dibuka. Kalau tidak, seperti di iPhone, muncul petunjuk langkahnya. Logikanya di `app/src/platform/install.ts`. Game tetap butuh internet setelah dipasang.

## Tantangan dan bagikan

- **Harian:** dibuka dari Pengaturan di beranda. Semua orang dapat tempat dan ayam yang sama, berganti tengah malam WIB. Boleh diulang, yang dicatat hasil terbaik. Selalu memakai ayam biasa, setara hari 2.
- **Tautan teman:** `?lawan=h12-523-2` berarti tantangan nomor 12, bertahan 52,3 detik, 2 teman selamat. Ronde biasa memakai bentuk `s<seed>.<hari>-…`. Skor di tautan bisa dikarang, jadi jangan dipakai untuk papan peringkat.
- **Umami:** kunjungan dicatat di `analytics.bikin.site`, dipasang di `app/index.html`. Hanya aktif di `ayam.hubbit.city`, dan kode ruangan di alamat tidak ikut terkirim. Supaya kunjunganmu sendiri tidak dihitung, jalankan `localStorage.setItem('umami.disabled', 1)` di console.
- **Penghitung ronde sendiri:** mati sampai `VITE_HITUNG_URL` diisi. Format kirimannya ada di [docs/ANGKA.md](docs/ANGKA.md).

Layar hasil menampilkan satu kartu: foto adegan akhirnya, lama bertahan (hari yang dilewati dan detik di hari terakhir, misalnya "5 hari 77 detik"), jejak ronde, dan alamat ayam.hubbit.city. "Bagikan" membuka menu bagikan HP berisi gambar itu (1080x1350) dan teksnya. Di laptop gambarnya diunduh dan teksnya disalin. "Simpan" hanya mengunduh gambarnya. Di iPhone tombol itu membuka menu bagikan berisi gambar saja, supaya bisa disimpan ke Foto. Di layar kartunya muncul seperti polaroid miring dengan bunyi cekrek, sedangkan gambar yang dibagikan tetap lurus. Kartunya digambar di `app/src/view/card.ts`, fotonya diambil `View.photo`. Main bareng berakhir dengan kartu podium di semua HP (`app/src/view/podium.ts`): tiga teratas berdiri di podium. Peringkat empat ke bawah diberi tahu di tulisan atas kartu. Waktu juaranya tidak ditulis karena dia masih bertahan saat permainan selesai. Nama pemilik HP disorot kuning dengan tanda "Kamu". Pemain yang memuat ulang halaman setelah tamat melihat daftar urutan biasa.

Aturan ronde dan tautan ada di `game/src/challenge.ts`, jejak kotak di `game/src/trail.ts`, teks bagikan di `app/src/platform/share.ts`. Gambar pratinjau tautan (1200x630) ada di `app/public/pratinjau.jpg`. Kalau diganti, naikkan `?v=` di `app/index.html` supaya media sosial tidak memakai yang lama.

Jenis makanan hanya mengubah tampilan. Angka keseimbangan ada di `game/src/config.ts`, perilaku ayam di `game/src/hens.ts`, model ayam di `app/src/view/chicken.ts`, model lainnya di `app/src/view/models.ts`. Adegan akhir ronde: kamera dan waktunya di `app/src/view/cinema.ts`, suara dan teksnya di `app/src/platform/score.ts`.

[Rice-Simulator.md](Rice-Simulator.md) adalah rancangan awal dan tidak lagi menggambarkan game ini. Versi piring nasi sebelumnya disimpan di `arsip/pura-pura-nasi.tar.gz`.

## Alat bantu uji

| Parameter URL | Guna |
|---|---|
| `?seed=8` | Susunan halaman tetap |
| `?hari=3` | Mulai dari hari tertentu |
| `?debug` | Rekor tidak dicatat. `lastGrain.freeze(detik)` di console melompat ke detik itu lalu membekukan. `lastGrain.freeze()` melanjutkan. |
| `?debug&kebal` | Pemain tidak bisa kepatuk |

## Karakter

Daftarnya `FOODS` di `game/src/protocol.ts`, bentuk badannya di `app/src/view/models.ts`, dan namanya di `app/src/view/picker.ts`. Semua karakter seukuran dan bergerak sama, bedanya di skill. Di ruang tunggu, pergantian dikirim lewat pesan `wear`. Karakter baru perlu server dan situs ditayangkan bersama, server lebih dulu.

### Skill

Tiap karakter punya satu skill, dipakai lewat tombol bergambar atau Q, lalu terisi lagi. Angkanya di `game/src/skills.ts`, nama dan gambarnya di `app/src/view/skills.ts`.

| Karakter | Skill | Efek | Isi ulang |
|---|---|---|---|
| Beras | Butir Biasa | Tidak dikenali ayam 5 detik, batal kalau bergerak | 16 dtk |
| Roti | Tebar Remah | Umpan 8 detik untuk ayam yang tidak sedang mengejar | 15 dtk |
| Jagung | Gelinding | Meluncur 1 detik, susah belok | 15 dtk |
| Kacang | Kulit Keras | Menahan satu patukan dalam 2 detik | 25 dtk |
| Kuaci | Tinggal Kulit | Satu ayam mengejar kulitnya, larinya lebih kencang 1,5 detik | 20 dtk |
| Popcorn | Meletup | Terbang 0,9 detik di atas jangkauan paruh, mendaratnya mengundang ayam | 16 dtk |
| Cabai | Kepedesan | Ayam pertama yang dekat dalam 1,2 detik kabur | 30 dtk |
| Ulat | Nyusup | Di dalam tanah 2 detik, jalannya pelan | 25 dtk |

Gerakan skill dihitung di `stepPlayer`, jadi HP dan server menghitung hal yang sama. Akibatnya ke ayam hanya dihitung server (`perform` di `simulation.ts`). Tautan tantangan menyebut karakter penantang dengan satu huruf di ujungnya, dan tautan lama tetap terbaca. Perubahan skill perlu server ditayangkan lebih dulu, baru situsnya.

## Tempat

| Tempat | Ngumpet di | Benda besar | Pintu ayam |
|---|---|---|---|
| Halaman belakang | daun kering, ranting, batok kelapa | pohon, pot, batu, gembor, ember | kanan |
| Sawah | daun pisang, jerami, caping | gulungan jerami, orang-orangan sawah, karung, gentong, lesung | kiri |
| Pantai | daun ketapang, rumput laut, kerang | pohon kelapa, perahu, payung, bola, istana pasir | kanan jauh |
| Pasar | daun pisang dan kol, kangkung, koran | peti buah, karung, semangka, drum, jeriken, gentong | kiri jauh |

Ukuran lapangan dan jumlah tempat ngumpet sama di semua tempat, jadi rekornya digabung. "Acak tiap hari" berkeliling keempatnya dulu sebelum mengulang.

- Letak benda ada di `game/src/places.ts`, gambarnya di `app/src/view/places/`. Benda diam digabung oleh `bake.ts` supaya ringan di HP. Hiasan bersama dan yang bergerak (awan, binatang kecil, bendera, ombak) ada di `decor.ts`, dan diam kalau HP memakai mode kurangi gerakan.
- Hiasan di dalam lapangan harus rata dengan tanah atau sangat kecil. Yang besar ditaruh di luar batas main (`YARD`), supaya tidak terlihat seperti tempat ngumpet.
- Di beranda pilihannya disimpan. Di main bareng hanya tuan rumah yang memilih, di ruang tunggu atau di papan juara, lewat pesan `place`.
- Tantangan harian berganti tempat tiap hari. Tautan teman menyimpan tempatnya sebagai satu huruf setelah hari (`w` sawah, `b` pantai, `m` pasar). Tanpa huruf berarti halaman belakang, jadi tautan lama tetap berlaku.
- Tempat baru perlu server dan situs ditayangkan bersama, server lebih dulu. Bagian tengah kiri harus lapang, karena adegan magrib direkam di sana. `app/tests/cinema.test.ts` memeriksanya.

## Lanjut ke hari berikutnya

Saat magrib ada adegan 6 detik: patukan terakhir ayam tertahan bunyi bedug, ayamnya mengamuk, lalu mengancam dari kandang dan membanting pintunya. Gerak ayamnya di `app/src/view/tantrum.ts`, kamera dan detik tiap babaknya di `WON` dalam `app/src/view/cinema.ts`. Di main sendiri bisa dilewati. Kalau adegannya dipanjangkan, `CREW.rest` ikut ditambah supaya hitung mundur main bareng tetap kebagian waktu.

Di main sendiri, setelah selamat sampai magrib di tengah layar muncul "Hari 1 lolos!" dan hitung mundur 10 detik tanpa papan, di atas pestanya. Lalu hari berikutnya mulai sendiri, dibuka tulisan "Memasuki hari ke-2" selama 2 detik. Tidak ada kartu dan tombol di situ. Kartunya baru muncul setelah dimakan. Hitungannya berhenti selama membuka jendela lain. Tantangan harian dan kiriman teman tidak punya hari berikutnya, jadi langsung menampilkan kartu.

## Kalimat acak

Omongan butir, adegan akhir, judul hasil, dan kabar pemain ada di `app/src/view/lines.ts`, termasuk yang khusus tiap karakter. Batas panjangnya diperiksa di `app/tests/lines.test.ts`. Peringatan penting, tombol, dan pesan error sengaja tetap.

## Bahan permukaan

Tanah, pasir, lumpur, paving, kayu, papan, kulit pohon, batu, daun, goni, kulit roti, dan kulit kacang dibuat di Blender oleh `app/art/bahan.py`. Tiap permukaan dibentuk sebagai relief 3D, lalu dipanggang jadi tiga gambar di `app/src/assets/bahan`: warna, relief, dan kekasaran. Semuanya buatan sendiri, tidak ada tekstur unduhan. Untuk membuat ulang (Blender 5.3):

```bash
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P app/art/bahan.py -- tanah batu
```

Tanpa nama, semua bahan dibuat ulang. `app/src/view/surfaces.ts` memasangnya ke benda dan menyamakan besar teksturnya. Gambar baru diunduh saat petanya dibuka, sekitar 1 MB per peta, dan permukaannya polos kalau unduhannya gagal.

## Cahaya

`app/src/view/glow.ts` berisi empat efek ringan tanpa proses satu layar penuh:

- cahaya di tepi karakter dan ayam (`edge`),
- pendar lampu dan cahayanya di tanah (`halo`), menyala menjelang magrib dan sebagian saat mendung,
- bayangan halus di bawah benda (`Soles`), dipertebal di HP lambat yang bayangan mataharinya dimatikan,
- daun tembus cahaya, untuk bahan bertanda `thin` atau bertekstur daun (di `weather.ts`).

## Cuaca

Tiap hari cuacanya diacak: cerah, mendung, hujan, atau salju, dan bisa berganti di tengah hari. Hujan dan salju selalu didahului mendung. Aturannya di `app/src/view/forecast.ts` dan hanya bergantung pada seed ronde, jadi semua pemain main bareng melihat cuaca yang sama tanpa data tambahan dari server. Cuaca hanya tampilan dan suara, tidak mengubah gerak pemain atau ayam.

`app/src/view/weather.ts` menggambar butirannya di kartu grafis dan membuat tanah basah atau bersalju. Di HP yang lambat atau kalau pemain meminta sedikit gerak, butirannya dikurangi. Bunyinya di `app/src/platform/ambience.ts`, teredam saat pemain ngumpet. Untuk mencoba satu cuaca: `?debug&cuaca=hujan` (atau `cerah`, `mendung`, `salju`).

## Musik latar

Musiknya dihitung saat halaman dibuka oleh `app/src/platform/tunes.ts`, jadi tidak ada berkas musik dan tidak ada lisensi yang perlu dicantumkan. `app/src/platform/music.ts` memilih lagu sesuai layar, menambah lapisan tegang saat dikejar, dan memunculkan suara ayam di beranda dan ruang tunggu. Saat pemain ditelan, kendang dan terompetnya makin rapat lalu meletus jadi lagu joget bertema "pok pok pok petok", dan ayamnya joget mengikuti ketukannya (`app/src/view/dance.ts`). Saat selamat sampai magrib atau jadi juara, lagunya pesta berterompet dan lompatannya mendarat di ketukan. Musik bisa dimatikan sendiri di Pengaturan.

## Rekaman suara ayam

`app/src/assets/ayam.mp3` berisi potongan dari rekaman ini. Letak potongannya ada di `app/src/platform/recordings.ts`. Kalau berkasnya gagal dimuat, game memakai suara sintetis dari `app/src/platform/voice.ts`.

| Rekaman | Perekam | Lisensi |
|---|---|---|
| [Chicken clucking](https://freesound.org/people/Breviceps/sounds/456803/) | Breviceps | CC0 |
| [chicken sound - clucking](https://freesound.org/people/chanyatenn/sounds/424076/) | chanyatenn | CC0 |
| [Chicken Single Alarm Call](https://freesound.org/people/Rudmer_Rotteveel/sounds/316920/) | Rudmer_Rotteveel | CC0 |
| [Chicken Alarm Call full](https://freesound.org/people/Rudmer_Rotteveel/sounds/316921/) | Rudmer_Rotteveel | CC0 |
| [Chicken Growl - Guttural](https://freesound.org/people/Henlord/sounds/413825/) | Henlord | CC0 |
| [Chicken Scream - Harsh](https://freesound.org/people/Henlord/sounds/413824/), [Soft](https://freesound.org/people/Henlord/sounds/413823/), [Roar](https://freesound.org/people/Henlord/sounds/413826/) | Henlord | CC0 |
| [Medium rooster crowing](https://commons.wikimedia.org/wiki/File:Medium_rooster_crowing.ogg) | alys | Domain publik |
