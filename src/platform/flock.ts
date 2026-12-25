import type { Hen } from '../game/hens';
import type { Simulation } from '../game/simulation';
import type { Sfx, Spot } from './audio';

/** Jarak tempat suara ayam tinggal separuhnya. */
const HALF = 4;
const STRIDE = 1.15;

/** Suara tiap ayam terhadap pemain: kapan bersuara, dari arah mana, dan sekeras apa. */
export class Flock {
  private readonly next: number[] = [];
  private readonly walked: number[] = [];

  constructor(private readonly sfx: Sfx) {}

  reset(): void {
    this.next.length = this.walked.length = 0;
  }

  spot(h: Hen, sim: Simulation, yaw: number): Spot {
    const dx = h.x - sim.player.x;
    const dy = h.y - sim.player.y;
    const d = Math.hypot(dx, dy);
    const right = dx * Math.cos(yaw) + dy * Math.sin(yaw);
    return { gain: 1 / (1 + (d / HALF) ** 2), pan: d < 0.01 ? 0 : (right / Math.max(d, 1.5)) * 0.8 };
  }

  /** Tiap ayam punya nada sendiri. Jago lebih rendah. */
  tone(h: Hen): number {
    return h.rooster ? 0.8 : 1 + ((h.id * 3) % 5) * 0.06 - 0.1;
  }

  /** Dipanggil tiap frame saat bermain. */
  update(sim: Simulation, yaw: number, dt: number): void {
    const now = sim.time;
    for (const h of sim.hens.list) {
      const spot = this.spot(h, sim, yaw);
      this.walked[h.id] = (this.walked[h.id] ?? 0) + h.speed * dt;
      if (this.walked[h.id] > STRIDE) {
        this.walked[h.id] = 0;
        if (spot.gain > 0.25) this.sfx.step(spot);
      }
      this.next[h.id] ??= now + 1 + Math.random() * 2;
      if (now < this.next[h.id]) continue;
      const tone = this.tone(h);
      if (h.state === 'chase') {
        this.sfx.chase(spot, tone);
        this.next[h.id] = now + 0.55 + Math.random() * 0.3;
        continue;
      }
      if (h.state === 'graze' || h.state === 'scratch') this.sfx.croon(spot, tone);
      else if (h.state === 'walk' || h.state === 'look' || h.state === 'seek') this.sfx.cluck(spot, tone);
      this.next[h.id] = now + 1.8 + Math.random() * 2.8;
    }
  }
}
