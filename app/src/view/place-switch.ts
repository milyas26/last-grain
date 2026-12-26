import { PLACE_CHOICES, type PlaceChoice, type PlaceName } from '@ayam/game/places';

const NAMES: Record<PlaceChoice, string> = { halaman: 'Halaman belakang', sawah: 'Sawah', pantai: 'Pantai', pasar: 'Pasar', acak: 'Acak tiap hari' };
/** Untuk di tengah kalimat. */
export const AT: Record<PlaceName, string> = { halaman: 'halaman', sawah: 'sawah', pantai: 'pantai', pasar: 'pasar' };

const arrow = (path: string) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="${path}" /></svg>`;

/** Baris pilihan tempat yang sama di beranda, ruang tunggu, dan papan juara. */
export class PlaceSwitch {
  private readonly rows = [...document.querySelectorAll<HTMLElement>('.places')];
  private now: PlaceChoice = 'halaman';

  constructor(pick: (place: PlaceChoice) => void) {
    for (const row of this.rows) {
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', 'Tempat main');
      const name = document.createElement('p');
      name.setAttribute('aria-live', 'polite');
      name.append('Main di ', document.createElement('strong'));
      const step = (by: number, label: string, path: string) => {
        const b = Object.assign(document.createElement('button'), { type: 'button', className: 'icon', innerHTML: arrow(path) });
        b.setAttribute('aria-label', label);
        b.addEventListener('click', () => pick(PLACE_CHOICES[(PLACE_CHOICES.indexOf(this.now) + by + PLACE_CHOICES.length) % PLACE_CHOICES.length]));
        return b;
      };
      row.append(step(-1, 'Tempat sebelumnya', 'M15 5l-7 7 7 7'), name, step(1, 'Tempat berikutnya', 'M9 5l7 7-7 7'));
    }
  }

  choose(place: PlaceChoice): void {
    this.now = place;
    for (const row of this.rows) row.querySelector('strong')!.textContent = NAMES[place];
  }

  /** Di main bareng hanya tuan rumah yang bisa mengganti. */
  lock(on: boolean): void {
    for (const row of this.rows) {
      row.classList.toggle('locked', on);
      for (const b of row.querySelectorAll('button')) b.hidden = on;
    }
  }
}
