import type { Hen } from '@ayam/game/hens';
import type { Simulation } from '@ayam/game/simulation';
import type { Sfx, Spot } from './audio';
import type { Call } from './voice';

/** Jarak tempat suara ayam tinggal separuhnya. */
const HALF = 5.5;
const STRIDE = 1.15;
const HUNTING = new Set<Hen['state']>(['chase', 'aim', 'strike', 'recover']);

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
      if (HUNTING.has(h.state)) {
        // Marah: "pok pok petok!" berulang selama memburu, kadang memekik.
        this.say(Math.random() < 0.8 ? 'angry' : 'squawk', h, sim, yaw, 0.95, 0.12 + Math.random() * 0.35);
      } else if (h.state === 'graze' || h.state === 'scratch') this.say('croon', h, sim, yaw, 0.4, 1.6 + Math.random() * 2.6);
      else this.say('cluck', h, sim, yaw, 0.55, 1.5 + Math.random() * 2.6);
    }
  }

  /** Ucapan baru dari ayam ini, lalu diam selama `rest` detik setelahnya. */
  say(call: Call, h: Hen, sim: Simulation, yaw: number, volume: number, rest = 0.4): void {
    const spot = this.spot(h, sim, yaw);
    if (call === 'crow') spot.gain = Math.max(spot.gain, 0.8);
    this.next[h.id] = sim.time + this.sfx.say(call, spot, call === 'crow' ? 1 : this.tone(h), volume) + rest;
  }
}
