import { describe, expect, it } from 'vitest';
import { COVER, CRUMBS, HEN, HZ, PLAYER, roundOf, YARD } from '../src/config.ts';
import type { Hen } from '../src/hens.ts';
import { PLACE_NAMES, placeOf, PLACES } from '../src/places.ts';
import { Simulation } from '../src/simulation.ts';
import { hider, IDLE, late, roamer, run } from './bots.ts';

const SEEDS = Array.from({ length: 30 }, (_, i) => i);
/** Ronde dengan satu ayam di tempat yang ditentukan, menghadap pemain. */
function face(distance: number, seed = 1): { s: Simulation; h: Hen } {
  const s = new Simulation({ seed });
  run(s, () => IDLE, (x) => x.hens.list.length > 0);
  const h = s.hens.list[0];
  s.player.x = s.player.y = 0;
  Object.assign(h, { x: 0, y: distance, dir: -Math.PI / 2, look: 0, state: 'look', curious: false, alert: 0, until: s.tick + 9999, since: s.tick });
  s.covers.list.forEach((c) => (c.x = 100));
  s.crumbs.eaten.fill(1);
  s.me.disguised = false;
  return { s, h };
}

describe('halaman', () => {
  it.each(PLACE_NAMES)('tempat ngumpet dan remah tersebar di dalam pagar, bebas dari benda keras: %s', (place) => {
    expect(Object.values(PLACES[place].covers).reduce((a, b) => a + b)).toBe(16);
    for (const seed of SEEDS) {
      const s = new Simulation({ seed, place });
      for (const c of s.covers.list) {
        expect(Math.abs(c.x) + c.r).toBeLessThan(YARD.w);
        for (const o of s.place.solids) expect(Math.hypot(c.x - o.x, c.y - o.y)).toBeGreaterThan(o.r);
        for (const o of s.covers.list) if (o !== c) expect(Math.hypot(c.x - o.x, c.y - o.y)).toBeGreaterThan(1.5);
      }
      const near = Math.min(...s.covers.list.map((c) => Math.hypot(c.x - PLAYER.startX, c.y - PLAYER.startY)));
      expect(near).toBeLessThan(2.5);
    }
  });

  it('seed dan input yang sama menghasilkan ronde yang sama', () => {
    const go = () => {
      const s = new Simulation({ seed: 12, day: 2 });
      const log = run(s, hider);
      return [log.map((e) => e.type).join(), s.player.x, s.hens.list.map((h) => h.x)];
    };
    expect(go()).toEqual(go());
  });
});

describe('pilihan tempat', () => {
  it('yang dipilih tetap sama tiap hari, yang acak berkeliling semua tempat dulu', () => {
    for (const seed of SEEDS) {
      const days = [1, 2, 3, 4, 5, 6, 7, 8].map((day) => placeOf('acak', seed, day));
      expect(new Set(days.slice(0, 4)).size).toBe(4);
      expect(days.slice(4)).toEqual(days.slice(0, 4));
      expect(placeOf('pasar', seed, 3)).toBe('pasar');
    }
    expect(new Set(SEEDS.map((seed) => placeOf('acak', seed, 1))).size).toBe(4);
  });
});

