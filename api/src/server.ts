import { dailyNumber } from '@ayam/game/challenge';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';

export function createServer(options: FastifyServerOptions = {}): FastifyInstance {
  const server = Fastify({ bodyLimit: 4096, ...options });
  // Dipakai Docker dan pemantau untuk tahu servernya hidup.
  server.get('/sehat', () => ({ ok: true, harian: dailyNumber(Date.now()) }));
  return server;
}
