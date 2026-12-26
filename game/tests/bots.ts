import { HEN, SOLIDS } from '../src/config.ts';
import type { Action } from '../src/player.ts';
import type { SimEvent, Simulation } from '../src/simulation.ts';
import type { Survivor } from '../src/survivor.ts';

export const IDLE: Action = { x: 0, y: 0, jump: false };

const hot = (s: Simulation, id: number) => s.hens.list.some((h) => h.cover?.id === id && Math.hypot(h.x - h.cover.x, h.y - h.cover.y) < 3.2);

/** Arah ke tujuan yang memutari benda keras. */
export function toward(s: Simulation, x: number, y: number, p = s.player): Action {
  let a = Math.atan2(y - p.y, x - p.x);
  for (const o of SOLIDS) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d > o.r + 0.8) continue;
    const off = Math.atan2(Math.sin(Math.atan2(o.y - p.y, o.x - p.x) - a), Math.cos(Math.atan2(o.y - p.y, o.x - p.x) - a));
    if (Math.abs(off) < 1.4) a += off > 0 ? off - 1.5 : off + 1.5;
  }
  return { x: Math.cos(a), y: Math.sin(a), jump: false };
}

/** Bot ngumpet: pindah kalau tempatnya dikais, menghindar dari patukan. */
export function hider(s: Simulation, me = s.me): Action {
  const p = me.body;
  const aim = s.hens.list.find((h) => (h.state === 'aim' || h.state === 'strike') && Math.hypot(h.tx - p.x, h.ty - p.y) < HEN.hit + 0.9);
  if (aim) {
    const d = Math.hypot(p.x - aim.tx, p.y - aim.ty) || 1;
    const k = d < 0.05 ? { x: 1, y: 0 } : { x: (p.x - aim.tx) / d, y: (p.y - aim.ty) / d };
    return { ...k, jump: false };
  }
  if (me.cover && !hot(s, me.cover.id)) {
    const d = Math.hypot(me.cover.x - p.x, me.cover.y - p.y);
    return d > 0.3 ? toward(s, me.cover.x, me.cover.y, p) : IDLE;
  }
  const cost = (c: { id: number; x: number; y: number; landAt: number }) =>
    Math.hypot(c.x - p.x, c.y - p.y) + s.hens.list.reduce((m, h) => m + Math.max(0, 4 - Math.hypot(c.x - h.x, c.y - h.y)) * 1.5, 0) + (hot(s, c.id) || s.tick < c.landAt ? 50 : 0);
  const best = [...s.covers.list].sort((a, b) => cost(a) - cost(b))[0];
  return toward(s, best.x, best.y, p);
}

/** Pemain gegabah: keliling terus tanpa ngumpet. */
export function roamer(s: Simulation): Action {
  const th = Math.floor(s.tick / 90) * 2.1;
  return { x: Math.cos(th), y: Math.sin(th), jump: false };
}

export function run(s: Simulation, act: (s: Simulation) => Action, until: (s: Simulation) => boolean = () => false): SimEvent[] {
  const log: SimEvent[] = [];
  while (!s.result && !until(s)) {
    s.step(act(s));
    log.push(...s.events);
    s.events.length = 0;
  }
  return log;
}

/** Seperti `hider`, tapi bereaksi terlambat seperti orang. */
export function late(delay: number): (s: Simulation, me?: Survivor) => Action {
  const queue: Action[] = [];
  return (s, me) => {
    queue.push(hider(s, me));
    return queue.length > delay ? queue.shift()! : IDLE;
  };
}
