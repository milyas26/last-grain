import { openDay, putEaten, putEvents, putSnap } from '@ayam/game/mirror';
import { CALL_BIT, JUMP_BIT, SKILL_BIT, type ClientMessage, type ServerMessage } from '@ayam/game/protocol';
import type { Simulation } from '@ayam/game/simulation';
import { skilled } from '../../game/tests/bots.ts';

type RoomState = Extract<ServerMessage, { t: 'room' }>;

/** Pemain bot yang hanya tahu apa yang dikabarkan server, seperti HP sungguhan. */
export class NetBot {
  sim: Simulation | null = null;
  room: RoomState | null = null;
  you = 0;
  key = '';
  seq = 0;
  ack = 0;
  bytes = 0;
  /** Selisih waktu antar kabar posisi. */
  readonly gaps: number[] = [];
  readonly refusals: string[] = [];
  readonly events: string[] = [];
  private last = 0;
  private readonly out: (text: string) => void;

  constructor(out: (text: string) => void) {
    this.out = out;
  }

  send(m: ClientMessage): void {
    this.out(JSON.stringify(m));
  }

  get(text: string): void {
    this.bytes += text.length;
    const m = JSON.parse(text) as ServerMessage;
    if (m.t === 'hello') Object.assign(this, { you: m.you, key: m.key, seq: 0 });
    else if (m.t === 'room') this.room = m;
    else if (m.t === 'no') this.refusals.push(m.why);
    else if (m.t === 'day') this.sim = openDay(m);
    else if (m.t === 'snap' && this.sim) {
      putSnap(this.sim, m);
      this.ack = m.ack;
      const now = performance.now();
      if (this.last) this.gaps.push(now - this.last);
      this.last = now;
    } else if (m.t === 'ev' && this.sim) {
      putEaten(this.sim, m.eaten);
      putEvents(this.sim, m.e);
      this.events.push(...this.sim.events.map((e) => e.type));
      this.sim.events.length = 0;
    }
  }

  /** Kirim tombol untuk tiga tick. */
  play(): void {
    const me = this.sim?.survivors.find((w) => w.id === this.you);
    if (!me?.alive || this.room?.phase !== 'day') return;
    const { x, y, jump, call, skill } = skilled(this.sim!, me);
    const buttons = (jump ? JUMP_BIT : 0) | (call ? CALL_BIT : 0) | (skill ? SKILL_BIT : 0);
    this.send({ t: 'input', seq: this.seq + 1, a: [[x, y, buttons], [x, y, 0], [x, y, 0]] });
    this.seq += 3;
  }
}

export function connect(url: string): Promise<{ bot: NetBot; socket: WebSocket }> {
  const socket = new WebSocket(url);
  const bot = new NetBot((text) => socket.send(text));
  socket.onmessage = (e) => bot.get(String(e.data));
  return new Promise((resolve, reject) => {
    socket.onopen = () => resolve({ bot, socket });
    socket.onerror = () => reject(new Error(`tidak bisa menyambung ke ${url}`));
  });
}
