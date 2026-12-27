import { CREW, PREP, roundOf, ticks } from '@ayam/game/config';
import { NET } from '@ayam/game/protocol';
import { describe, expect, it } from 'vitest';
import { parse } from '../src/messages.ts';
import { Room, type Member, type Peer } from '../src/room.ts';
import { NetBot } from './bot.ts';

interface Seat {
  bot: NetBot;
  peer: Peer & { pending: number; open: boolean };
  member: Member;
}

function sit(room: Room, name = 'Bot', key?: string): Seat {
  const peer = { pending: 0, open: true, send: (text: string) => bot.get(text), close: () => void (peer.open = false) };
  const bot: NetBot = new NetBot((text) => {
    const m = parse(text);
    if (m?.t === 'input') room.press(member as Member, m.seq, m.a);
  });
  const member = key ? room.back(key, peer) : room.join(name, 'rice', peer);
  if (typeof member === 'string') throw new Error(member);
  return { bot, peer, member };
}

function run(room: Room, n: number, seats: Seat[] = []): void {
  for (let i = 0; i < n; i++) {
    if (i % 3 === 0) for (const s of seats) s.bot.play();
    room.tick();
  }
}

function playing(n: number): { room: Room; seats: Seat[] } {
  const room = new Room('BCDFG');
  const seats = Array.from({ length: n }, (_, i) => sit(room, `Bot ${i + 1}`));
  expect(room.start(seats[0].member)).toBeNull();
  room.tick();
  return { room, seats };
}

describe('ruangan', () => {
  it('muat sepuluh orang, dan hanya tuan rumah yang bisa memulai dengan minimal dua orang', () => {
    const room = new Room('BCDFG');
    const a = sit(room);
    expect(room.start(a.member)).toBe('kurang-orang');
    const b = sit(room);
    expect(room.start(b.member)).toBe('bukan-tuan-rumah');
    for (let i = 2; i < NET.maxMembers; i++) sit(room);
    expect(() => sit(room)).toThrow('penuh');
    expect(room.start(a.member)).toBeNull();
    expect(room.start(a.member)).toBe('sedang-main');
    expect(b.bot.room).toMatchObject({ phase: 'day', host: a.member.id });
  });

  it('karakter bisa diganti di ruang tunggu dan terlihat semua orang, tapi tidak selama main', () => {
    const room = new Room('BCDFG');
    const [a, b] = [sit(room), sit(room)];
    const seen = () => b.bot.room!.members[0].food;
    room.wear(a.member, 'worm');
    expect(seen()).toBe('worm');
    room.start(a.member);
    room.wear(a.member, 'chili');
    expect(a.member.food).toBe('worm');
    expect(b.bot.room!.standings.find((s) => s.id === a.member.id)!.food).toBe('worm');
  });

  it('tuan rumah memilih tempat, dan semua HP bermain di tempat yang sama', () => {
    const room = new Room('BCDFG', 'pantai');
    const [a, b] = [sit(room), sit(room)];
    expect(b.bot.room!.place).toBe('pantai');
    room.travel(b.member, 'pasar');
    expect(b.bot.room!.place).toBe('pantai');
    room.travel(a.member, 'sawah');
    expect(b.bot.room!.place).toBe('sawah');
    room.start(a.member);
    room.travel(a.member, 'pasar');
    room.tick();
    expect(a.bot.room!.place).toBe('sawah');
    for (const { bot } of [a, b]) expect(bot.sim!.place.name).toBe('sawah');
  });

  it('tombol tiap HP menggerakkan butirnya sendiri, dan semua HP melihat posisi yang sama', () => {
    const { room, seats: [a, b] } = playing(2);
    const from = a.bot.sim!.survivors.map((w) => w.body.x);
    for (let i = 0; i < 10; i++) {
      room.press(a.member, i * 3 + 1, [[1, 0, 0], [1, 0, 0], [1, 0, 0]]);
      room.press(b.member, i * 3 + 1, [[-1, 0, 0], [-1, 0, 0], [-1, 0, 0]]);
      run(room, 3);
    }
    expect(a.bot.sim!.survivors[0].body.x).toBeGreaterThan(from[0]);
    expect(a.bot.sim!.survivors[1].body.x).toBeLessThan(from[1]);
    expect(b.bot.sim!.survivors.map((w) => w.body)).toEqual(a.bot.sim!.survivors.map((w) => w.body));
    expect(a.bot.ack).toBeGreaterThan(24);
  });

  it('menahan tombol yang dikirim terlalu cepat, tanpa kehilangan lompatan', () => {
    const { room, seats: [a] } = playing(2);
    for (let i = 0; i < 10; i++) room.press(a.member, i * 12 + 1, Array.from({ length: 12 }, (_, j) => [1, 0, i === 0 && j === 0 ? 1 : 0]));
    expect(a.member.queue).toHaveLength(NET.queue);
    run(room, 3);
    expect(a.bot.events).toContain('jump');
    // Tombol lama yang dikirim ulang diabaikan.
    room.press(a.member, 1, [[0, 0, 1]]);
    expect(a.member.queue).toHaveLength(NET.queue - 3);
  });

  it('berhenti kalau HP lama tidak mengirim tombol', () => {
    const { room, seats: [a] } = playing(2);
    room.press(a.member, 1, [[1, 0, 0]]);
    run(room, 12);
    expect(a.bot.sim!.survivors[0].body.vx).toBeGreaterThan(1);
    run(room, 60);
    expect(a.bot.sim!.survivors[0].body.vx).toBe(0);
  });

  it('yang terputus bisa masuk lagi ke butirnya, dan sambungan lamanya diputus', () => {
    const { room, seats: [a, b] } = playing(2);
    run(room, 300, [a, b]);
    room.detach(b.member, b.peer);
    expect(a.bot.room!.members[1].on).toBe(false);
    run(room, NET.hold - 60, [a]);
    const again = sit(room, '', b.bot.key);
    expect(again.bot).toMatchObject({ you: b.bot.you, key: b.bot.key });
    expect(again.bot.sim!.covers.list).toEqual(a.bot.sim!.covers.list);
    expect(again.bot.sim!.crumbs.eaten).toEqual(a.bot.sim!.crumbs.eaten);
    run(room, 120);
    expect(room.members).toHaveLength(2);

    const third = sit(room, '', b.bot.key);
    expect(again.peer.open).toBe(false);
    room.detach(b.member, again.peer);
    expect(third.member.peer).toBe(third.peer);
    expect(() => sit(room, '', 'bukan-kunci')).toThrow('kunci-salah');
  });

  it('lewat dua puluh detik dihitung kalah, dan tuan rumah pindah', () => {
    const { room, seats: [a, b, c] } = playing(3);
    room.detach(a.member, a.peer);
    expect(b.bot.room!.host).toBe(b.member.id);
    const back = sit(room, '', a.bot.key);
    expect(b.bot.room!.host).toBe(a.member.id);
    room.detach(a.member, back.peer);
    run(room, NET.hold, [b, c]);
    expect(b.bot.room!.members.map((m) => m.id)).toEqual([2, 3]);
    expect(b.bot.room!.standings.at(-1)).toMatchObject({ id: 1, name: 'Bot 1', alive: false });
    room.remove(b.member);
    expect(c.bot.room).toMatchObject({ phase: 'over', standings: [{ id: 3, place: 1, alive: true }, {}, {}] });
    expect(c.bot.sim!.survivors.map((w) => w.alive)).toEqual([false, false, true]);
    room.remove(c.member);
    expect(room.empty).toBe(true);
  });

  it('yang telat jadi penonton, lalu ikut di permainan berikutnya', () => {
    const { room, seats: [a, b] } = playing(2);
    run(room, 200);
    const late = sit(room, 'Telat');
    expect(late.bot.sim!.survivors.map((w) => w.id)).toEqual([1, 2]);
    expect(late.bot.sim!.tick).toBe(200 + 1 - PREP);
    while (room.phase !== 'over') run(room, 60);
    expect(late.bot.room).toMatchObject({ phase: 'over', standings: [{ place: 1 }, {}] });
    expect(room.start(a.member)).toBeNull();
    room.tick();
    expect(b.bot.sim!.survivors.map((w) => w.id)).toEqual([1, 2, 3]);
    expect(b.bot.room!.phase).toBe('day');
  });

  it('dari magrib, istirahat, sampai hari berikutnya', () => {
    // Bot bisa saja ditelan, jadi ulangi sampai ada permainan yang lolos hari pertama.
    for (let i = 0; i < 20; i++) {
      const { room, seats } = playing(6);
      run(room, PREP + ticks(roundOf(1)) + 2, seats);
      if (room.phase !== 'rest') continue;
      expect(seats[0].bot.room).toMatchObject({ phase: 'rest', rest: CREW.rest });
      expect(seats[0].bot.events).toContain('dusk');
      run(room, CREW.rest + 1, seats);
      expect(seats[0].bot.room!.phase).toBe('day');
      expect(seats[0].bot.sim!.day).toBe(2);
      return;
    }
    expect.unreachable();
  });

  it('koneksi yang menumpuk dilewati, lalu diputus kalau keterlaluan', () => {
    const { room, seats: [a, b] } = playing(2);
    const n = a.bot.gaps.length;
    a.peer.pending = 50_000;
    run(room, 30);
    expect(a.bot.gaps.length).toBe(n);
    expect(b.bot.gaps.length).toBeGreaterThan(n + 5);
    a.peer.pending = 1e6;
    room.detach(b.member, b.peer);
    expect(a.peer.open).toBe(false);
  });
});

