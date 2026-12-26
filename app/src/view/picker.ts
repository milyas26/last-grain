import type { Food } from '@ayam/game/friends';
import { FOODS } from '@ayam/game/protocol';
import { SKILL_CARDS } from './skills';
import type { portraits } from './portraits';

export const NAMES: Record<Food, string> = { rice: 'Beras', bread: 'Roti', corn: 'Jagung', peanut: 'Kacang', seed: 'Kuaci', popcorn: 'Popcorn', chili: 'Cabai', worm: 'Ulat' };

/** Baris pilihan karakter yang sama di beranda dan ruang tunggu. */
export class Picker {
  private readonly rows = [...document.querySelectorAll<HTMLElement>('.foods')];
  private shots: ReturnType<typeof portraits> | null = null;

  constructor(pick: (food: Food) => void) {
    this.rows.forEach((row, i) => {
      const strip = document.createElement('div');
      strip.setAttribute('role', 'radiogroup');
      strip.setAttribute('aria-label', 'Pilih karaktermu');
      for (const food of FOODS) {
        const label = document.createElement('label');
        const input = Object.assign(document.createElement('input'), { type: 'radio', name: `food-${i}`, value: food });
        input.setAttribute('aria-label', `${NAMES[food]}. Skill ${SKILL_CARDS[food].name}: ${SKILL_CARDS[food].about}`);
        const card = document.createElement('span');
        card.append(Object.assign(document.createElement('img'), { alt: '', width: 96, height: 52, draggable: false }));
        label.title = NAMES[food];
        label.append(input, card);
        strip.append(label);
      }
      const chosen = document.createElement('p');
      chosen.setAttribute('aria-hidden', 'true');
      chosen.append(document.createElement('strong'), ' · Skill: ', document.createElement('em'), document.createElement('small'));
      row.append(chosen, strip);
      row.addEventListener('change', (e) => {
        const food = (e.target as HTMLInputElement).value as Food;
        pick(food);
        this.choose(food);
      });
    });
  }

  /** Potretnya datang belakangan supaya beranda tidak menunggu. */
  dress(shots: ReturnType<typeof portraits>): void {
    this.shots = shots;
    for (const row of this.rows) for (const label of row.querySelectorAll('label')) label.querySelector('img')!.src = shots.lying[label.querySelector('input')!.value as Food];
  }

  /** Gambar kecil di sebelah nama pemain. */
  badge(food: Food): HTMLElement {
    const img = Object.assign(document.createElement('img'), { alt: NAMES[food], width: 37, height: 20 });
    if (this.shots) img.src = this.shots.lying[food];
    return img;
  }

  /** Satu nyawa di daftar pemain. */
  life(food: Food): HTMLElement {
    const img = Object.assign(document.createElement('img'), { alt: '', width: 9, height: 17 });
    if (this.shots) img.src = this.shots.standing[food];
    return img;
  }

  /** Tandai yang terpilih dan geser barisnya supaya kelihatan. Barisnya harus sedang tampil. */
  choose(food: Food): void {
    for (const row of this.rows) {
      row.querySelector('strong')!.textContent = NAMES[food];
      row.querySelector('em')!.textContent = SKILL_CARDS[food].name;
      row.querySelector('small')!.textContent = SKILL_CARDS[food].about;
      const strip = row.lastElementChild!;
      for (const input of row.querySelectorAll('input')) {
        input.checked = input.value === food;
        if (!input.checked) continue;
        const { offsetLeft, offsetWidth } = input.parentElement!;
        strip.scrollLeft = offsetLeft - (strip.clientWidth - offsetWidth) / 2;
      }
    }
  }
}
