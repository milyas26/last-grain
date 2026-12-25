import { parse, type Point } from './tally';

interface Env {
  HITUNG: { writeDataPoint(point: Point): void };
}

/** Berkas game dilayani langsung oleh Cloudflare. Kode ini hanya jalan untuk alamat yang bukan berkas. */
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/api/hitung') return new Response('Tidak ada di sini.', { status: 404 });
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
    if (!(Number(request.headers.get('Content-Length')) <= 4096)) return new Response(null, { status: 413 });
    // Alamat IP, negara, dan jenis perangkat sengaja tidak dicatat.
    for (const point of parse(await request.text())) env.HITUNG.writeDataPoint(point);
    return new Response(null, { status: 204 });
  },
};
