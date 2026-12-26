import { JUMP, PLAYER } from './config.ts';
import type { Hen } from './hens.ts';
import { createPlayer, jumpAge, skillOn, type Player } from './player.ts';
import type { FoodName } from './protocol.ts';
import { Trail } from './trail.ts';
import type { Cover } from './yard.ts';

/** Satu pemain di halaman: badannya, nyawanya, dan apa yang sedang menaunginya. */
export class Survivor {
  readonly id: number;
  readonly body: Player;
  readonly trail = new Trail();
  lives = PLAYER.lives;
  /** Tempat ngumpet yang sedang menaungi pemain. */
  cover: Cover | null = null;
  /** Dikelilingi remah lain, jadi tidak dikenali selama diam. */
  disguised = false;
  spotted = 0;
  hurtUntil = -9999;
  callAt = -9999;
  stay = 0;
  readonly anchor = { x: 0, y: 0 };
  /** Tick saat ditelan atau keluar, atau null selama masih bertahan. */
  goneAt: number | null = null;
  /** Ayam yang menelannya. Tetap null kalau pemainnya keluar sendiri. */
  hen: Hen | null = null;

  constructor(id: number, food?: FoodName) {
    this.id = id;
    this.body = createPlayer(food);
  }

  get alive(): boolean {
    return this.goneAt === null;
  }

  moving(tick: number): boolean {
    return Math.hypot(this.body.vx, this.body.vy) > PLAYER.moving || jumpAge(this.body, tick) < JUMP.duration;
  }

  mercy(tick: number): boolean {
    return tick < this.hurtUntil;
  }

  /** Tidak terlihat ayam karena skill: beras yang menyamar atau ulat di dalam tanah. */
  vanished(tick: number): boolean {
    const on = skillOn(this.body, tick);
    return on === 'rice' || on === 'worm';
  }

  /** Paruh tidak sampai: di dalam tanah atau tinggi di udara. */
  beyond(tick: number): boolean {
    const on = skillOn(this.body, tick);
    return on === 'popcorn' || on === 'worm';
  }
}
