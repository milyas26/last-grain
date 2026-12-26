import { PLACE_CHOICES } from '@ayam/game/places';
import { FOODS, NET, type ClientMessage, type FoodName, type Press } from '@ayam/game/protocol';

const unit = (n: unknown): number | null => (typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(-1, n)) : null);
const count = (n: unknown): n is number => Number.isSafeInteger(n) && (n as number) >= 0;
const text = (s: unknown, max: number): s is string => typeof s === 'string' && s.length <= max;

/** Buang karakter kendali dan pembalik arah tulisan, supaya nama tidak bisa merusak tampilan orang lain. */
export function cleanName(raw: unknown): string {
  if (!text(raw, 200)) return '';
  const plain = raw.normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').replace(/\p{M}{3,}/gu, '').trim();
  return [...plain].slice(0, NET.nameMax).join('').trim();
}

const foodOf = (raw: unknown): FoodName => FOODS.find((f) => f === raw) ?? 'rice';

function presses(raw: unknown): Press[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > NET.batch) return null;
  const list: Press[] = [];
  for (const one of raw) {
    if (!Array.isArray(one)) return null;
    const x = unit(one[0]);
    const y = unit(one[1]);
    if (x === null || y === null || !count(one[2])) return null;
    list.push([x, y, one[2]]);
  }
  return list;
}

/** Pesan dari internet. Apa pun yang tidak dikenal menjadi null. */
export function parse(raw: string): ClientMessage | null {
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  switch (m.t) {
    case 'create':
      return { t: 'create', name: cleanName(m.name), food: foodOf(m.food), place: PLACE_CHOICES.find((p) => p === m.place) ?? 'halaman' };
    case 'join':
      return text(m.code, 16) ? { t: 'join', code: m.code.trim().toUpperCase(), name: cleanName(m.name), food: foodOf(m.food) } : null;
    case 'wear': {
      const food = FOODS.find((f) => f === m.food);
      return food ? { t: 'wear', food } : null;
    }
    case 'place': {
      const place = PLACE_CHOICES.find((p) => p === m.place);
      return place ? { t: 'place', place } : null;
    }
    case 'back':
      return text(m.code, 16) && text(m.key, 64) ? { t: 'back', code: m.code.toUpperCase(), key: m.key } : null;
    case 'input': {
      const a = presses(m.a);
      return a && count(m.seq) ? { t: 'input', seq: m.seq, a } : null;
    }
    case 'ping':
      return count(m.n) ? { t: 'ping', n: m.n } : null;
    case 'start':
    case 'voice':
    case 'leave':
      return { t: m.t };
    default:
      return null;
  }
}
