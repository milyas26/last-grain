import { DT, HZ, JUMP, PLAYER, YARD } from './config.ts';
import type { Solid } from './places.ts';
import type { FoodName } from './protocol.ts';
import { SKILL, SKILLS } from './skills.ts';

export interface Action {
  x: number;
  y: number;
  /** Benar hanya pada tick saat tombol baru ditekan. */
  jump: boolean;
  /** Bersuara: memanggil teman, tapi ayam juga dengar. */
  call?: boolean;
  /** Pakai skill karakternya. */
  skill?: boolean;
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
  /** Menentukan skillnya. */
  food: FoodName;
  /** Tick skill terakhir dipakai, dan kapan efeknya habis. */
  skillTick: number;
  skillUntil: number;
  /** Arah hadap terakhir, untuk skill yang butuh arah saat sedang diam. */
  dir: number;
}

export function createPlayer(food: FoodName = 'rice'): Player {
  const { startX: x, startY: y } = PLAYER;
  return { x, y, prevX: x, prevY: y, vx: 0, vy: 0, jumpTick: -9999, bufferUntil: -9999, flungUntil: -9999, food, skillTick: -9999, skillUntil: -9999, dir: -Math.PI / 2 };
}

export const jumpAge = (p: Pick<Player, 'jumpTick'>, tick: number) => (tick - p.jumpTick) / HZ;

export function jumpHeight(age: number, boost = 1): number {
  const t = age / JUMP.duration;
  return t <= 0 || t >= 1 ? 0 : 4 * JUMP.height * boost * t * (1 - t);
}

/** 0 baru lompat, 1 siap lompat lagi. */
export const jumpReady = (p: Player, tick: number) => Math.min(1, Math.max(0, (tick - p.jumpTick) / JUMP.cooldown));

/** 0 baru dipakai, 1 siap dipakai lagi. */
export const skillReady = (p: Player, tick: number) => Math.min(1, Math.max(0, (tick - p.skillTick) / SKILLS[p.food].cooldown));

/** Karakter yang skillnya sedang berjalan, atau null. */
export const skillOn = (p: Pick<Player, 'food' | 'skillUntil'>, tick: number): FoodName | null => (tick < p.skillUntil ? p.food : null);

/** Tinggi popcorn yang sedang meletup. */
export function leapHeight(p: Player, tick: number): number {
  const t = (tick - p.skillTick) / SKILLS.popcorn.lasts;
  return p.food !== 'popcorn' || t <= 0 || t >= 1 ? 0 : 4 * SKILL.leapHeight * t * (1 - t);
}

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

/** Meluncur (jagung) atau meletup (popcorn): laju tetap, arahnya hanya bisa dibelokkan sedikit. */
function glide(solids: readonly Solid[], p: Player, a: Action, len: number, food: 'corn' | 'popcorn', tick: number): void {
  if (len > 0) {
    const off = Math.atan2(a.y, a.x) - p.dir;
    const turn = Math.atan2(Math.sin(off), Math.cos(off));
    p.dir += tick === p.skillTick ? turn : Math.sign(turn) * Math.min(Math.abs(turn), SKILL.rollTurn * DT);
  }
  const speed = food === 'corn' ? SKILL.roll : SKILL.leap;
  p.vx = Math.cos(p.dir) * speed;
  p.vy = Math.sin(p.dir) * speed;
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  if (!confine(solids, p, PLAYER.r)) return;
  p.vx = (p.x - p.prevX) * HZ;
  p.vy = (p.y - p.prevY) * HZ;
  // Menyerempet berarti menyusuri dindingnya. Jagung yang menabrak lurus berhenti.
  if (Math.hypot(p.vx, p.vy) > 1.5) p.dir = Math.atan2(p.vy, p.vx);
  else if (food === 'corn') p.skillUntil = tick;
}

/** Mengembalikan true pada tick lepas landas. Skill yang baru dipakai terlihat dari `skillTick`. */
export function stepPlayer(solids: readonly Solid[], p: Player, a: Action, tick: number): boolean {
  p.prevX = p.x;
  p.prevY = p.y;
  const len = Math.hypot(a.x, a.y);
  if (a.skill && skillReady(p, tick) >= 1 && tick >= p.flungUntil) {
    p.skillTick = tick;
    p.skillUntil = tick + SKILLS[p.food].lasts;
  }
  if (p.food === 'rice' && len > 0.2 && tick - p.skillTick >= SKILL.freeze) p.skillUntil = Math.min(p.skillUntil, tick);
  const on = skillOn(p, tick);
  if (on === 'corn' || on === 'popcorn') {
    glide(solids, p, a, len, on, tick);
    return false;
  }
  if (len > 0) p.dir = Math.atan2(a.y, a.x);
  if (on === 'rice') {
    p.vx = p.vy = 0;
    return false;
  }
  const k = len > 1 ? 1 / len : 1;
  const speed = PLAYER.speed * (on === 'worm' ? SKILL.dig : on === 'seed' ? SKILL.light : jumpAge(p, tick) < JUMP.duration ? JUMP.boost : 1);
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
  if (on === 'worm') return false;
  if (a.jump) p.bufferUntil = tick + JUMP.buffer;
  if (p.bufferUntil < tick || tick - p.jumpTick < JUMP.cooldown) return false;
  p.jumpTick = tick;
  p.bufferUntil = -9999;
  return true;
}
