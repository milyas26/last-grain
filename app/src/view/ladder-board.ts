import { BOARDS, spotOf, type BoardName, type Boards, type Placed, type Row } from '@ayam/game/ladder';
import { Refused, type Ladder } from '../platform/ladder';
import type { Store } from '../platform/storage';
import type { Picker } from './picker';

function reached(points: number): string {
  const { day, time } = spotOf(points);
  return time || day === 1 ? `hari ${day}, ${Math.floor(time / 10)} dtk` : `lolos hari ${day - 1}`;
}

/** Jendela papan peringkat, dan tombol tempatmu di layar hasil. */
export class LadderBoard {
  private readonly el = (id: string) => document.getElementById(id)!;
  private readonly dialog = this.el('ladder') as HTMLDialogElement;
  private readonly name = this.el('ladder-name') as HTMLInputElement;
  private readonly tabs = [...document.querySelectorAll<HTMLInputElement>('[name=ladder-tab]')];
  private boards: Boards | null = null;
  private turn = 0;

  constructor(
    private readonly ladder: Ladder,
    private readonly store: Store,
    private readonly picker: Picker,
  ) {
    for (const id of ['open-ladder', 'placed']) {
      this.el(id).addEventListener('click', () => this.open());
    }
    this.el('open-ladder').hidden = false;
    this.el('ladder-close').addEventListener('click', () => this.dialog.close());
    this.el('ladder-retry').addEventListener('click', () => void this.load());
    for (const tab of this.tabs) tab.addEventListener('change', () => this.draw());
    this.el('ladder-form').addEventListener('submit', (e) => {
      e.preventDefault();
      void this.sign();
    });
  }

  /** Tempat ronde ini di layar hasil. Null menyembunyikannya. */
  placed(p: Placed | null): void {
    const button = this.el('placed');
    button.hidden = !p;
    if (p) button.textContent = p.today ? `#${p.today} hari ini` : 'Masuk peringkat';
  }

  private open(): void {
    this.name.value = this.store.name;
    this.note('');
    this.dialog.showModal();
    // Di HP, papan ketik jangan langsung menutupi daftarnya.
    if (this.store.signed || matchMedia('(pointer: coarse)').matches) this.tabs.find((t) => t.checked)!.focus();
    else this.name.focus();
    void this.load();
  }

  private async load(): Promise<void> {
    const turn = ++this.turn;
    this.el('ladder-retry').hidden = true;
    if (!this.boards) this.state('Mengambil peringkat...');
    try {
      const boards = await this.ladder.boards();
      if (turn !== this.turn) return;
      this.boards = boards;
      this.draw();
    } catch {
      if (turn !== this.turn) return;
      this.boards = null;
      this.state('Peringkatnya gagal diambil. Cek internetmu.');
      this.el('ladder-retry').hidden = false;
    }
  }

  private async sign(): Promise<void> {
    const name = this.name.value.trim();
    if (!name) return this.note('Isi namanya dulu.');
    const save = this.el('ladder-save') as HTMLButtonElement;
    save.disabled = true;
    try {
      const placed = await this.ladder.sign(name);
      this.name.value = this.store.name;
      if (placed) this.placed(placed);
      await this.load();
      const listed = this.boards?.ever.mine;
      this.note(listed ? 'Tersimpan.' : 'Tersimpan. Main sekali buat masuk peringkat.');
    } catch (error) {
      this.note(error instanceof Refused ? 'Nama itu nggak bisa dipakai. Coba huruf biasa.' : 'Belum tersimpan. Cek internetmu, lalu coba lagi.');
    }
    save.disabled = false;
  }

  private draw(): void {
    if (!this.boards) return;
    const which = this.tabs.find((t) => t.checked)!.value as BoardName;
    const { top, mine } = this.boards[BOARDS.find((b) => b === which)!];
    this.state(top.length ? '' : which === 'today' ? 'Belum ada yang main hari ini. Jadi yang pertama!' : 'Masih kosong. Jadi yang pertama!');
    const list = this.el('ladder-list');
    list.replaceChildren(...top.map((r) => this.row(r)));
    if (mine && !top.some((r) => r.me)) {
      const row = this.row(mine);
      row.classList.add('apart');
      list.append(row);
    }
    list.scrollTop = 0;
  }

  private row(r: Row): HTMLElement {
    const li = document.createElement('li');
    li.value = r.place;
    li.classList.toggle('me', r.me);
    const place = Object.assign(document.createElement('span'), { textContent: `${r.place}.` });
    const name = Object.assign(document.createElement('b'), { textContent: r.name });
    li.append(place, this.picker.badge(r.food), name, Object.assign(document.createElement('small'), { textContent: reached(r.points) }));
    return li;
  }

  private state(text: string): void {
    this.el('ladder-state').textContent = text;
    this.el('ladder-list').hidden = !!text;
  }

  private note(text: string): void {
    this.el('ladder-note').textContent = text;
  }
}
