import { createRng, type Rng } from '@ayam/game/rng';
import type { Simulation } from '@ayam/game/simulation';

export const SKIES = ['cerah', 'mendung', 'hujan', 'salju'] as const;
export type Sky = (typeof SKIES)[number];

/** Keadaan udara di satu saat. Semua angka 0 sampai 1. */
export interface Air {
  sky: Sky;
  cloud: number;
  rain: number;
  snow: number;
  /** Tanah yang basah dan yang tertutup salju. Datang dan hilangnya lebih lambat dari hujan dan saljunya. */
  wet: number;
  white: number;
}

const CLOUD: Record<Sky, number> = { cerah: 0, mendung: 0.8, hujan: 1, salju: 0.7 };
const FIRST: [Sky, number][] = [['cerah', 0.4], ['mendung', 0.2], ['hujan', 0.2], ['salju', 0.2]];
/** Hujan dan salju selalu didahului mendung, jadi tidak pernah turun dari langit biru. */
const NEXT: Record<Sky, [Sky, number][]> = {
  cerah: [['mendung', 0.6], ['cerah', 0.4]],
  mendung: [['hujan', 0.4], ['salju', 0.35], ['cerah', 0.25]],
  hujan: [['mendung', 0.5], ['cerah', 0.5]],
  salju: [['mendung', 0.5], ['cerah', 0.5]],
};
/** Detik yang dibutuhkan satu cuaca untuk berganti. */
export const CHANGE = 6;
const SHORTEST = 16;
const LONGEST = 32;

function pick(rng: Rng, odds: readonly [Sky, number][]): Sky {
  let r = rng();
  for (const [sky, share] of odds) if ((r -= share) < 0) return sky;
  return odds[0][0];
}

const ease = (x: number) => {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
};

/** Cuaca satu hari. Hanya bergantung pada seed, jadi semua pemain di ronde yang sama melihat cuaca yang sama. */
export class Forecast {
  readonly spells: { from: number; sky: Sky }[] = [];
  /** Tanah basah dan bersalju tiap detik. */
  private readonly soil: [wet: number, white: number][] = [];

  constructor(seed: number, round: number, only?: Sky) {
    const rng = createRng(seed ^ 0xc10d);
    let sky = only ?? pick(rng, FIRST);
    for (let from = 0; from < round; from += SHORTEST + rng() * (LONGEST - SHORTEST)) {
      if (from && !only) sky = pick(rng, NEXT[sky]);
      if (this.spells.at(-1)?.sky !== sky) this.spells.push({ from, sky });
    }
    let wet = this.spells[0].sky === 'hujan' ? 1 : 0;
    let white = this.spells[0].sky === 'salju' ? 0.75 : 0;
    for (let t = 0; t <= round + 1; t++) {
      this.soil.push([wet, white]);
      const { rain, snow } = this.fall(t);
      wet = Math.min(1, Math.max(0, wet + rain / 7 - (1 - rain) / 24));
      white = Math.min(1, Math.max(0, white + snow / 22 - (1 - snow) / 34 - rain / 10));
    }
  }

  at(time: number): Air {
    const t = Math.min(Math.max(0, time), this.soil.length - 1.001);
    const i = Math.floor(t);
    const [a, b] = [this.soil[i], this.soil[i + 1]];
    const mix = (k: 0 | 1) => a[k] + (b[k] - a[k]) * (t - i);
    return { ...this.fall(t), wet: mix(0), white: mix(1) };
  }

  private fall(t: number): Pick<Air, 'sky' | 'cloud' | 'rain' | 'snow'> {
    let i = this.spells.length - 1;
    while (i > 0 && this.spells[i].from > t) i--;
    const { sky, from } = this.spells[i];
    const last = i ? this.spells[i - 1].sky : sky;
    const u = i ? (t - from) / CHANGE : 1;
    // Awannya datang lebih dulu, baru airnya. Berhentinya kebalikannya.
    const pour = (kind: Sky) => (sky === kind ? ease(u * 1.6 - 0.6) : last === kind ? 1 - ease(u * 1.6) : 0);
    return { sky, cloud: CLOUD[last] + (CLOUD[sky] - CLOUD[last]) * ease(u), rain: pour('hujan'), snow: pour('salju') };
  }
}

/** Paksa satu cuaca, untuk mencoba lewat ?debug&cuaca=hujan. */
export const forced: { sky?: Sky } = {};
const known = new WeakMap<Simulation, Forecast>();

export function forecastOf(sim: Simulation): Forecast {
  let f = known.get(sim);
  if (!f) known.set(sim, (f = new Forecast(sim.seed, sim.round, forced.sky)));
  return f;
}
