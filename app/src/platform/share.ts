import { encode, toScore, type Round } from '@ayam/game/challenge';
import type { Result } from '@ayam/game/simulation';
import type { Mark } from '@ayam/game/trail';

const BOX: Record<Mark, string> = { safe: '🟩', open: '🟨', chase: '🟧', hurt: '🟥', eaten: '🐔', none: '⬜' };

export function shareText(r: Result, round: Round, tries: number, base: string): string {
  const name = round.daily ? `Tantangan #${round.daily}` : `Hari ${round.day}${round.relaxed ? ' (santai)' : ''}`;
  const friends = r.friends ? ` bareng ${r.friends} teman` : '';
  const story = r.won ? `Aku selamat sampai magrib${friends}!` : `Aku bertahan ${Math.floor(r.time)} detik, terus ditelan ${r.hen?.rooster ? 'jago' : 'ayam'}.`;
  return [
    `The Last Grain · ${name}`,
    story + (tries > 1 ? ` Percobaan ke-${tries}.` : ''),
    r.trail.map((m) => BOX[m]).join(''),
    `Kalahin aku: ${base}?lawan=${encode({ round, score: toScore(r) })}`,
  ].join('\n');
}

export type Shared = 'sent' | 'copied' | 'cancelled' | 'failed';

/** Di HP membuka menu bagikan bawaan. Di laptop menyalin ke papan klip. */
export async function share(text: string): Promise<Shared> {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ text });
      return 'sent';
    } catch (error) {
      if ((error as DOMException).name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
