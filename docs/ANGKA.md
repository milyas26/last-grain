# Membaca angka pemain

Game mengirim hitungan ke dataset `ayam_hitung` di Cloudflare Workers Analytics Engine lewat `server/index.ts`. Tidak ada ID, cookie, alamat IP, atau jenis perangkat yang disimpan. Karena itu satu orang dengan dua perangkat terhitung dua.

| `blob1` | `blob2` | `double1` |
|---|---|---|
| `kunjungan`, paling banyak sekali per perangkat per hari | `langsung` atau `tautan` | Hari sejak kunjungan pertama. 0 berarti pemain baru |
| `semenit`, sudah bermain satu menit | | |
| `lama` | | Detik bermain |
| `mulai` | `harian`, `biasa`, `tantangan` | |
| `menang`, `kalah` | sama | Detik bertahan |
| `bagikan` | sama | |

Ronde dengan `?debug` dan server pengembangan tidak dihitung. Paket gratis menampung 100.000 permintaan dan 100.000 catatan per hari. Kalau habis, game tetap jalan, hanya hitungannya yang berhenti.

## Ringkasan per hari

```sql
SELECT
  toStartOfInterval(timestamp + INTERVAL '7' HOUR, INTERVAL '1' DAY) AS hari,
  sumIf(_sample_interval, blob1 = 'kunjungan') AS kunjungan,
  sumIf(_sample_interval, blob1 = 'kunjungan' AND double1 = 0) AS pemain_baru,
  sumIf(_sample_interval, blob1 = 'kunjungan' AND double1 = 1) AS balik_besoknya,
  sumIf(_sample_interval, blob1 = 'kunjungan' AND blob2 = 'tautan') AS dari_tautan,
  sumIf(_sample_interval, blob1 = 'semenit') AS main_semenit,
  sumIf(_sample_interval * double1, blob1 = 'lama') AS detik_main,
  sumIf(_sample_interval, blob1 = 'bagikan') AS dibagikan
FROM ayam_hitung
GROUP BY hari ORDER BY hari
```

- Main minimal satu menit: `main_semenit / kunjungan`. Patokan CrazyGames untuk game bagus: 80%.
- Balik besoknya: `balik_besoknya` hari ini dibagi `pemain_baru` kemarin. Patokan: 10 sampai 15%.
- Lama main rata-rata: `detik_main / kunjungan`. Patokan: 600 detik.

Jalankan lewat API dengan token berizin "Account Analytics: Read":

```bash
curl "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/analytics_engine/sql" -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -d "SELECT blob1, sum(_sample_interval) AS jumlah FROM ayam_hitung GROUP BY blob1"
```
