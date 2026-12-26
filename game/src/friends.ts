import { DT, FRIEND, PLAYER } from './config.ts';
import { confine, type Player } from './player.ts';
import type { Solid } from './places.ts';
import type { FoodName } from './protocol.ts';
import type { Rng } from './rng.ts';
import type { Cover } from './yard.ts';

export type Food = FoodName;
export interface Friend {
  id: number;
  name: string;
  food: Food;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  state: 'idle' | 'follow' | 'gone';
  jumpTick: number;
}

export const FRIENDS: [string, Food][] = [['Menir', 'rice'], ['Pipil', 'corn'], ['Remah', 'bread'], ['Ketan', 'rice'], ['Kulit', 'bread']];
const JUMP_LAG = 3;

/** Teman yang menunggu di dekat tempat ngumpet dan mengekor setelah disentuh atau dipanggil. */
export class Friends {
  readonly list: Friend[] = [];
  private readonly line: Friend[] = [];
  private readonly solids: readonly Solid[];

  /** `covers` kosong berarti ronde bersama, tanpa teman yang perlu dijemput. */
  constructor(rng: Rng, covers: readonly Cover[], solids: readonly Solid[]) {
    this.solids = solids;
    if (!covers.length) return;
    const far = covers.filter((c) => Math.hypot(c.x - PLAYER.startX, c.y - PLAYER.startY) > 3.5);
    FRIENDS.forEach(([name, food], id) => {
      const [c] = far.splice(Math.floor(rng() * far.length), 1);
      const a = rng() * Math.PI * 2;
      const p = { x: c.x + Math.cos(a) * 0.5, y: c.y + Math.sin(a) * 0.5 };
      confine(solids, p, PLAYER.r);
      this.list.push({ id, name, food, ...p, prevX: p.x, prevY: p.y, state: 'idle', jumpTick: -9999 });
    });
  }

  get following(): number {
    return this.line.length;
  }

  step(p: Player, tick: number, call: boolean): Friend[] {
    const joined: Friend[] = [];
    for (const f of this.list) {
      f.prevX = f.x;
      f.prevY = f.y;
      if (f.state !== 'idle' || Math.hypot(f.x - p.x, f.y - p.y) > (call ? FRIEND.call : FRIEND.touch)) continue;
      f.state = 'follow';
      this.line.push(f);
      joined.push(f);
    }
    let lead: { x: number; y: number } = p;
    this.line.forEach((f, i) => {
      if (tick === p.jumpTick + JUMP_LAG * (i + 1)) f.jumpTick = tick;
      const dx = lead.x - f.x;
      const dy = lead.y - f.y;
      const d = Math.hypot(dx, dy) || 1;
      const go = Math.max(0, Math.min(d - FRIEND.gap, FRIEND.speed * DT));
      f.x += (dx / d) * go;
      f.y += (dy / d) * go;
      confine(this.solids, f, PLAYER.r);
      lead = f;
    });
    return joined;
  }

  /** Teman yang tepat di titik patukan. Yang sedang ngumpet diam tidak kena karena ayam tidak membidiknya. */
  peck(x: number, y: number, r: number): Friend[] {
    const lost = this.list.filter((f) => f.state === 'follow' && Math.hypot(f.x - x, f.y - y) < r);
    for (const f of lost) {
      f.state = 'gone';
      this.line.splice(this.line.indexOf(f), 1);
    }
    return lost;
  }
}
