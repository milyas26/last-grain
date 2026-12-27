import { encode, toScore, type Round } from '@ayam/game/challenge';
import type { FoodName } from '@ayam/game/protocol';
import type { Result } from '@ayam/game/simulation';
import type { Mark } from '@ayam/game/trail';
import { isIos } from './install';

const BOX: Record<Mark, string> = { safe: '🟩', open: '🟨', chase: '🟧', hurt: '🟥', eaten: '🐔', none: '⬜' };

/** Hari yang sudah dilewati sebelum ronde ini. Tantangan cuma satu ronde, jadi tidak punya hari sebelumnya. */
export const daysBefore = (round: Round, dared: boolean): number => (round.daily || dared ? 0 : round.day - 1);

export function shareText(r: Result, round: Round, tries: number, food: FoodName, base: string, days = 0): string {
  const name = round.daily ? `Tantangan #${round.daily}` : `Hari ${round.day}${round.relaxed ? ' (santai)' : ''}`;
  const friends = r.friends ? ` bareng ${r.friends} teman` : '';
  const story = r.won ? `Aku selamat sampai magrib${friends}!` : `Aku bertahan ${days ? `${days} hari ` : ''}${Math.floor(r.time)} detik, terus ditelan ${r.hen?.rooster ? 'jago' : 'ayam'}.`;
  return [
    `Awas Ayam! · ${name}`,
    story + (tries > 1 ? ` Percobaan ke-${tries}.` : ''),
    r.trail.map((m) => BOX[m]).join(''),
    `Kalahin aku: ${base}?lawan=${encode({ round, score: toScore(r), food })}`,
  ].join('\n');
}

export type Shared = 'sent' | 'saved' | 'copied' | 'cancelled' | 'failed';

function download(card: File): void {
  const url = URL.createObjectURL(card);
  Object.assign(document.createElement('a'), { href: url, download: card.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Unduh kartunya. Di iPhone lewat menu bagikan berisi gambar saja, karena hanya dari sana gambar bisa masuk ke Foto. */
export async function save(card: File): Promise<Shared> {
  if (isIos(navigator.userAgent, navigator.maxTouchPoints) && navigator.canShare?.({ files: [card] })) {
    try {
      await navigator.share({ files: [card] });
      return 'sent';
    } catch (error) {
      if ((error as DOMException).name === 'AbortError') return 'cancelled';
    }
  }
  download(card);
  return 'saved';
}

/** Di HP membuka menu bagikan bawaan berisi kartunya. Di laptop kartunya diunduh dan teksnya disalin. */
export async function share(text: string, card: File | null = null): Promise<Shared> {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share(card && navigator.canShare?.({ files: [card] }) ? { files: [card], text } : { text });
      return 'sent';
    } catch (error) {
      if ((error as DOMException).name === 'AbortError') return 'cancelled';
    }
  }
  const copied = await navigator.clipboard?.writeText(text).then(() => true, () => false);
  if (card) {
    download(card);
    return 'saved';
  }
  return copied ? 'copied' : 'failed';
}

/** Teks kartu podium main bareng, dari sisi pemain yang membagikan. */
export function podiumText(place: number, players: number, winner: string, base: string): string {
  const story = place === 1 ? `Aku juara dari ${players} pemain!` : `Aku peringkat ${place} dari ${players} pemain. Juaranya ${winner}.`;
  return ['Awas Ayam! · Main bareng', story, `Berani lawan ${place === 1 ? 'aku' : 'kami'}? ${base}`].join('\n');
}
