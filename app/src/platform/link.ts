import type { ClientMessage, ServerMessage } from '@ayam/game/protocol';

const KEY = 'last-grain-ruangan';
/** Server menahan tempat 20 detik, jadi percuma mencoba jauh lebih lama. */
const GIVE_UP = 25_000;
const PING = 4_000;
const SILENT = 10_000;

interface Seat {
  code: string;
  key: string;
}

export interface LinkEvents {
  message(m: ServerMessage): void;
  /** true saat tersambung lagi, false saat mulai terputus. */
  online(on: boolean): void;
  /** Tidak bisa disambung lagi. */
  lost(): void;
}

/** Tempat terakhir di tab ini, supaya memuat ulang halaman tidak membuat pemain kalah. */
export function savedSeat(): Seat | null {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<Seat> | null;
    return typeof raw?.code === 'string' && typeof raw.key === 'string' ? { code: raw.code, key: raw.key } : null;
  } catch {
    return null;
  }
}

/** Sambungan ke satu ruangan, yang menyambung lagi sendiri. */
export class Link {
  private socket: WebSocket | null = null;
  private seat: Seat | null = null;
  private key = '';
  private closed = false;
  private brokenAt = 0;
  private tries = 0;
  private heardAt = 0;
  private retry = 0;
  private readonly pulse: number;

  constructor(private readonly url: string, private readonly first: ClientMessage, private readonly on: LinkEvents) {
    if (first.t === 'back') this.seat = { code: first.code, key: first.key };
    this.open();
    this.pulse = window.setInterval(() => this.beat(), PING);
  }

  send(m: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m));
  }

  /** Tutup untuk selamanya. `forget` melepas tempat di ruangan. */
  close(forget: boolean): void {
    if (forget) {
      this.send({ t: 'leave' });
      try {
        sessionStorage.removeItem(KEY);
      } catch {
        // Tidak ada yang perlu dihapus.
      }
    }
    this.closed = true;
    clearInterval(this.pulse);
    clearTimeout(this.retry);
    this.socket?.close();
  }

  private open(): void {
    const socket = new WebSocket(this.url);
    this.socket = socket;
    this.heardAt = performance.now();
    socket.onopen = () => this.send(this.seat ? { t: 'back', ...this.seat } : this.first);
    socket.onmessage = (e) => {
      if (this.socket !== socket || this.closed) return;
      this.heardAt = performance.now();
      const m = JSON.parse(String(e.data)) as ServerMessage;
      if (m.t === 'hello') this.key = m.key;
      else if (m.t === 'room') {
        this.keep({ code: m.code, key: this.key });
        if (this.brokenAt) this.on.online(true);
        this.brokenAt = this.tries = 0;
      }
      this.on.message(m);
    };
    socket.onclose = () => {
      if (this.socket === socket && !this.closed) this.broken();
    };
  }

  private broken(): void {
    const now = performance.now();
    this.socket = null;
    if (!this.brokenAt) {
      this.brokenAt = now;
      this.on.online(false);
    }
    // Belum sempat masuk ruangan: tidak ada tempat yang perlu dikejar.
    if (!this.seat || now - this.brokenAt > GIVE_UP) {
      this.close(true);
      this.on.lost();
      return;
    }
    this.retry = window.setTimeout(() => this.open(), Math.min(3000, 300 * 2 ** this.tries++));
  }

  private beat(): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.send({ t: 'ping', n: 0 });
    // HP yang pindah jaringan sering tidak sadar sambungannya mati.
    if (this.socket && performance.now() - this.heardAt > SILENT) {
      const dead = this.socket;
      this.broken();
      dead.close();
    }
  }

  private keep(seat: Seat): void {
    this.seat = seat;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(seat));
    } catch {
      // Tetap bisa menyambung lagi selama halaman terbuka.
    }
  }
}
