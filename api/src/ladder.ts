import { rmSync } from 'node:fs';
import { FOODS, type FoodName } from '@ayam/game/protocol';
import type { FastifyInstance } from 'fastify';
import { cleanName } from './messages.ts';
import { allowed } from './origin.ts';
import { Scores } from './scores.ts';

export interface LadderOptions {
  origins: readonly string[];
  /** File SQLite. Kosong berarti skornya hanya di memori, untuk mencoba di laptop. */
  scoreFile?: string;
  /** Permintaan per menit dari satu alamat. Satu sekolah bisa berbagi alamat, jadi longgar. */
  scoresPerMinute: number;
}

const DAY_MS = 86_400_000;
const key = { type: 'string', pattern: '^[0-9a-f]{32}$' } as const;
const code = { type: 'string', maxLength: 120 } as const;
const body = (properties: object, required: string[]) => ({ schema: { body: { type: 'object', properties: { key, ...properties }, required: ['key', ...required] } } });

export async function ladder(server: FastifyInstance, o: LadderOptions): Promise<void> {
  const scores = new Scores(o.scoreFile ?? ':memory:');
  const hits = new Map<string, number>();
  const forget = setInterval(() => hits.clear(), 60_000).unref();
  const tidy = () => {
    try {
      // Tujuh salinan bergantian, satu per hari dalam seminggu.
      const copy = o.scoreFile ? `${o.scoreFile}.${new Date().getDay()}` : null;
      if (copy) rmSync(copy, { force: true });
      scores.tidy(copy);
    } catch (err) {
      server.log.error({ err }, 'salinan peringkat gagal dibuat');
    }
  };
  tidy();
  const daily = setInterval(tidy, DAY_MS).unref();
  server.addHook('onClose', async () => {
    clearInterval(forget);
    clearInterval(daily);
    scores.close();
  });

  await server.register(async (routes) => {
    routes.addHook('onRequest', async (request, reply) => {
      const { origin } = request.headers;
      if (!origin || !allowed(origin, o.origins)) return reply.code(403).send();
      reply.headers({ 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'origin' });
      if (request.method === 'OPTIONS') return reply.code(204).send();
      const n = (hits.get(request.ip) ?? 0) + 1;
      hits.set(request.ip, n);
      if (n > o.scoresPerMinute) return reply.code(429).send();
    });
    for (const path of ['/', '/*']) routes.options(path, async () => null);

    routes.post<{ Body: { key: string; day: number; pass?: string } }>('/mulai', body({ day: { type: 'integer', minimum: 1, maximum: 999 }, pass: code }, ['day']), async ({ body: b }, reply) => {
      const ticket = scores.begin(b.key, b.day, b.pass ?? null);
      return ticket ? { ticket } : reply.code(403).send();
    });

    routes.post<{ Body: { key: string; ticket: string; time: number; food: FoodName; name?: string } }>('/', body({ ticket: code, time: { type: 'integer', minimum: 0 }, food: { enum: FOODS }, name: { type: 'string', maxLength: 200 } }, ['ticket', 'time', 'food']), async ({ body: b }, reply) => {
      return scores.submit(b.key, { ticket: b.ticket, time: b.time, food: b.food, name: cleanName(b.name) }) ?? reply.code(403).send();
    });

    routes.post<{ Body: { key: string; name: string } }>('/nama', body({ name: { type: 'string', maxLength: 200 } }, ['name']), async ({ body: b }, reply) => {
      const name = cleanName(b.name);
      if (!name) return reply.code(400).send();
      scores.rename(b.key, name);
      return { name };
    });

    routes.post<{ Body: { key: string } }>('/papan', body({}, []), async ({ body: b }) => scores.boards(b.key));
  }, { prefix: '/skor' });
}
