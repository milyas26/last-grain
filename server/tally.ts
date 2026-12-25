export type Point = { blobs: [string, string]; doubles: [number] };

const LABELS: Record<string, string[]> = {
  kunjungan: ['langsung', 'tautan'],
  semenit: [''],
  lama: [''],
  mulai: ['harian', 'biasa', 'tantangan'],
  menang: ['harian', 'biasa', 'tantangan'],
  kalah: ['harian', 'biasa', 'tantangan'],
  bagikan: ['harian', 'biasa', 'tantangan'],
};

/** Hanya nama, label, dan angka yang dikenal yang lolos. Sisanya dibuang. */
export function parse(body: string): Point[] {
  let list: unknown;
  try {
    list = JSON.parse(body);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const points: Point[] = [];
  for (const entry of list.slice(0, 50)) {
    if (!Array.isArray(entry)) continue;
    const [name, label, value] = entry as unknown[];
    if (typeof name !== 'string' || !Object.hasOwn(LABELS, name) || typeof label !== 'string' || !LABELS[name].includes(label)) continue;
    if (typeof value !== 'number' || !(value >= 0 && value <= 86_400)) continue;
    points.push({ blobs: [name, label], doubles: [value] });
  }
  return points;
}
