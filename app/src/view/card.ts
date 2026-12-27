import type { Mark } from '@ayam/game/trail';

export const CARD = { w: 1080, h: 1350 };
/** Bagian atas kartu, tempat foto adegannya. */
export const PHOTO = { w: 1080, h: 744 };
const FOOTER = 1222;
const EDGE = 60;

export const SITE = 'ayam.hubbit.city';

/** Isi kartu hasil yang tampil di layar dan dibagikan. */
export interface Facts {
  title: string;
  cause: string;
  /** Hari yang sudah dilewati sebelum ronde ini. Kosong atau nol berarti hanya detiknya yang ditulis. */
  days?: number;
  seconds: number;
  won: boolean;
  notes: string[];
  trail: readonly Mark[];
  /** Pemain lain yang dikalahkan, dari yang bertahan paling lama. Kalau ada, menggantikan jejak ronde. */
  rivals?: readonly string[];
}

const INK = '#173b36';
const PLATE = '#f5ead2';
const YOLK = '#f5aa24';
const SIGN = "'Avenir Next Condensed', 'Roboto Condensed', 'Arial Narrow', sans-serif-condensed, sans-serif";
const PLAIN = 'system-ui, sans-serif';
const TINT: Record<Mark, string | null> = { safe: '#27695b', open: '#ffdf7e', chase: '#e07a1f', hurt: '#b93224', eaten: INK, none: null };

type Pen = CanvasRenderingContext2D;

/** Kecilkan huruf sampai muat satu baris. */
function fit(g: Pen, text: string, width: number, size: number, font: (size: number) => string): void {
  g.font = font(size);
  const wide = g.measureText(text).width;
  if (wide > width) g.font = font(Math.floor((size * width) / wide));
}

/** Judul di batas foto dan panel, supaya muka ayam dan pemainnya tidak tertutup. */
function title(g: Pen, text: string): void {
  fit(g, text, CARD.w - EDGE * 2, 124, (size) => `800 ${size}px/1 ${SIGN}`);
  g.textAlign = 'center';
  g.lineJoin = 'round';
  g.lineWidth = 28;
  g.strokeStyle = INK;
  g.fillStyle = PLATE;
  g.strokeText(text, CARD.w / 2, PHOTO.h + 34);
  g.fillText(text, CARD.w / 2, PHOTO.h + 34);
}

function trail(g: Pen, marks: readonly Mark[], y: number): void {
  const gap = 12;
  const w = (CARD.w - EDGE * 2 - gap * (marks.length - 1)) / marks.length;
  marks.forEach((m, i) => {
    const x = EDGE + i * (w + gap);
    const tint = TINT[m];
    g.beginPath();
    g.roundRect(x + 3, y + 3, w - 6, 58, 12);
    g.lineWidth = 6;
    g.setLineDash(tint ? [] : [12, 9]);
    g.strokeStyle = tint ? INK : '#7c8f83';
    if (tint) {
      g.fillStyle = tint;
      g.fill();
    }
    g.stroke();
    g.setLineDash([]);
    if (m !== 'eaten') return;
    // Silang di tempat ditelan, supaya tidak bergantung pada warna.
    g.strokeStyle = PLATE;
    g.lineWidth = 9;
    g.lineCap = 'round';
    const cx = x + w / 2;
    g.beginPath();
    for (const s of [1, -1]) {
      g.moveTo(cx - 13, y + 32 - 13 * s);
      g.lineTo(cx + 13, y + 32 + 13 * s);
    }
    g.stroke();
  });
}

/** Nama-nama yang dikalahkan, paling banyak dua baris. Hurufnya mengecil kalau pemainnya banyak. */
function rivals(g: Pen, names: readonly string[]): void {
  g.fillStyle = INK;
  g.font = `600 40px ${PLAIN}`;
  g.fillText('Ngalahin', EDGE, 1108);
  const width = CARD.w - EDGE * 2;
  let size = 72;
  let lines: string[];
  do {
    size -= 2;
    g.font = `800 ${size}px ${SIGN}`;
    lines = [];
    names.forEach((name, i) => {
      const word = name + (i < names.length - 1 ? ',' : '');
      const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
      if (lines.length && g.measureText(joined).width <= width) lines[lines.length - 1] = joined;
      else lines.push(word);
    });
  } while (size > 20 && (lines.length > 2 || (lines.length > 1 && size > 44)));
  lines.forEach((line, i) => g.fillText(line, EDGE, lines.length > 1 ? 1150 + i * 46 : 1180));
}

/** Angka besar lama bertahan, misalnya "5 hari 77 detik". Mengembalikan tepi kanannya. */
function tally(g: Pen, f: Facts): number {
  const parts: [number, string][] = [[f.seconds, 'detik']];
  if (f.days) parts.unshift([f.days, 'hari']);
  const write = (big: number): number => {
    let x = EDGE - 6;
    let edge = x;
    for (const [count, unit] of parts) {
      g.font = `800 ${big}px ${SIGN}`;
      g.fillText(String(count), x, 1058);
      x += g.measureText(String(count)).width + big * 0.07;
      g.font = `800 ${big * 0.33}px ${SIGN}`;
      g.fillText(unit, x, 1058);
      edge = x + g.measureText(unit).width;
      x = edge + big * 0.14;
    }
    return edge;
  };
  if (!f.days) return write(222);
  // Ukur dulu di luar kanvas, lalu kecilkan kalau angkanya panjang, supaya keterangannya tetap kebagian tempat.
  g.save();
  g.translate(0, CARD.h * 2);
  const wide = write(176);
  g.restore();
  return write(176 * Math.min(1, 640 / wide));
}

export function drawCard(photo: CanvasImageSource, f: Facts): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width: CARD.w, height: CARD.h });
  const g = canvas.getContext('2d')!;
  g.fillStyle = PLATE;
  g.fillRect(0, 0, CARD.w, CARD.h);
  g.drawImage(photo, 0, 0, PHOTO.w, PHOTO.h);
  g.fillStyle = INK;
  g.fillRect(0, PHOTO.h, CARD.w, 10);
  title(g, f.title);

  g.textAlign = 'left';
  g.fillStyle = INK;
  fit(g, f.cause, CARD.w - EDGE * 2, 48, (s) => `600 ${s}px ${PLAIN}`);
  g.fillText(f.cause, EDGE, 862);

  const x = Math.max(570, tally(g, f) + 40);
  const [size, step] = f.notes.length > 3 ? [38, 47] : [46, 62];
  f.notes.forEach((note, i) => {
    fit(g, note, CARD.w - EDGE - x, size, (s) => `600 ${s}px ${PLAIN}`);
    g.fillText(note, x, 1058 - (f.notes.length - 1 - i) * step);
  });

  if (f.rivals) rivals(g, f.rivals);
  else {
    trail(g, f.trail, 1096);
    g.fillStyle = INK;
    g.font = `600 40px ${PLAIN}`;
    g.fillText('Pagi', EDGE, 1203);
    g.textAlign = 'right';
    g.fillText('Magrib', CARD.w - EDGE, 1203);
  }

  g.textAlign = 'right';
  g.fillStyle = INK;
  g.fillRect(0, FOOTER, CARD.w, CARD.h - FOOTER);
  g.fillStyle = YOLK;
  g.font = `800 68px ${SIGN}`;
  g.fillText(SITE, CARD.w - EDGE, FOOTER + 87);
  g.textAlign = 'left';
  g.fillStyle = PLATE;
  g.fillText('Awas Ayam!', EDGE, FOOTER + 87);
  return canvas;
}