describe('ayam', () => {
  it('melihat gerak di tempat terbuka jauh lebih cepat daripada yang diam', () => {
    const time = (move: boolean) => {
      const { s, h } = face(4);
      const from = s.tick;
      run(s, () => (move ? { x: Math.sin(s.tick / 9), y: 0, jump: false } : IDLE), () => h.alert >= 1 || s.tick > from + 900);
      return (s.tick - from) / HZ;
    };
    expect(time(true)).toBeLessThan(1.5);
    expect(time(false)).toBeGreaterThan(2);
  });

  it('tidak melihat yang di bawah daun, di balik batu, atau di belakangnya', () => {
    const { s, h } = face(4);
    expect(s.hens.sees(h, s.me, s.tick)).toBe(true);
    s.me.cover = s.covers.list[0];
    expect(s.hens.sees(h, s.me, s.tick)).toBe(false);
    s.me.cover = null;
    h.dir = Math.PI / 2;
    expect(s.hens.sees(h, s.me, s.tick)).toBe(false);
    const rock = s.place.solids.find((o) => o.kind === 'stone')!;
    Object.assign(s.player, { x: rock.x, y: rock.y - rock.r - 0.3 });
    Object.assign(h, { x: rock.x, y: rock.y + 3, dir: -Math.PI / 2 });
    expect(s.hens.sees(h, s.me, s.tick)).toBe(false);
  });

  it('diam di antara remah menyamarkan, kecuali ayam sangat dekat', () => {
    const alert = (d: number) => {
      const { s, h } = face(d);
      for (let i = 0; i < CRUMBS.hideCount + 4; i++) {
        s.crumbs.eaten[i] = 0;
        s.crumbs.x[i] = Math.cos(i) * 0.4;
        s.crumbs.y[i] = Math.sin(i) * 0.4;
      }
      const from = s.tick;
      s.me.disguised = true;
      let top = 0;
      run(s, () => IDLE, () => {
        top = Math.max(top, h.alert);
        return s.tick > from + 240;
      });
      return top;
    };
    expect(alert(5)).toBe(0);
    expect(alert(2.2)).toBeGreaterThan(0.2);
  });

  it('patukan membidik ke depan arah lari, dan berbelok menyelamatkan', () => {
    const chase = (turn: boolean) => {
      const { s, h } = face(3);
      let dir = 1;
      Object.assign(h, { state: 'chase', alert: 1, lost: 0 });
      const log = run(s, () => ({ x: dir, y: 0, jump: false }), (x) => {
        if (turn && h.state === 'aim') dir = -1;
        return x.lives < PLAYER.lives || (h.state === 'recover' && x.tick > 0);
      });
      expect(log.some((e) => e.type === 'peck')).toBe(true);
      return s.lives;
    };
    expect(chase(false)).toBe(PLAYER.lives - 1);
    expect(chase(true)).toBe(PLAYER.lives);
  });

  it('kelamaan di satu tempat mengundang ayam yang mengais, dengan peringatan dulu', () => {
    const waits = SEEDS.map((seed) => {
      const s = new Simulation({ seed });
      const c = s.covers.list[0];
      s.player.x = c.x;
      s.player.y = c.y;
      const log = run(s, () => IDLE, () => s.lives < PLAYER.lives);
      const toss = log.findIndex((e) => e.type === 'toss' && e.cover === c);
      expect(toss).toBeGreaterThan(log.findIndex((e) => e.type === 'rustle' && e.cover === c));
      return s.time;
    });
    expect(Math.max(...waits)).toBeLessThan(roundOf(1));
  });

  it('tempat yang dikais pindah dan bisa dipakai lagi', () => {
    const s = new Simulation({ seed: 4 });
    const c = s.covers.list[3];
    const { x, y } = c;
    s.covers.toss(c, 100);
    expect(Math.hypot(c.x - x, c.y - y)).toBeGreaterThan(1.5);
    expect(s.covers.at(c.x, c.y, 101)).toBeNull();
    expect(s.covers.at(c.x, c.y, 100 + COVER.fly)).toBe(c);
  });

  it('suara menarik ayam yang santai', () => {
    const { s, h } = face(6);
    h.dir = Math.PI / 2;
    s.step({ ...IDLE, call: true });
    expect(h.curious).toBe(true);
    expect(Math.hypot(h.tx, h.ty)).toBeLessThan(0.1);
  });
});

describe('keseimbangan', () => {
  it.each(PLACE_NAMES)('yang ngumpet dan pindah selamat, yang diam atau keluyuran tidak: %s', (place) => {
    for (const day of [1, 2, 3]) {
      const wins = (bot: typeof hider, seeds = SEEDS) => seeds.filter((seed) => {
        const s = new Simulation({ seed, day, place });
        run(s, bot);
        return s.result!.won;
      }).length;
      expect(wins(hider)).toBeGreaterThanOrEqual(28);
      expect(wins(() => IDLE)).toBe(0);
      // Hari pertama singkat, jadi yang keluyuran kadang beruntung. Rondenya diperbanyak supaya hasilnya tidak goyang.
      const many = Array.from({ length: 120 }, (_, i) => i + 1);
      expect(wins(roamer, many)).toBeLessThanOrEqual(many.length * (day === 1 ? 0.5 : 0.2));
    }
  }, 30000);

  it.each(PLACE_NAMES)('reaksi lambat biasanya lolos hari pertama, lalu makin susah: %s', (place) => {
    const [first, third, fifth] = [1, 3, 5].map((day) => SEEDS.filter((seed) => {
      const s = new Simulation({ seed, day, place });
      run(s, late(24));
      return s.result!.won;
    }).length);
    expect(first).toBeGreaterThan(SEEDS.length * 0.7);
    expect(third).toBeLessThan(first * 0.7);
    expect(third).toBeGreaterThan(3);
    expect(fifth).toBeLessThan(third);
  }, 30000);

  it('setelah kepatuk ada waktu kebal, dan nyawa ketiga mengakhiri ronde', () => {
    const s = new Simulation({ seed: 2 });
    const hits: number[] = [];
    run(s, (x) => {
      if (hits.length < PLAYER.lives - x.lives) hits.push(x.tick);
      return IDLE;
    });
    expect(s.result).toMatchObject({ won: false });
    expect(s.lives).toBe(0);
    for (let i = 1; i < hits.length; i++) expect(hits[i] - hits[i - 1]).toBeGreaterThan(PLAYER.mercy);
  });

  it('teman ikut setelah disentuh dan bisa dimakan', () => {
    const s = new Simulation({ seed: 6 });
    const f = s.friends.list[0];
    s.player.x = f.x;
    s.player.y = f.y;
    s.step(IDLE);
    expect(s.friends.following).toBe(1);
    expect(s.friends.peck(f.x, f.y, HEN.hit)).toEqual([f]);
    expect(s.friends.following).toBe(0);
  });
});
