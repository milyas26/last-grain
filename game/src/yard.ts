import { COVER, CRUMBS, PLAYER, YARD } from './config.ts';
import type { Place, Solid } from './places.ts';
import type { Rng } from './rng.ts';

export type CoverKind = 'leaf' | 'twigs' | 'shell';

/** Tempat ngumpet. Ayam bisa mengaisnya sampai terlempar ke tempat lain. */
export interface Cover {
  id: number;
  kind: CoverKind;
  x: number;
  y: number;
  r: number;
  angle: number;
  fromX: number;
  fromY: number;
  /** Tick mendarat. Sebelum itu belum bisa dipakai ngumpet. */
  landAt: number;
}

export class Covers {
  readonly list: Cover[] = [];

  private readonly rng: Rng;
  private readonly spot: Place;

  constructor(rng: Rng, spot: Place) {
    this.rng = rng;
    this.spot = spot;
    for (const kind of ['leaf', 'twigs', 'shell'] as const) {
      for (let i = 0; i < spot.covers[kind]; i++) {
        const c: Cover = { id: this.list.length, kind, x: 0, y: 0, r: COVER[kind].r, angle: rng() * Math.PI * 2, fromX: 0, fromY: 0, landAt: -9999 };
        // Daun pertama selalu dekat tempat mulai.
        if (c.id === 0) Object.assign(c, { x: PLAYER.startX + 1.2, y: PLAYER.startY - 1.5 });
        else this.place(c, 0, 0, 99);
        this.list.push(c);
      }
    }
  }

  at(x: number, y: number, tick: number): Cover | null {
    return this.list.find((c) => tick >= c.landAt && Math.hypot(x - c.x, y - c.y) < c.r + COVER.edge) ?? null;
  }

  near(x: number, y: number, reach: number, tick: number): Cover | null {
    let best: Cover | null = null;
    let min = reach;
    for (const c of this.list) {
      const d = Math.hypot(x - c.x, y - c.y);
      if (tick < c.landAt || d >= min) continue;
      best = c;
      min = d;
    }
    return best;
  }

  toss(c: Cover, tick: number): void {
    c.fromX = c.x;
    c.fromY = c.y;
    this.place(c, c.x, c.y, 5);
    c.angle += 1 + this.rng() * 2;
    c.landAt = tick + COVER.fly;
  }

  private place(c: Cover, x: number, y: number, reach: number): void {
    for (let i = 0; i < 80; i++) {
      const a = this.rng() * Math.PI * 2;
      const d = 2 + this.rng() * (reach - 2);
      const nx = reach > YARD.w ? (this.rng() * 2 - 1) * (YARD.w - 1.2) : x + Math.cos(a) * d;
      const ny = reach > YARD.w ? (this.rng() * 2 - 1) * (YARD.h - 1.2) : y + Math.sin(a) * d;
      if (Math.abs(nx) > YARD.w - 1.1 || Math.abs(ny) > YARD.h - 1.1) continue;
      if (Math.hypot(nx - this.spot.coop.x, ny - this.spot.coop.y) < 2.6) continue;
      if (this.spot.solids.some((s) => Math.hypot(nx - s.x, ny - s.y) < s.r + c.r + 0.35)) continue;
      const gap = i < 50 ? COVER.gap : 1.9;
      if (this.list.some((o) => o !== c && Math.hypot(nx - o.x, ny - o.y) < gap)) continue;
      c.x = nx;
      c.y = ny;
      return;
    }
  }
}

/** Remah yang berserakan. Diam di tengahnya membuatmu tampak seperti remah biasa. */
export class Crumbs {
  readonly x = new Float32Array(CRUMBS.total);
  readonly y = new Float32Array(CRUMBS.total);
  readonly angle = new Float32Array(CRUMBS.total);
  readonly eaten = new Uint8Array(CRUMBS.total);
  readonly clusters: { x: number; y: number }[] = [];
  version = 0;

  constructor(rng: Rng, solids: readonly Solid[]) {
    const free = (x: number, y: number, pad: number) => Math.abs(x) < YARD.w - pad && Math.abs(y) < YARD.h - pad && !solids.some((s) => Math.hypot(x - s.x, y - s.y) < s.r + pad);
    const spot = (pad: number) => {
      let x = 0;
      let y = 0;
      do {
        x = (rng() * 2 - 1) * YARD.w;
        y = (rng() * 2 - 1) * YARD.h;
      } while (!free(x, y, pad));
      return { x, y };
    };
    while (this.clusters.length < CRUMBS.clusters) {
      const s = spot(1.2);
      if (this.clusters.every((c) => Math.hypot(c.x - s.x, c.y - s.y) > 2.8)) this.clusters.push(s);
    }
    for (let i = 0; i < CRUMBS.total; i++) {
      const c = this.clusters[Math.floor(i / CRUMBS.perCluster)];
      let p = spot(0.3);
      if (c) {
        const a = rng() * Math.PI * 2;
        const d = CRUMBS.spread * Math.sqrt(rng());
        const q = { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d };
        if (free(q.x, q.y, 0.2)) p = q;
      }
      this.x[i] = p.x;
      this.y[i] = p.y;
      this.angle[i] = rng() * Math.PI * 2;
    }
  }

  near(x: number, y: number, r: number): number {
    let n = 0;
    for (let i = 0; i < CRUMBS.total; i++) if (!this.eaten[i] && (this.x[i] - x) ** 2 + (this.y[i] - y) ** 2 < r * r) n++;
    return n;
  }

  bite(x: number, y: number): void {
    let n = 0;
    for (let i = 0; i < CRUMBS.total && n < CRUMBS.biteMax; i++) {
      if (this.eaten[i] || Math.hypot(this.x[i] - x, this.y[i] - y) > CRUMBS.bite) continue;
      this.eaten[i] = 1;
      n++;
    }
    if (n) this.version++;
  }
}
