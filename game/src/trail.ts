import type { Danger } from './simulation.ts';

/** Keadaan pemain di satu potong ronde. `none` berarti rondenya sudah selesai sebelum sampai situ. */
export type Mark = 'safe' | 'open' | 'chase' | 'hurt' | 'eaten' | 'none';
export const MARKS = 10;

/** Merangkum ronde jadi sepuluh potong untuk layar hasil dan teks bagikan. */
export class Trail {
  readonly marks: Mark[] = Array.from({ length: MARKS }, () => 'none');
  private hidden = 0;
  private seen = 0;
  private at = 0;

  /** `progress` 0 sampai 1 dari panjang ronde. */
  sample(progress: number, danger: Danger): void {
    const i = this.index(progress);
    if (i !== this.at) {
      this.at = i;
      this.hidden = this.seen = 0;
    }
    this.seen++;
    if (danger === 'hidden') this.hidden++;
    const now = this.marks[i];
    if (now === 'hurt' || now === 'chase') return;
    // Lewat tempat terbuka sebentar masih hijau. Yang dihitung lebih banyak ngumpet atau tidak.
    this.marks[i] = danger === 'chase' ? 'chase' : this.hidden * 2 >= this.seen ? 'safe' : 'open';
  }

  hit(progress: number, mark: 'hurt' | 'eaten'): void {
    this.marks[this.index(progress)] = mark;
  }

  private index(progress: number): number {
    return Math.min(MARKS - 1, Math.floor(progress * MARKS));
  }
}
