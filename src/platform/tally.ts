/** Penghitung anonim: jumlah kunjungan dan ronde, tanpa ID, tanpa cookie. Isinya dijelaskan di docs/ANGKA.md. */
const KEY = 'last-grain-kunjungan';
const day = () => Math.floor((Date.now() + 7 * 3_600_000) / 86_400_000);

export type Kind = 'harian' | 'biasa' | 'tantangan';
type Entry = [name: string, label: string, value: number];

export class Tally {
  private queue: Entry[] = [];
  private active = 0;
  private sent = 0;
  private minute = false;

  /** Tanpa alamat server, tidak ada yang dihitung atau dikirim. */
  constructor(private readonly url: string | undefined) {
    if (!url) return;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.flush();
    });
    addEventListener('pagehide', () => this.flush());
  }

  /** Umur kunjungan dihitung di perangkat ini, jadi server cukup menerima "hari ke-1", bukan siapa orangnya. */
  visit(viaLink: boolean): void {
    if (!this.url) return;
    const today = day();
    let first = today;
    try {
      const [a, b] = (localStorage.getItem(KEY) ?? '').split(',').map(Number);
      if (a > 0 && a <= today) first = a;
      if (b === today) {
        // Kunjungan hari ini sudah dihitung, jadi menitnya juga tidak dihitung lagi.
        this.minute = true;
        return;
      }
      localStorage.setItem(KEY, `${first},${today}`);
    } catch {
      // Penyimpanan ditolak: dihitung sebagai kunjungan pertama.
    }
    this.add('kunjungan', viaLink ? 'tautan' : 'langsung', today - first);
  }

  add(name: string, label: string, value = 0): void {
    if (this.url && this.queue.length < 40) this.queue.push([name, label, value]);
  }

  /** Dipanggil selama ronde berjalan. */
  play(dt: number): void {
    this.active += dt;
    if (this.active >= 60 && !this.minute) {
      this.minute = true;
      this.add('semenit', '');
    }
  }

  private flush(): void {
    const fresh = Math.round(this.active - this.sent);
    if (fresh > 0) {
      this.add('lama', '', fresh);
      this.sent += fresh;
    }
    if (!this.url || !this.queue.length) return;
    navigator.sendBeacon(this.url, JSON.stringify(this.queue));
    this.queue = [];
  }
}
