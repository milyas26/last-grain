import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { dailyNumber, fullOf } from '@ayam/game/challenge';
import { pointsOf, type Board, type Boards, type Placed, type Row } from '@ayam/game/ladder';
import type { FoodName } from '@ayam/game/protocol';

const TOP = 50;
/** Papan sepanjang masa disimpan sebagai tanggal nol. */
const EVER = 0;
/** Izin mulai berangkat sedikit setelah rondenya, jadi jamnya boleh meleset segini. */
const SLACK_MS = 3000;
const TICKET_MS = 6 * 3_600_000;

const owner = (key: string) => createHash('sha256').update(key).digest('hex').slice(0, 32);

type Stored = Omit<Row, 'me' | 'place'> & { at: number };

/** Papan peringkat. Satu HP satu baris per papan, dikenali dari kunci acak yang hanya disimpan sidiknya. */
export class Scores {
  private readonly db: DatabaseSync;
  private readonly secret: Buffer;
  private readonly now: () => number;

  constructor(file: string, now: () => number = Date.now) {
    this.now = now;
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA temp_store = MEMORY;
      CREATE TABLE IF NOT EXISTS scores (
        owner TEXT NOT NULL, date INTEGER NOT NULL, name TEXT NOT NULL, food TEXT NOT NULL, points INTEGER NOT NULL, at INTEGER NOT NULL,
        PRIMARY KEY (owner, date)
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS ladder ON scores (date, points DESC, at);
      CREATE TABLE IF NOT EXISTS secret (id INTEGER PRIMARY KEY CHECK (id = 1), value BLOB NOT NULL);
    `);
    this.db.prepare('INSERT OR IGNORE INTO secret VALUES (1, ?)').run(randomBytes(32));
    this.secret = Buffer.from((this.db.prepare('SELECT value FROM secret').get() as { value: Uint8Array }).value);
  }

  /** Tiket untuk satu hari. Hari kedua dan seterusnya butuh bukti lolos hari sebelumnya. */
  begin(key: string, day: number, pass: string | null): string | null {
    if (day > 1 && this.open(pass, 'pass', key) !== String(day)) return null;
    return this.seal('ticket', key, `${day}.${this.now()}`);
  }

  /** Null kalau tiketnya palsu, kedaluwarsa, atau waktunya lebih lama dari yang mungkin. Tanpa nama, skornya tidak dicatat. */
  submit(key: string, s: { ticket: string; time: number; food: FoodName; name: string }): Placed | null {
    const [day, start] = (this.open(s.ticket, 'ticket', key) ?? '').split('.').map(Number);
    if (!day || !start) return null;
    const spent = this.now() - start;
    if (spent > TICKET_MS || s.time * 100 > spent + SLACK_MS || s.time > fullOf(day)) return null;
    const pass = s.time === fullOf(day) ? this.seal('pass', key, String(day + 1)) : null;
    if (!s.name) return { today: null, ever: null, pass };
    const id = owner(key);
    const today = dailyNumber(this.now());
    const save = this.db.prepare(`
      INSERT INTO scores VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT DO UPDATE SET food = excluded.food, points = excluded.points, at = excluded.at WHERE excluded.points > points
    `);
    for (const date of [today, EVER]) save.run(id, date, s.name, s.food, pointsOf(day, s.time), this.now());
    this.rename(key, s.name);
    return { today: this.mine(id, today)?.place ?? null, ever: this.mine(id, EVER)?.place ?? null, pass };
  }

  rename(key: string, name: string): void {
    this.db.prepare('UPDATE scores SET name = ? WHERE owner = ?').run(name, owner(key));
  }

  boards(key: string): Boards {
    const id = owner(key);
    return { today: this.board(id, dailyNumber(this.now())), ever: this.board(id, EVER) };
  }

  /** Buang papan harian yang sudah lewat, lalu simpan salinan. */
  tidy(copy: string | null): void {
    this.db.prepare('DELETE FROM scores WHERE date <> ? AND date < ?').run(EVER, dailyNumber(this.now()) - 1);
    if (copy) this.db.prepare('VACUUM INTO ?').run(copy);
  }

  close(): void {
    this.db.close();
  }

  private board(id: string, date: number): Board {
    const rows = this.db.prepare('SELECT owner, name, food, points FROM scores WHERE date = ? ORDER BY points DESC, at, owner LIMIT ?').all(date, TOP) as unknown as (Stored & { owner: string })[];
    return { top: rows.map(({ name, food, points, owner }, i) => ({ place: i + 1, name, food, points, me: owner === id })), mine: this.mine(id, date) };
  }

  private mine(id: string, date: number): Row | null {
    const r = this.db.prepare('SELECT name, food, points, at FROM scores WHERE owner = ? AND date = ?').get(id, date) as Stored | undefined;
    if (!r) return null;
    const { n } = this.db.prepare('SELECT count(*) AS n FROM scores WHERE date = ? AND (points > ? OR (points = ? AND (at < ? OR (at = ? AND owner < ?))))').get(date, r.points, r.points, r.at, r.at, id) as { n: number };
    return { place: n + 1, name: r.name, food: r.food, points: r.points, me: true };
  }

  /** Tulisan bertanda tangan yang hanya berlaku untuk satu jenis dan satu HP. */
  private seal(kind: string, key: string, body: string): string {
    return `${body}~${createHmac('sha256', this.secret).update(`${kind}|${owner(key)}|${body}`).digest('base64url')}`;
  }

  private open(sealed: string | null, kind: string, key: string): string | null {
    const [body] = (sealed ?? '').split('~');
    const real = Buffer.from(this.seal(kind, key, body));
    const given = Buffer.from(sealed ?? '');
    return real.length === given.length && timingSafeEqual(real, given) ? body : null;
  }
}
