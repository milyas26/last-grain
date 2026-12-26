import { randomInt } from 'node:crypto';
import { DT } from '@ayam/game/config';
import type { ClientMessage, Refusal, ServerMessage } from '@ayam/game/protocol';
import { Room, type Member, type Peer } from './room.ts';
import type { VoiceServer } from './voice.ts';

/** Tanpa huruf dan angka yang mirip, dan tanpa huruf vokal supaya tidak membentuk kata. */
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ23456789';
/** Setelah macet lebih lama dari ini, waktu yang hilang tidak dikejar. */
const MAX_CATCH_UP = 15;

/** Semua ruangan di server ini, dengan satu detak bersama. */
export class Lobby {
  readonly rooms = new Map<string, Room>();
  private readonly maxRooms: number;
  private readonly voice: VoiceServer | null;
  private readonly onError: (error: unknown, room: Room) => void;
  private timer: NodeJS.Timeout | null = null;
  private last = 0;
  private owed = 0;

  constructor(maxRooms: number, onError: (error: unknown, room: Room) => void, voice: VoiceServer | null = null) {
    this.maxRooms = maxRooms;
    this.voice = voice;
    this.onError = onError;
  }

  enter(m: Extract<ClientMessage, { t: 'create' | 'join' | 'back' }>, peer: Peer): { room: Room; member: Member } | Refusal {
    let room: Room | undefined;
    if (m.t === 'create') {
      if (this.rooms.size >= this.maxRooms) return 'server-penuh';
      room = new Room(this.freeCode(), m.place, this.voice);
    } else room = this.rooms.get(m.code);
    if (!room) return 'tidak-ada';
    const member = m.t === 'back' ? room.back(m.key, peer) : room.join(m.name, m.food, peer);
    if (typeof member === 'string') return member;
    this.rooms.set(room.code, room);
    this.run();
    return { room, member };
  }

  close(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const room of this.rooms.values()) room.close();
    this.rooms.clear();
  }

  private freeCode(): string {
    let code = '';
    do code = Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
    while (this.rooms.has(code));
    return code;
  }

  private run(): void {
    if (this.timer) return;
    this.last = performance.now();
    this.owed = 0;
    const beat = () => {
      const now = performance.now();
      this.owed = Math.min(MAX_CATCH_UP, this.owed + (now - this.last) / 1000 / DT);
      this.last = now;
      for (; this.owed >= 1; this.owed--) this.tick();
      this.timer = this.rooms.size ? setTimeout(beat, Math.max(1, (1 - this.owed) * DT * 1000)) : null;
    };
    this.timer = setTimeout(beat, DT * 1000);
  }

  private tick(): void {
    for (const [code, room] of this.rooms) {
      try {
        room.tick();
      } catch (error) {
        // Satu ruangan rusak tidak boleh menjatuhkan ruangan lain.
        this.onError(error, room);
        room.close();
      }
      if (room.empty) this.rooms.delete(code);
    }
  }
}

export const refuse = (why: Refusal): string => JSON.stringify({ t: 'no', why } satisfies ServerMessage);
