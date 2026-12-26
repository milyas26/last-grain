import { createHmac } from 'node:crypto';

/** Server suara (LiveKit). Terpisah dari server game, jadi kalau mati permainannya tetap jalan. */
export interface VoiceServer {
  /** Alamat yang dihubungi HP, misalnya wss://suara.contoh.com. */
  url: string;
  key: string;
  secret: string;
}

/** Cukup untuk menyambung. Setelah itu LiveKit memperbarui izinnya sendiri. */
const VALID = 120;

const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

/** Izin masuk satu ruang suara: hanya mikrofon, tanpa video dan tanpa kirim data. */
export function pass(server: VoiceServer, room: string, who: number, now = Date.now()): string {
  const at = Math.floor(now / 1000);
  const body = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({
    iss: server.key,
    sub: String(who),
    nbf: at - 5,
    exp: at + VALID,
    video: { roomJoin: true, room, canSubscribe: true, canPublish: true, canPublishSources: ['microphone'], canPublishData: false },
  })}`;
  return `${body}.${createHmac('sha256', server.secret).update(body).digest('base64url')}`;
}
