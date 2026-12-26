import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fullOf } from '@ayam/game/challenge';
import { pointsOf, spotOf } from '@ayam/game/ladder';
import { afterEach, expect, it } from 'vitest';
import { Scores } from '../src/scores.ts';
import { createServer } from '../src/server.ts';

const key = (n: number) => n.toString(16).padStart(32, '0');
let now = Date.UTC(2026, 11, 27, 3);
const open = (file = ':memory:') => new Scores(file, () => now);
/** Main satu hari sungguhan: ambil tiket, tunggu, kirim. */
function play(s: Scores, k: string, name: string, day: number, time: number, pass: string | null = null) {
  const ticket = s.begin(k, day, pass)!;
  now += time * 100;
  return s.submit(k, { ticket, time, food: 'rice', name });
}
const cleanup: (() => unknown)[] = [];
afterEach(async () => {
  for (const f of cleanup.splice(0)) await f();
});

it('nilai naik terus dari hari ke hari, dan bisa dibaca balik', () => {
  expect(pointsOf(1, fullOf(1))).toBe(pointsOf(2, 0));
  expect(spotOf(pointsOf(3, 421))).toEqual({ day: 3, time: 421 });
  expect(spotOf(0)).toEqual({ day: 1, time: 0 });
});

it('mengurutkan dari yang terjauh, satu baris per HP, dan yang duluan menang kalau seri', () => {
  const s = open();
  expect(play(s, key(1), 'Ani', 1, 300)).toMatchObject({ today: 1, ever: 1, pass: null });
  expect(play(s, key(2), 'Budi', 1, 300)).toMatchObject({ today: 2 });
  expect(play(s, key(2), 'Budi', 1, 400)).toMatchObject({ today: 1 });
  expect(play(s, key(2), 'Budi', 1, 100)).toMatchObject({ today: 1 });
  const { today } = s.boards(key(1));
  expect(today.top.map((r) => [r.place, r.name, r.points, r.me])).toEqual([[1, 'Budi', 400, false], [2, 'Ani', 300, true]]);
  expect(today.mine?.place).toBe(2);
});

it('nama boleh sama, dan ganti nama berlaku di semua papan', () => {
  const s = open();
  play(s, key(1), 'Ani', 1, 300);
  play(s, key(2), 'Ani', 1, 200);
  s.rename(key(2), 'Citra');
  for (const board of Object.values(s.boards(key(2)))) expect(board.top.map((r) => r.name)).toEqual(['Ani', 'Citra']);
});

it('hari berikutnya butuh bukti lolos milik HP yang sama', () => {
  const s = open();
  expect(s.begin(key(1), 2, null)).toBeNull();
  const { pass } = play(s, key(1), '', 1, fullOf(1))!;
  expect(s.begin(key(2), 2, pass)).toBeNull();
  expect(s.begin(key(1), 3, pass)).toBeNull();
  expect(play(s, key(1), 'Ani', 2, 50, pass)).toMatchObject({ ever: 1 });
  expect(s.boards(key(1)).ever.mine?.points).toBe(pointsOf(2, 50));
});

it('menolak waktu yang mustahil dan tiket orang lain atau tiket palsu', () => {
  const s = open();
  const ticket = s.begin(key(1), 1, null)!;
  const send = (k: string, t: string, time: number) => s.submit(k, { ticket: t, time, food: 'rice', name: 'Ani' });
  expect(send(key(1), ticket, 500)).toBeNull();
  now += 3_600_000;
  expect(send(key(2), ticket, 500)).toBeNull();
  expect(send(key(1), ticket.replace(/^1/, '5'), 500)).toBeNull();
  expect(send(key(1), ticket, fullOf(1) + 1)).toBeNull();
  expect(send(key(1), ticket, 500)).not.toBeNull();
});

it('tanpa nama tidak tercatat, dan papan harian kosong lagi besoknya', () => {
  const s = open();
  expect(play(s, key(1), '', 1, 100)).toMatchObject({ today: null, ever: null });
  expect(s.boards(key(1)).ever.top).toEqual([]);
  play(s, key(1), 'Ani', 1, 100);
  now += 86_400_000;
  expect(s.boards(key(1)).today.top).toEqual([]);
  expect(s.boards(key(1)).ever.top).toHaveLength(1);
});

it('skor tetap ada setelah server dinyalakan ulang, dan ada salinannya', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ayam-'));
  cleanup.push(() => rmSync(dir, { recursive: true }));
  const file = join(dir, 'skor.db');
  const first = open(file);
  const { pass } = play(first, key(1), 'Ani', 1, fullOf(1))!;
  first.tidy(`${file}.0`);
  first.close();
  const second = open(file);
  expect(second.boards(key(1)).ever.mine?.name).toBe('Ani');
  expect(second.begin(key(1), 2, pass)).not.toBeNull();
  second.close();
  const copy = open(`${file}.0`);
  expect(copy.boards(key(1)).ever.top).toHaveLength(1);
  copy.close();
  expect(readdirSync(dir)).toContain('skor.db.0');
});

it('lewat HTTP: hanya dari situs sendiri, nama dibersihkan, dan ada batas permintaan', async () => {
  const server = await createServer({}, { scoresPerMinute: 6 });
  cleanup.push(() => server.close());
  const post = (path: string, payload: object, origin = 'https://ayam.hubbit.city') => server.inject({ method: 'POST', url: `/skor${path}`, payload, headers: { origin } });
  expect((await post('/papan', { key: key(1) }, 'https://jahat.test')).statusCode).toBe(403);
  for (const url of ['/skor', '/skor/papan']) {
    const ask = await server.inject({ method: 'OPTIONS', url, headers: { origin: 'https://ayam.hubbit.city' } });
    expect([ask.statusCode, ask.headers['access-control-allow-origin']]).toEqual([204, 'https://ayam.hubbit.city']);
  }
  const { ticket } = (await post('/mulai', { key: key(1), day: 1 })).json();
  expect((await post('', { key: key(1), ticket, time: 5, food: 'corn', name: ' A\u202Eni   <b> ' })).json()).toMatchObject({ today: 1, ever: 1 });
  expect((await post('/papan', { key: key(1) })).json().today.top[0]).toMatchObject({ name: 'A ni <b>', food: 'corn', me: true });
  expect((await post('/nama', { key: key(1), name: '  ' })).statusCode).toBe(400);
  expect((await post('/papan', { key: 'pendek' })).statusCode).toBe(400);
  await post('/papan', { key: key(1) });
  expect((await post('/papan', { key: key(1) })).statusCode).toBe(429);
});
