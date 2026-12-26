import { createServer } from './server.ts';

const { HOST = '127.0.0.1', PORT = '3000', ORIGINS, TRUST_PROXY, MAX_ROOMS } = process.env;

const server = await createServer(
  // Tanpa TRUST_PROXY, semua pemain di belakang Caddy terlihat datang dari satu alamat.
  { logger: true, trustProxy: TRUST_PROXY === '1' },
  {
    ...(ORIGINS && { origins: ORIGINS.split(',').map((s) => s.trim()) }),
    ...(MAX_ROOMS && { maxRooms: Number(MAX_ROOMS) }),
  },
);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => void server.close().then(() => process.exit(0)));
}

await server.listen({ host: HOST, port: Number(PORT) });
