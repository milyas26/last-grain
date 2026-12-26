import { DT, HZ, JUMP, PLAYER, YARD } from './config.ts';
import type { Solid } from './places.ts';

export interface Action {
  x: number;
  y: number;
  /** Benar hanya pada tick saat tombol baru ditekan. */
  jump: boolean;
  /** Bersuara: memanggil teman, tapi ayam juga dengar. */
  call?: boolean;
}

export interface Player {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  jumpTick: number;
  bufferUntil: number;
  /** Selama terpental, kendali hampir tidak ada. */
  flungUntil: number;
}

export function createPlayer(): Player {
  const { startX: x, startY: y } = PLAYER;
  return { x, y, prevX: x, prevY: y, vx: 0, vy: 0, jumpTick: -9999, bufferUntil: -9999, flungUntil: -9999 };
}

export const jumpAge = (p: Pick<Player, 'jumpTick'>, tick: number) => (tick - p.jumpTick) / HZ;

export function jumpHeight(age: number, boost = 1): number {
  const t = age / JUMP.duration;
  return t <= 0 || t >= 1 ? 0 : 4 * JUMP.height * boost * t * (1 - t);
}

/** 0 baru lompat, 1 siap lompat lagi. */
export const jumpReady = (p: Player, tick: number) => Math.min(1, Math.max(0, (tick - p.jumpTick) / JUMP.cooldown));

/** Tahan benda bundar di dalam pagar dan di luar benda keras. Mengembalikan true kalau terdorong. */
export function confine(solids: readonly Solid[], p: { x: number; y: number }, r: number): boolean {
  let pushed = false;
  for (const s of solids) {
    const dx = p.x - s.x;
    const dy = p.y - s.y;
    const d = Math.hypot(dx, dy) || 1e-6;
    if (d >= s.r + r) continue;
    p.x = s.x + (dx / d) * (s.r + r);
    p.y = s.y + (dy / d) * (s.r + r);
    pushed = true;
  }
  const x = Math.min(YARD.w - r, Math.max(r - YARD.w, p.x));
  const y = Math.min(YARD.h - r, Math.max(r - YARD.h, p.y));
  pushed ||= x !== p.x || y !== p.y;
  p.x = x;
  p.y = y;
  return pushed;
}

/** Mengembalikan true pada tick lepas landas. */
export function stepPlayer(solids: readonly Solid[], p: Player, a: Action, tick: number): boolean {
  p.prevX = p.x;
  p.prevY = p.y;
  const len = Math.hypot(a.x, a.y);
  const k = len > 1 ? 1 / len : 1;
  const speed = PLAYER.speed * (jumpAge(p, tick) < JUMP.duration ? JUMP.boost : 1);
  const dvx = a.x * k * speed - p.vx;
  const dvy = a.y * k * speed - p.vy;
  const dv = Math.hypot(dvx, dvy);
  const max = (len > 0 ? PLAYER.accel : PLAYER.brake) * DT * (tick < p.flungUntil ? 0.08 : 1);
  const f = dv > max ? max / dv : 1;
  p.vx += dvx * f;
  p.vy += dvy * f;
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  if (confine(solids, p, PLAYER.r)) {
    p.vx = (p.x - p.prevX) * HZ;
    p.vy = (p.y - p.prevY) * HZ;
  }
  if (a.jump) p.bufferUntil = tick + JUMP.buffer;
  if (p.bufferUntil < tick || tick - p.jumpTick < JUMP.cooldown) return false;
  p.jumpTick = tick;
  p.bufferUntil = -9999;
  return true;
}