describe('pesan dari internet', () => {
  it('menolak yang ngawur', () => {
    for (const bad of ['', '{', 'null', '[]', '1', '{}', '{"t":"x"}', '{"t":"join"}', '{"t":"back","code":"A"}', '{"t":"wear"}', '{"t":"wear","food":"batu"}', '{"t":"place"}', '{"t":"place","place":"bulan"}', '{"t":"input","seq":1,"a":[]}', '{"t":"input","seq":-1,"a":[[0,0,0]]}', '{"t":"input","seq":1,"a":[[null,0,0]]}', '{"t":"input","seq":1,"a":[[0,0,0.5]]}', `{"t":"input","seq":1,"a":${JSON.stringify(Array(13).fill([0, 0, 0]))}}`, `{"t":"join","code":"${'A'.repeat(99)}"}`]) expect(parse(bad), bad).toBeNull();
  });

  it('merapikan nama, makanan, dan arah', () => {
    const name = (s: string) => (parse(JSON.stringify({ t: 'create', name: s, food: 'batu' })) as { name: string }).name;
    expect(parse('{"t":"create","food":"batu"}')).toEqual({ t: 'create', name: '', food: 'rice', place: 'halaman' });
    expect(parse('{"t":"create","food":"rice","place":"acak"}')).toMatchObject({ place: 'acak' });
    expect(name('  Budi \n\u202e  Jagung ')).toBe('Budi Jagung');
    expect([...name('🌽'.repeat(40))]).toHaveLength(NET.nameMax);
    expect(parse('{"t":"input","seq":1,"a":[[99,-99,3]]}')).toEqual({ t: 'input', seq: 1, a: [[1, -1, 3]] });
  });
});
