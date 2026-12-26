import { createHmac } from 'node:crypto';
import type { ServerMessage } from '@ayam/game/protocol';
import { expect, it } from 'vitest';
import { Lobby } from '../src/lobby.ts';
import type { Member, Room } from '../src/room.ts';

const voice = { url: 'ws://suara.test', key: 'kunci', secret: 'rahasia' };
const read = (token: string) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());

function open(server: typeof voice | null) {
  const lobby = new Lobby(5, (e) => { throw e; }, server);
  const enter = (code?: string) => {
    const got: ServerMessage[] = [];
    const peer = { send: (s: string) => void got.push(JSON.parse(s)), close() {}, pending: 0 };
    const seat = lobby.enter(code ? { t: 'join', code, name: '', food: 'rice' } : { t: 'create', name: '', food: 'rice', place: 'halaman' }, peer) as { room: Room; member: Member };
    const ask = () => {
      got.length = 0;
      seat.room.speak(seat.member);
      const m = got.find((o) => o.t === 'voice');
      return m?.t === 'voice' ? m : null;
    };
    return { ...seat, got, ask };
  };
  return { lobby, enter };
}

it('memberi izin mikrofon saja, ke ruang suara yang sama untuk satu ruangan', () => {
  const { lobby, enter } = open(voice);
  const a = enter();
  expect(a.got[0]).toMatchObject({ t: 'hello', voice: true });
  const b = enter(a.room.code);
  const other = enter();
  const [pa, pb, po] = [a, b, other].map((p) => p.ask()!);
  expect(pa.url).toBe(voice.url);
  const [head, body, sign] = pa.token.split('.');
  expect(sign).toBe(createHmac('sha256', voice.secret).update(`${head}.${body}`).digest('base64url'));
  const [ca, cb, co] = [pa, pb, po].map((p) => read(p.token));
  expect(ca).toMatchObject({ iss: 'kunci', sub: String(a.member.id), video: { roomJoin: true, canPublishSources: ['microphone'], canPublishData: false } });
  expect(ca.exp - ca.nbf).toBeLessThan(180);
  expect(cb.video.room).toBe(ca.video.room);
  expect(cb.sub).not.toBe(ca.sub);
  expect(co.video.room).not.toBe(ca.video.room);
  expect(ca.video.room).not.toContain(a.room.code);
  lobby.close();
});

it('memberi izin di tengah permainan, dan tidak sama sekali kalau server suara tidak dipasang', () => {
  const on = open(voice);
  const a = on.enter();
  on.enter(a.room.code);
  const before = read(a.ask()!.token).video.room;
  expect(a.room.start(a.member)).toBeNull();
  expect(a.room.phase).toBe('day');
  expect(read(a.ask()!.token).video.room).toBe(before);
  on.lobby.close();

  const off = open(null);
  const b = off.enter();
  expect(b.got[0]).not.toHaveProperty('voice');
  expect(b.ask()).toBeNull();
  off.lobby.close();
});
