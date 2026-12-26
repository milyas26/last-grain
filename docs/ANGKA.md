# Penghitung pemain

Game sudah siap mengirim hitungan, tapi **mati** sampai alamat servernya diisi saat build:

```bash
VITE_HITUNG_URL=https://contoh.com/hitung npm run deploy:app
```

Tidak ada ID atau cookie yang dikirim, jadi satu orang dengan dua perangkat terhitung dua. Server tetap bisa melihat alamat IP pengirim. Jangan disimpan, karena Pengaturan game berjanji tidak mencatat siapa pemainnya.

## Kiriman

`POST` ke alamat itu saat tab ditutup atau disembunyikan, lewat `navigator.sendBeacon`. Isinya JSON, tapi `Content-Type`-nya `text/plain`, jadi server perlu memanggil `JSON.parse` sendiri. Balasannya tidak dibaca game, jadi tidak perlu CORS. Balas saja `204`.

```json
[["kunjungan", "tautan", 0], ["mulai", "harian", 0], ["kalah", "harian", 31], ["lama", "", 42]]
```

Tiap catatan berisi nama, label, dan angka:

| Nama | Label | Angka |
|---|---|---|
| `kunjungan`, paling banyak sekali per perangkat per hari | `langsung` atau `tautan` | Hari sejak kunjungan pertama. 0 berarti pemain baru |
| `semenit`, sudah bermain satu menit | kosong | 0 |
| `lama` | kosong | Detik bermain sejak kiriman terakhir |
| `mulai` | `harian`, `biasa`, `tantangan` | 0 |
| `menang`, `kalah` | sama | Detik bertahan |
| `bagikan` | sama | 0 |

Siapa pun bisa mengirim ke alamat ini, jadi server perlu menolak nama atau label di luar tabel, membatasi ukuran kiriman (4 KB cukup), membatasi jumlah permintaan per IP, dan mencatat waktunya sendiri.

## Angka yang dilihat

- Main minimal satu menit: jumlah `semenit` dibagi `kunjungan`. Patokan CrazyGames untuk game bagus: 80%.
- Balik besoknya: `kunjungan` berangka 1 hari ini dibagi `kunjungan` berangka 0 kemarin. Patokan: 10 sampai 15%.
- Lama main rata-rata: total angka `lama` dibagi `kunjungan`. Patokan: 600 detik.
