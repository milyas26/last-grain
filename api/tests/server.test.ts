import type { FastifyInstance } from 'fastify';
import { afterEach, expect, it } from 'vitest';
import { createServer } from '../src/server.ts';
import type { SocketOptions } from '../src/socket.ts';
import { connect } from './bot.ts';

let server: FastifyInstance;

async function open(limits: Partial<SocketOptions> = {}): Promise<string> {
  server = await createServer({}, limits);
  const http = await server.listen({ host: '127.0.0.1', port: 0 });
  return `${http.replace('http', 'ws')}/main`;
}
const until = async (ok: () => unknown) => {
  for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
  expect(ok()).toBeTruthy();
};

afterEach(() => server.close());

it('bikin ruangan, ajak teman, main, putus, lalu masuk lagi lewat sambungan sungguhan', async () => {
  const url = await open();
  const a = await connect(url);
  a.bot.send({ t: 'create', name: 'Ani', food: 'corn', place: 'halaman' });
  await until(() => a.bot.room);
  const { code } = a.bot.room!;
  expect(code).toMatch(/^[B-DF-HJ-NP-TV-XZ2-9]{5}$/);

  const b = await connect(url);
  b.bot.send({ t: 'join', code: code.toLowerCase(), name: 'Budi', food: 'bread' });
  await until(() => a.bot.room!.members.length === 2);
  a.bot.send({ t: 'start' });
  await until(() => a.bot.gaps.length > 3 && b.bot.sim);
  expect((await server.inject('/sehat')).json()).toEqual({ ok: true, ruangan: 1 });

  b.socket.close();
  await until(() => a.bot.room!.members[1].on === false);
  const c = await connect(url);
  c.bot.send({ t: 'back', code, key: b.bot.key });
  await until(() => a.bot.room!.members[1].on && c.bot.sim);
  expect(c.bot.you).toBe(b.bot.you);

  a.bot.send({ t: 'leave' });
  c.bot.send({ t: 'leave' });
  await until(() => server.lobby.rooms.size === 0);
});

it('menolak situs lain, kode yang salah, dan sambungan yang kebanyakan', async () => {
  const url = await open({ maxPerIp: 2, maxRooms: 1 });
  await expect(server.injectWS('/main', { headers: { origin: 'https://jahat.test' } })).rejects.toThrow('403');
  const a = await connect(url);
  const b = await connect(url);
  await expect(connect(url)).rejects.toThrow();
  a.bot.send({ t: 'join', code: 'ZZZZZ', name: '', food: 'rice' });
  await until(() => a.bot.refusals[0] === 'tidak-ada');
  a.bot.send({ t: 'create', name: '', food: 'rice', place: 'halaman' });
  await until(() => a.bot.room);
  for (let i = 0; i < 9; i++) if (b.socket.readyState === 1) b.bot.send({ t: 'create', name: '', food: 'rice', place: 'halaman' });
  await until(() => b.socket.readyState === 3);
  expect(b.bot.refusals[0]).toBe('server-penuh');
  // Tempatnya kosong lagi setelah yang satu diputus.
  (await connect(url)).socket.close();
});

it('memutus yang membanjiri, tanpa mengganggu yang lain', async () => {
  const url = await open();
  const a = await connect(url);
  const b = await connect(url);
  a.bot.send({ t: 'create', name: '', food: 'rice', place: 'halaman' });
  for (let i = 0; i < 400; i++) b.bot.send({ t: 'ping', n: i });
  await until(() => b.socket.readyState === 3);
  await until(() => a.bot.room);
  expect(a.socket.readyState).toBe(1);

  const c = await connect(url);
  c.socket.send('x'.repeat(5000));
  await until(() => c.socket.readyState === 3);
});
