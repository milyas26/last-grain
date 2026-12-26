import { DT } from './config.ts';

/** Mengubah waktu frame yang tidak rata menjadi langkah simulasi tetap. */
export class FixedStepper {
  static readonly MAX_STEPS = 5;
  private left = 0;

  /** Mengembalikan sisa langkah 0..1 untuk interpolasi gambar. */
  advance(seconds: number, step: () => void): number {
    this.left += Math.max(0, seconds);
    let n = 0;
    while (this.left >= DT - 1e-9 && n < FixedStepper.MAX_STEPS) {
      step();
      this.left -= DT;
      n++;
    }
    if (this.left >= DT) this.left = 0;
    this.left = Math.max(0, this.left);
    return this.left / DT;
  }

  reset(): void {
    this.left = 0;
  }
}
