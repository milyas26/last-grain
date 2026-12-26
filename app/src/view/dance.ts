import type { HenPose } from './chicken';

/** Gerak badan ayam di luar pose biasa. Kiri dan kanan selalu berurutan. */
export interface Dance {
  /** Geser ke samping dan loncat, dalam satuan halaman. */
  side: number;
  hop: number;
  /** Putaran badan penuh dalam radian. */
  turn: number;
  squat: number;
  roll: number;
  wag: number;
  /** Sayap, 0 terlipat sampai 1 terentang ke atas. */
  wings: [number, number];
  lift: [number, number];
  kick: [number, number];
}

/** Satu putaran joget: 4 ketukan tiap gerakan. */
export const ROUTINE = 16;

const { PI } = Math;
const ease = (x: number) => x * x * (3 - 2 * x);

/** Joget di ketukan ke `beat`: maju mundur, pamer goyang pantat, putar, lalu tendang. Badan selalu turun tepat di ketukan. */
export function dance(beat: number, p: HenPose): Dance {
  const b = ((beat % ROUTINE) + ROUTINE) % ROUTINE;
  const f = b % 1;
  const odd = Math.floor(b) % 2;
  const down = 0.5 + 0.5 * Math.cos(2 * PI * f);
  const up = Math.sin(PI * f);
  const d: Dance = { side: 0, hop: 0, turn: 0, squat: down * 0.16, roll: 0, wag: 0, wings: [0, 0], lift: [0, 0], kick: [0, 0] };
  Object.assign(p, { down: 0, look: 0, speed: 0, kick: false, angry: 0, snap: 26, gape: 0, dance: d });
  if (b < 4) {
    // Kepala mematuk maju mundur sambil melangkah ke samping.
    p.head.set(0, 4.15 - down * 0.55, 1.05 + down * 0.95);
    d.side = Math.sin((b * PI) / 2) * 0.55;
    d.lift[odd] = up * 0.5;
    d.roll = (odd ? 1 : -1) * up * 0.1;
    d.wings = [0.25 + up * 0.35, 0.25 + up * 0.35];
  } else if (b < 8) {
    // Berbalik, jongkok, lalu pantatnya bergoyang sambil menengok ke belakang.
    d.turn = ease(Math.min(1, b - 4)) * PI;
    const sway = Math.sin(2 * PI * b);
    d.squat = 0.34 + down * 0.08;
    d.roll = sway * 0.24;
    d.wag = sway * 0.7;
    d.wings = [0.75, 0.75];
    p.look = b < 6 ? 1.1 : -1.1;
    p.head.set(-sway * 0.25, 3.8, 1.35);
  } else if (b < 12) {
    // Berputar satu setengah kali sambil loncat dan mengepak.
    d.turn = PI + ease((b - 8) / 4) * PI * 3;
    d.hop = up * 0.6;
    d.lift = [up * 0.15, up * 0.15];
    const flap = 0.45 + up * 0.55;
    d.wings = [flap, flap];
    p.head.set(0, 4.35, 1.1);
    p.gape = up * 0.5;
  } else if (b < 15) {
    // Tendang bergantian, sayap seberangnya naik.
    d.lift[odd] = up * 0.85;
    d.kick[odd] = up * 0.8;
    d.roll = (odd ? 1 : -1) * up * 0.13;
    d.wings[1 - odd] = 0.35 + up * 0.65;
    d.wings[odd] = 0.25;
    p.head.set(0, 4.15 - down * 0.2, 1.3);
  } else {
    // Penutup: dada busung, sayap terbuka, berkokok ke langit.
    d.squat = 0;
    d.wings = [1, 1];
    p.head.set(0, 4.6, 0.95);
    p.down = -0.45;
    p.gape = 0.9;
  }
  return d;
}
