const WINDOW_MS = 3000;
const SLOW_MS = 25;
/** Jeda sepanjang ini berarti browser menahan frame, bukan perangkat yang lambat. */
const STALL_MS = 250;

/** Tingkat 0 penuh, 1 tanpa partikel dan DPR 1, 2 juga dibatasi 30 FPS. Hanya turun. */
export class Quality {
  level = 0;
  readonly totals = { frames: 0, over50: 0 };
  private readonly samples = new Float32Array(1024);
  private n = 0;
  private span = 0;
  private slowWindows = 0;

  /** Kirim interval antarframe saat bermain. Mengembalikan true kalau tingkat berubah. */
  sample(ms: number): boolean {
    this.totals.frames++;
    if (ms > 50) this.totals.over50++;
    if (this.level >= 2) return false;
    if (ms > STALL_MS) {
      this.restart();
      return false;
    }
    if (this.n < this.samples.length) this.samples[this.n++] = ms;
    this.span += ms;
    if (this.span < WINDOW_MS) return false;
    const slow = this.p95() > SLOW_MS;
    this.restart();
    this.slowWindows = slow ? this.slowWindows + 1 : 0;
    if (this.slowWindows < 2) return false;
    this.slowWindows = 0;
    this.level++;
    return true;
  }

  /** Buang jendela berjalan, misalnya setelah jeda. */
  restart(): void {
    this.n = 0;
    this.span = 0;
  }

  private p95(): number {
    const sorted = this.samples.subarray(0, this.n).sort();
    return sorted[Math.floor((this.n - 1) * 0.95)];
  }
}
