import { expect, it } from 'vitest';
import { createServer } from '../src/server.ts';

it('menjawab tanda hidup memakai aturan dari game', async () => {
  const server = createServer();
  const reply = await server.inject('/sehat');
  expect(reply.statusCode).toBe(200);
  expect(reply.json()).toEqual({ ok: true, harian: expect.any(Number) });
  await server.close();
});
