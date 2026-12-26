import { before, CREW, HZ } from './config.ts';
import { placeOf, type PlaceChoice } from './places.ts';
import type { Action } from './player.ts';
import type { FoodName } from './protocol.ts';
import { Simulation } from './simulation.ts';

/** day: bermain. rest: sudah magrib, menunggu hari berikutnya. over: tinggal satu, atau tidak ada lagi. */
export type Phase = 'day' | 'rest' | 'over';

export interface Standing {
  id: number;
  alive: boolean;
  /** Hari terakhir yang dijalani. */
  day: number;
  /** Total detik bertahan dari semua hari. */
  time: number;
  /** Mulai dari 1. Yang bertahan sama lama mendapat tempat yang sama. */
  place: number;
}

/** Permainan bersama: hari demi hari sampai tinggal satu pemain, dan dialah juaranya. Yang ditelan tidak ikut lagi besoknya. */
export class Match {
  phase: Phase = 'day';
  day = 1;
  sim: Simulation;
  private readonly seed: number;
  private readonly crew: readonly number[];
  private readonly choice: PlaceChoice;
  private readonly foods: ReadonlyMap<number, FoodName>;
  private readonly gone = new Map<number, { day: number; time: number }>();
  private rested = 0;

  constructor(seed: number, crew: readonly number[], choice: PlaceChoice = 'halaman', foods: ReadonlyMap<number, FoodName> = new Map()) {
    if (crew.length > CREW.max || new Set(crew).size !== crew.length) throw new Error('Daftar pemain tidak sah.');
    this.seed = seed;
    this.crew = [...crew];
    this.choice = choice;
    this.foods = foods;
    this.sim = this.dawn();
  }

  /** Detik sebelum hari berikutnya, untuk hitung mundur. */
  get restLeft(): number {
    return this.phase === 'rest' ? (CREW.rest - this.rested) / HZ : 0;
  }

  advance(actionOf: (id: number) => Action): void {
    if (this.phase === 'day') {
      this.sim.advance(actionOf);
      this.settle();
    } else if (this.phase === 'rest' && ++this.rested >= CREW.rest) {
      this.day++;
      this.sim = this.dawn();
      this.phase = 'day';
    }
  }

  leave(id: number): void {
    if (!this.crew.includes(id) || this.gone.has(id) || this.phase === 'over') return;
    if (this.phase === 'day') {
      this.sim.leave(id);
      this.settle();
      return;
    }
    this.gone.set(id, { day: this.day, time: before(this.day + 1) });
    if (this.decided) this.phase = 'over';
  }

  /** Urutan dari yang bertahan paling lama. */
  standings(): Standing[] {
    const list = this.crew.map((id) => {
      const g = this.gone.get(id);
      return { id, alive: !g, day: g?.day ?? this.day, time: g?.time ?? before(this.day) + Math.min(this.sim.round, this.sim.time), place: 0 };
    });
    list.sort((a, b) => Number(b.alive) - Number(a.alive) || b.time - a.time);
    list.forEach((s, i) => {
      const above = list[i - 1];
      s.place = above && above.alive === s.alive && above.time === s.time ? above.place : i + 1;
    });
    return list;
  }

  /** Sudah ketahuan juaranya. Kalau dari awal memang sendirian, main sampai ditelan. */
  private get decided(): boolean {
    return this.crew.length - this.gone.size <= (this.crew.length > 1 ? 1 : 0);
  }

  private settle(): void {
    for (const who of this.sim.survivors) {
      if (who.goneAt === null || this.gone.has(who.id)) continue;
      this.gone.set(who.id, { day: this.day, time: before(this.day) + Math.max(0, who.goneAt) / HZ });
    }
    if (this.decided) this.phase = 'over';
    else if (this.sim.result) {
      this.phase = 'rest';
      this.rested = 0;
    }
  }

  /** Halaman baru tiap hari, nyawa penuh lagi. */
  private dawn(): Simulation {
    const seed = Math.imul(this.seed ^ Math.imul(this.day, 0x9e3779b1), 0x85ebca6b) >>> 0;
    const crew = this.crew.filter((id) => !this.gone.has(id));
    return new Simulation({ seed, day: this.day, place: placeOf(this.choice, this.seed, this.day), crew, foods: crew.map((id) => this.foods.get(id) ?? 'rice') });
  }
}
