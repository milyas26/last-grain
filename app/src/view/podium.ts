import * as THREE from 'three';
import type { Food } from '@ayam/game/friends';
import type { Standing } from '@ayam/game/match';
import { CARD, INK, PLAIN, PLATE, SIGN, YOLK, fit, footer, title, type Pen } from './card';
import { Buddy, mesh, std } from './models';
import { grainUp, wake } from './surfaces';

export type Ranked = Standing & { name: string; food: Food };

/** Satu undakan di foto, dalam piksel kartu. */
export interface Step {
  x: number;
  top: number;
  width: number;
}

const WIDTH = 0.98;
const GAP = 0.06;
const DEPTH = 0.9;
/** Tinggi undakan menurut peringkat, sebelum ditambah sisa ruang. */
const HIGH = [1.3, 1.08, 0.9];
/** Jarak kamera ke muka undakan. */
const FAR = 4;
const EYE = 2.1;
/** Tanah yang kelihatan di bawah undakan. */
const FLOOR = 0.09;

export const lasted = (time: number) => (time < 60 ? `${Math.floor(time)} dtk` : `${Math.floor(time / 60)} mnt ${Math.floor(time % 60)} dtk`);

export const heading = (standings: readonly Ranked[]) => `${standings[0].name} juara!`;

/** Panggung juara yang berdiri di halaman hanya selama difoto. */
export class Podium {
  readonly root = new THREE.Group();
  readonly camera = new THREE.PerspectiveCamera();
  private readonly blocks = HIGH.map((_, i) => {
    // Kuning tidak dipakai di sini, karena itu warna sorotan nama pemain.
    const wood = std([0x46a586, 0xe6dfcf, 0xc9793f][i], 0.75, grainUp);
    wake(wood);
    const block = mesh(new THREE.BoxGeometry(WIDTH, 1, DEPTH), wood);
    block.receiveShadow = true;
    return block;
  });
  private readonly buddies: Buddy[] = [];

  constructor() {
    this.root.add(...this.blocks);
    this.root.visible = false;
  }

  /** Susun untuk foto selebar `w` dan setinggi `h`. Juaranya di tengah, atau di kanan kalau cuma berdua. */
  arrange(top: readonly Ranked[], at: { x: number; z: number }, clock: number, w: number, h: number): Step[] {
    const slots = top.length > 2 ? [0, -1, 1] : [0.5, -0.5];
    const scale = w / (top.length * (WIDTH + GAP) + 0.2);
    const spare = Math.max(0, h / scale - 2.85) * 0.3;
    this.root.position.set(at.x, 0, at.z);
    const steps = this.blocks.map((block, i): Step | null => {
      const s = top[i];
      block.visible = !!s;
      if (this.buddies[i]) this.buddies[i].root.visible = !!s;
      if (!s) return null;
      const high = HIGH[Math.min(s.place, 3) - 1] + spare;
      const x = slots[i] * (WIDTH + GAP);
      block.scale.y = high;
      block.position.set(x, high / 2, 0);
      const buddy = (this.buddies[i] ??= this.join());
      buddy.wear(s.food);
      buddy.crowned = s.place === 1;
      buddy.awake = true;
      buddy.mood = 'calm';
      buddy.size = 1.3;
      buddy.lean = 0.3;
      buddy.root.position.set(x, high, 0.12);
      for (let n = 0; n < 15; n++) buddy.update(0.1, clock, 0, 0, 0, 0, 0);
      return { x: w / 2 + (x - WIDTH / 2) * scale, top: h - (high + FLOOR) * scale, width: WIDTH * scale };
    });

    // Kameranya mendatar dan gambarnya digeser, jadi muka undakan tetap persegi dan tulisannya pas.
    const { camera } = this;
    const above = h / scale - FLOOR - EYE;
    const half = Math.max(above, EYE + FLOOR) * scale;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(half / scale / FAR));
    camera.aspect = w / (half * 2);
    // Benda di antara kamera dan podium tidak ikut terfoto.
    camera.near = FAR - 0.9;
    camera.far = 90;
    camera.position.set(at.x, EYE, at.z + DEPTH / 2 + FAR);
    camera.setViewOffset(w, half * 2, 0, half - above * scale, w, h);
    camera.updateMatrixWorld();
    return steps.filter((s) => s !== null);
  }

  private join(): Buddy {
    const buddy = new Buddy(true, 'rice');
    this.root.add(buddy.root);
    return buddy;
  }
}

/** Papan nama. Milik pemain di HP ini berwarna kuning dan bertanda "Kamu". */
function plate(g: Pen, x: number, y: number, w: number, h: number, own: boolean): void {
  g.beginPath();
  g.roundRect(x, y, w, h, 14);
  g.fillStyle = own ? YOLK : PLATE;
  g.fill();
  g.lineWidth = own ? 9 : 5;
  g.strokeStyle = INK;
  g.stroke();
}

function badge(g: Pen, x: number, y: number): void {
  g.font = `800 40px ${SIGN}`;
  const w = g.measureText('Kamu').width + 32;
  g.beginPath();
  g.roundRect(x - w / 2, y - 27, w, 54, 12);
  g.fillStyle = INK;
  g.fill();
  g.fillStyle = PLATE;
  g.fillText('Kamu', x, y + 14);
}

function step(g: Pen, s: Ranked, { x, top, width }: Step, own: boolean): void {
  const mid = x + width / 2;
  g.textAlign = 'center';
  g.lineJoin = 'round';
  g.font = `800 112px ${SIGN}`;
  g.lineWidth = 16;
  g.strokeStyle = INK;
  g.fillStyle = PLATE;
  g.strokeText(String(s.place), mid, top + 102);
  g.fillText(String(s.place), mid, top + 102);
  // Juaranya masih bertahan saat permainan selesai, jadi waktunya tidak perlu ditulis.
  const timed = s.place > 1;
  const y = top + 132;
  plate(g, x + 8, y, width - 16, timed ? 126 : 82, own);
  g.fillStyle = INK;
  fit(g, s.name, width - 48, 62, (n) => `800 ${n}px ${SIGN}`);
  g.fillText(s.name, mid, y + 62);
  if (timed) {
    fit(g, lasted(s.time), width - 48, 42, (n) => `600 ${n}px ${PLAIN}`);
    g.fillText(lasted(s.time), mid, y + 109);
  }
  if (own) badge(g, mid, y + (timed ? 126 : 82) + 25);
}

export function drawPodium(photo: HTMLCanvasElement, steps: readonly Step[], standings: readonly Ranked[], you: number): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width: CARD.w, height: CARD.h });
  const g = canvas.getContext('2d')!;
  g.fillStyle = PLATE;
  g.fillRect(0, 0, CARD.w, CARD.h);
  g.drawImage(photo, 0, 0);
  title(g, heading(standings), 138);
  steps.forEach((at, i) => step(g, standings[i], at, standings[i].id === you));
  footer(g);
  return canvas;
}

/** Isi kartunya untuk pembaca layar. */
export function describe(standings: readonly Ranked[], you: number): string {
  return `Kartu podium. ${standings.slice(0, 3).map((s) => `${s.place}. ${s.name}${s.id === you ? ' (kamu)' : ''}${s.place > 1 ? `, ${lasted(s.time)}` : ''}`).join('. ')}.`;
}
