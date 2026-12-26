import type { Food } from '@ayam/game/friends';
import { pointsOf, type Boards, type Placed } from '@ayam/game/ladder';
import type { Store } from './storage';

const PATIENCE = 8000;
/** Kegagalan yang pasti terulang, misalnya nama yang isinya spasi saja. */
export class Refused extends Error {}

interface Run {
  ticket: string;
  day: number;
  time: number;
  food: Food;
}

/** Papan peringkat di server. Kalau tidak tersambung, permainannya tetap jalan tanpa peringkat. */
export class Ladder {
  /** Bukti lolos untuk hari berikutnya. */
  private pass: string | null = null;
  private ticket: Promise<string | null> = Promise.resolve(null);
  private sending: Promise<unknown> = Promise.resolve();
  /** Hasil terbaik yang belum tercatat karena pemainnya belum memakai nama. */
  private held: Run | null = null;

  constructor(
    private readonly url: string,
    private readonly store: Store,
  ) {}

  /** Dipanggil saat ronde dimulai, supaya server tahu jam mulainya. */
  begin(day: number): void {
    // Bukti lolos dari hari sebelumnya mungkin masih di jalan.
    this.ticket = this.sending.then(async () => {
      const { ticket } = await this.post<{ ticket: string }>('/mulai', { day, ...(day > 1 && this.pass && { pass: this.pass }) });
      return ticket;
    }).catch(() => null);
  }

  /** Null kalau ronde ini tidak ikut peringkat. */
  async finish(day: number, time: number, food: Food): Promise<Placed | null> {
    const sending = this.ticket.then(async (ticket) => {
      if (!ticket) return null;
      const run = { ticket, day, time, food };
      const placed = await this.send(run, this.store.signed ? this.store.name : '');
      if (placed.pass) this.pass = placed.pass;
      if (!this.store.signed && (!this.held || pointsOf(day, time) > pointsOf(this.held.day, this.held.time))) this.held = run;
      return placed;
    }).catch(() => null);
    this.sending = sending;
    return sending;
  }

  /** Pakai nama ini mulai sekarang, dan catat hasil yang menunggu. */
  async sign(name: string): Promise<Placed | null> {
    const { name: clean } = await this.post<{ name: string }>('/nama', { name });
    this.store.sign(clean);
    if (!this.held) return null;
    const placed = await this.send(this.held, clean);
    this.held = null;
    return placed;
  }

  boards(): Promise<Boards> {
    return this.post<Boards>('/papan', {});
  }

  private send({ ticket, time, food }: Run, name: string): Promise<Placed> {
    return this.post<Placed>('', { ticket, time, food, name });
  }

  private async post<T>(path: string, body: object): Promise<T> {
    const r = await fetch(this.url + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: this.store.key, ...body }),
      signal: AbortSignal.timeout(PATIENCE),
    });
    if (!r.ok) throw r.status === 400 ? new Refused() : new Error(`Peringkat menjawab ${r.status}`);
    return (await r.json()) as T;
  }
}
