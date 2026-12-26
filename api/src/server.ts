import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { rooms, type SocketOptions } from './socket.ts';

const DEFAULTS: SocketOptions = {
  origins: ['https://ayam.hubbit.city', 'http://localhost:5173', 'http://localhost:5178', 'http://localhost:5179'],
  maxRooms: 200,
  maxPerIp: 30,
};

export async function createServer(options: FastifyServerOptions = {}, limits: Partial<SocketOptions> = {}): Promise<FastifyInstance> {
  const server = Fastify({ bodyLimit: 4096, ...options });
  await rooms(server, { ...DEFAULTS, ...limits });
  // Dipakai Docker dan pemantau untuk tahu servernya hidup.
  server.get('/sehat', () => ({ ok: true, ruangan: server.lobby.rooms.size }));
  return server;
}
