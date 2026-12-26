import websocket from '@fastify/websocket';
import type { ServerMessage } from '@ayam/game/protocol';
import type { FastifyInstance } from 'fastify';
import { Lobby, refuse } from './lobby.ts';
import { parse } from './messages.ts';
import type { Member, Peer, Room } from './room.ts';
import type { VoiceServer } from './voice.ts';

export interface SocketOptions {
  /** Situs yang boleh menyambung. */
  origins: readonly string[];
  maxRooms: number;
  maxPerIp: number;
  /** Kosong berarti tanpa suara. */
  voice?: VoiceServer;
}

/** Game yang sedang dikembangkan di laptop, di port mana pun. */
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1):\d+$/;
/** Pesan per detik yang masih wajar, dan tabungan untuk yang datang bergerombol. */
const RATE = 60;
const BURST = 180;
/** Gagal masuk sebanyak ini memutus sambungan, supaya kode ruangan tidak bisa ditebak-tebak. */
const MAX_REFUSED = 8;
const ENTER_MS = 15_000;
const HEARTBEAT_MS = 8_000;

export async function rooms(server: FastifyInstance, o: SocketOptions): Promise<void> {
  const lobby = new Lobby(o.maxRooms, (err, room) => server.log.error({ err, room: room.code }, 'ruangan rusak dan ditutup'), o.voice);
  const perIp = new Map<string, number>();
  server.decorate('lobby', lobby);

  await server.register(websocket, {
    options: { maxPayload: 1024 },
    preClose(done) {
      lobby.close();
      for (const client of this.websocketServer.clients) client.close(1001);
      this.websocketServer.close(() => done());
    },
  });

  server.get('/main', {
    websocket: true,
    preValidation: async (request, reply) => {
      const { origin } = request.headers;
      if (origin && !o.origins.includes(origin) && !LOCAL.test(origin)) return reply.code(403).send();
      if ((perIp.get(request.ip) ?? 0) >= o.maxPerIp) return reply.code(429).send();
    },
  }, (socket, request) => {
    const { ip } = request;
    perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
    const peer: Peer = {
      send: (text) => socket.send(text),
      close: () => socket.terminate(),
      get pending() {
        return socket.bufferedAmount;
      },
    };
    let seat: { room: Room; member: Member } | null = null;
    let refused = 0;
    let budget = BURST;
    let since = performance.now();
    let heard = true;

    const tooSlow = setTimeout(() => seat ?? socket.close(1008), ENTER_MS);
    const heartbeat = setInterval(() => {
      if (!heard) return socket.terminate();
      heard = false;
      socket.ping();
    }, HEARTBEAT_MS);
    const no = (why: Parameters<typeof refuse>[0]) => {
      socket.send(refuse(why));
      if (++refused >= MAX_REFUSED) socket.close(1008);
    };

    socket.on('pong', () => (heard = true));
    socket.on('error', (err) => request.log.debug({ err }, 'sambungan bermasalah'));
    socket.on('close', () => {
      clearTimeout(tooSlow);
      clearInterval(heartbeat);
      const n = (perIp.get(ip) ?? 1) - 1;
      if (n > 0) perIp.set(ip, n);
      else perIp.delete(ip);
      seat?.room.detach(seat.member, peer);
    });
    socket.on('message', (data, binary) => {
      heard = true;
      const now = performance.now();
      budget = Math.min(BURST, budget + ((now - since) / 1000) * RATE) - 1;
      since = now;
      if (budget < 0) return socket.close(1008);
      const m = binary ? null : parse(data.toString());
      if (!m) return no('pesan-salah');
      // Diusir atau digantikan sambungan baru.
      if (seat && seat.member.peer !== peer) seat = null;

      switch (m.t) {
        case 'ping':
          return socket.send(JSON.stringify({ t: 'pong', n: m.n } satisfies ServerMessage));
        case 'create':
        case 'join':
        case 'back': {
          if (seat) return no('pesan-salah');
          const got = lobby.enter(m, peer);
          if (typeof got === 'string') return no(got);
          seat = got;
          return;
        }
        case 'input':
          return seat?.room.press(seat.member, m.seq, m.a);
        case 'wear':
          return seat?.room.wear(seat.member, m.food);
        case 'place':
          return seat?.room.travel(seat.member, m.place);
        case 'voice':
          return seat?.room.speak(seat.member);
        case 'start': {
          const why = seat ? seat.room.start(seat.member) : 'pesan-salah';
          return why ? no(why) : undefined;
        }
        case 'leave':
          seat?.room.remove(seat.member);
          seat = null;
      }
    });
  });
}

declare module 'fastify' {
  interface FastifyInstance {
    lobby: Lobby;
  }
}
