const WINDOW_MS = 1500;
const SLOW_MS = 25;
/** Rata-rata di atas ini sudah patah-patah, jadi langsung turun tanpa menunggu jendela kedua. */
const AWFUL_MS = 40;
/** Jeda sepanjang ini berarti browser menahan frame, bukan perangkat yang lambat. */
const STALL_MS = 250;
/** Sekian jendela lancar baru boleh mencoba tingkat yang lebih bagus. */
const CALM = 8;
const DAY = 86_400_000;

export const LOWEST = 3;

/** Yang diingat antar kunjungan. `best` tingkat terbagus yang sanggup, berlaku tiga hari sejak `at`. */
export interface Gear {
  level: number;
  best: number;
  at: number;
}

/**
 * Tingkat 0 penuh, 1 lebih ringan untuk HP, 2 tanpa bayangan dan relief, 3 juga dibatasi 30 FPS.
 * Turun begitu lambat, dan hanya naik di awal ronde supaya tidak berubah di tengah permainan.
 */
export class Quality {
  level: number;
  readonly totals = { frames: 0, over50: 0 };
  private best: number;
  private readonly samples = new Float32Array(1024);
  private n = 0;
  private span = 0;
  private slowWindows = 0;
  private calmWindows = 0;

  constructor(phone = false, saved: Gear | null = null, now = 0) {
    this.level = saved?.level ?? (phone ? 1 : 0);
    // HP yang tadinya hemat daya atau kepanasan dapat kesempatan lagi.
    this.best = saved && now - saved.at < 3 * DAY ? saved.best : 0;
  }

  gear(now: number): Gear {
    return { level: this.level, best: this.best, at: now };
  }

  /** Kirim interval antarframe saat bermain. Mengembalikan true kalau tingkatnya turun. */
  sample(ms: number): boolean {
    this.totals.frames++;
    if (ms > 50) this.totals.over50++;
    if (ms > STALL_MS) {
      this.restart();
      return false;
    }
    if (this.n < this.samples.length) this.samples[this.n++] = ms;
    this.span += ms;
    if (this.span < WINDOW_MS) return false;
    const sorted = this.samples.subarray(0, this.n).sort();
    const mid = sorted[this.n >> 1];
    const p95 = sorted[Math.floor((this.n - 1) * 0.95)];
    this.n = this.span = 0;
    // Tingkat terendah memang 30 FPS, jadi ukuran lancarnya lain.
    if (p95 <= (this.level === LOWEST ? 38 : SLOW_MS)) {
      this.slowWindows = 0;
      this.calmWindows++;
      return false;
    }
    this.calmWindows = 0;
    if (this.level === LOWEST || (++this.slowWindows < 2 && mid <= AWFUL_MS)) return false;
    this.slowWindows = 0;
    this.best = ++this.level;
    return true;
  }

  /** Panggil di awal ronde. Mengembalikan true kalau tingkatnya naik. */
  rise(): boolean {
    if (this.calmWindows < CALM || this.level <= this.best) return false;
    this.calmWindows = 0;
    this.level--;
    return true;
  }

  /** Buang jendela berjalan, misalnya setelah jeda. */
  restart(): void {
    this.n = 0;
    this.span = 0;
    this.slowWindows = 0;
  }
}
