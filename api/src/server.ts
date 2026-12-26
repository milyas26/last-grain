import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { ladder, type LadderOptions } from './ladder.ts';
import { rooms, type SocketOptions } from './socket.ts';

type Limits = SocketOptions & LadderOptions;

const DEFAULTS: Limits = {
  origins: ['https://ayam.hubbit.city'],
  maxRooms: 200,
  maxPerIp: 30,
  scoresPerMinute: 120,
};

export async function createServer(options: FastifyServerOptions = {}, limits: Partial<Limits> = {}): Promise<FastifyInstance> {
  const server = Fastify({ bodyLimit: 4096, ...options });
  const o = { ...DEFAULTS, ...limits };
  await rooms(server, o);
  await ladder(server, o);
  // Dipakai Docker dan pemantau untuk tahu servernya hidup.
  server.get('/sehat', () => ({ ok: true, ruangan: server.lobby.rooms.size }));
  return server;
}
