import { randomBytes, randomInt } from 'node:crypto';
import { HZ } from '@ayam/game/config';
import { Match } from '@ayam/game/match';
import { dayOf, eatenSince, eventsOf, snapOf } from '@ayam/game/mirror';
import type { PlaceChoice } from '@ayam/game/places';
import type { Action } from '@ayam/game/player';
import { CALL_BIT, JUMP_BIT, NET, SKILL_BIT, type FoodName, type Press, type Refusal, type RoomPhase, type ServerMessage } from '@ayam/game/protocol';
import type { Simulation } from '@ayam/game/simulation';
import { pass, type VoiceServer } from './voice.ts';

/** Sambungan ke satu HP. */
export interface Peer {
  send(text: string): void;
  close(): void;
  /** Byte yang belum sempat terkirim. */
  readonly pending: number;
}

export interface Member {
  readonly id: number;
  readonly key: string;
  readonly name: string;
  food: FoodName;
  peer: Peer | null;
  /** Sisa tick sebelum tempatnya dilepas. */
  hold: number;
  queue: { seq: number; press: Press }[];
  last: Press;
  /** Tick berturut-turut tanpa kabar tombol. */
  silent: number;
  ack: number;
}

/** Koneksi yang menumpuk sebanyak ini dilewati posisinya, lalu diputus supaya masuk lagi dengan keadaan segar. */
const SKIP = 16 * 1024;
const DROP = 256 * 1024;
/** Misalnya tab ditutup sebentar: jangan terus menggelinding ke arah terakhir. */
const SILENT = 15;

export class Room {
  readonly code: string;
  readonly members: Member[] = [];
  /** Kode ruangan bisa terpakai lagi, jadi ruang suaranya punya nama sendiri. */
  private readonly hall = randomBytes(12).toString('base64url');
  private readonly voice: VoiceServer | null;
  private host = 0;
  private place: PlaceChoice;
  private match: Match | null = null;
  /** Nama tetap ada di papan urutan walau orangnya sudah pergi. */
  private crew = new Map<number, { name: string; food: FoodName }>();
  private lastId = 0;
  private sim: Simulation | null = null;
  private phaseSent: RoomPhase = 'lobby';
  private eaten = new Uint8Array(0);

  constructor(code: string, place: PlaceChoice = 'halaman', voice: VoiceServer | null = null) {
    this.code = code;
    this.voice = voice;
    this.place = place;
  }

  get phase(): RoomPhase {
    return this.match?.phase ?? 'lobby';
  }

  get empty(): boolean {
    return !this.members.length;
  }

  join(name: string, food: FoodName, peer: Peer): Member | Refusal {
    if (this.members.length >= NET.maxMembers) return 'penuh';
    const id = ++this.lastId;
    const member: Member = { id, key: randomBytes(16).toString('base64url'), name: name || `Pemain ${id}`, food, peer: null, hold: 0, queue: [], last: [0, 0, 0], silent: 0, ack: 0 };
    this.members.push(member);
    this.host ||= id;
    this.attach(member, peer);
    return member;
  }

  back(key: string, peer: Peer): Member | Refusal {
    const member = this.members.find((m) => m.key === key);
    if (!member) return 'kunci-salah';
    // Sambungan lama bisa masih tergantung waktu HP pindah jaringan.
    const old = member.peer;
    this.attach(member, peer);
    old?.close();
    return member;
  }

  /** Terputus. Tempatnya ditahan dulu. */
  detach(member: Member, peer: Peer): void {
    if (member.peer !== peer) return;
    member.peer = null;
    member.hold = NET.hold;
    member.queue = [];
    member.last = [0, 0, 0];
    this.passHost();
    this.announce();
  }

  remove(member: Member): void {
    const i = this.members.indexOf(member);
    if (i < 0) return;
    this.members.splice(i, 1);
    member.peer = null;
    this.forfeit(member.id);
    this.passHost();
    this.announce();
  }

  /** Ganti karakter. Selama main diabaikan, supaya butir yang sedang dikejar tidak berubah rupa. */
  wear(member: Member, food: FoodName): void {
    if (this.phase === 'day' || this.phase === 'rest' || member.food === food) return;
    member.food = food;
    this.announce();
  }

  /** Tuan rumah memilih tempat untuk permainan berikutnya. */
  travel(member: Member, place: PlaceChoice): void {
    if (member.id !== this.host || this.phase === 'day' || this.phase === 'rest' || place === this.place) return;
    this.place = place;
    this.announce();
  }

  /** Izin masuk ruang suara. Selama main belum ada suara. */
  speak(member: Member): void {
    if (!this.voice || this.phase !== 'lobby') return;
    this.send(member, { t: 'voice', url: this.voice.url, token: pass(this.voice, this.hall, member.id) });
  }

  start(member: Member): Refusal | null {
    if (member.id !== this.host) return 'bukan-tuan-rumah';
    if (this.phase === 'day' || this.phase === 'rest') return 'sedang-main';
    const ready = this.members.filter((m) => m.peer);
    if (ready.length < NET.minPlayers) return 'kurang-orang';
    this.crew = new Map(ready.map((m) => [m.id, { name: m.name, food: m.food }]));
    this.match = new Match(randomInt(2 ** 32), [...this.crew.keys()], this.place, new Map(ready.map((m) => [m.id, m.food])));
    this.announce();
    return null;
  }

  press(member: Member, seq: number, list: Press[]): void {
    if (this.phase !== 'day') return;
    const newest = member.queue.at(-1)?.seq ?? member.ack;
    list.forEach((press, i) => {
      if (seq + i > newest) member.queue.push({ seq: seq + i, press });
    });
    // Kelebihan dibuang dari yang terlama, tapi tombol yang ditekan di situ tetap dihitung.
    while (member.queue.length > NET.queue) {
      const { press } = member.queue.shift()!;
      member.queue[0].press[2] |= press[2];
    }
  }

  /** Maju satu tick. Dipanggil 60 kali per detik. */
  tick(): void {
    for (const m of [...this.members]) if (!m.peer && --m.hold <= 0) this.remove(m);
    const { match } = this;
    if (!match || match.phase === 'over') {
      if (this.phase !== this.phaseSent) this.announce();
      return;
    }
    if (match.sim !== this.sim) this.dawn(match.sim);
    const { sim } = match;
    const playing = match.phase === 'day';
    match.advance((id) => this.take(id));
    if (playing) this.report(sim);
    if (match.phase !== this.phaseSent) this.announce();
  }

  close(): void {
    for (const m of this.members) m.peer?.close();
    this.members.length = 0;
  }

  private attach(member: Member, peer: Peer): void {
    member.peer = peer;
    member.queue = [];
    member.last = [0, 0, 0];
    member.ack = 0;
    this.passHost();
    this.send(member, { t: 'hello', you: member.id, key: member.key, ...(this.voice && { voice: true as const }) });
    this.announce();
    if (!this.sim || this.phase === 'lobby') return;
    this.send(member, { t: 'day', ...dayOf(this.sim) });
    this.send(member, { t: 'snap', ack: 0, ...snapOf(this.sim) });
  }

  private take(id: number): Action {
    const m = this.members.find((o) => o.id === id);
    if (!m) return { x: 0, y: 0, jump: false };
    const next = m.queue.shift();
    // Kabar telat: teruskan arah terakhir, tanpa mengulang tombol lompat, suara, atau skill. Terlalu lama, butirnya berhenti.
    m.silent = next ? 0 : m.silent + 1;
    if (m.silent > SILENT) m.last = [0, 0, 0];
    const [x, y, buttons] = next?.press ?? [m.last[0], m.last[1], 0];
    if (next) {
      m.ack = next.seq;
      m.last = next.press;
    }
    return { x, y, jump: !!(buttons & JUMP_BIT), call: !!(buttons & CALL_BIT), skill: !!(buttons & SKILL_BIT) };
  }

  private dawn(sim: Simulation): void {
    this.sim = sim;
    this.eaten = new Uint8Array(sim.crumbs.eaten.length);
    // Tombol dari kemarin tidak boleh terbawa ke hari baru.
    for (const m of this.members) m.queue = [];
    this.broadcast({ t: 'day', ...dayOf(sim) });
  }

  private report(sim: Simulation): void {
    const e = eventsOf(sim.events);
    sim.events.length = 0;
    const eaten = eatenSince(sim, this.eaten);
    const snap = sim.result || e.length || sim.tick % NET.snapEvery === 0;
    // Posisi dikirim sebelum kejadian, supaya ayam yang disebut kejadian sudah dikenal.
    if (snap) {
      const body = JSON.stringify(snapOf(sim)).slice(1);
      const must = e.length > 0 || !!sim.result;
      for (const m of this.members) {
        if (m.peer && (must || m.peer.pending < SKIP)) this.post(m, `{"t":"snap","ack":${m.ack},${body}`);
      }
    }
    if (e.length || eaten.length) this.broadcast({ t: 'ev', e, eaten });
  }

  private forfeit(id: number): void {
    const { match } = this;
    if (!match || match.phase === 'over') return;
    if (match.sim !== this.sim) this.dawn(match.sim);
    const playing = match.phase === 'day';
    match.leave(id);
    // Setelah tamat tidak ada tick lagi, jadi kabar terakhirnya dikirim sekarang.
    if (playing && this.phase === 'over') this.report(match.sim);
  }

  private passHost(): void {
    // Yang paling lama di ruangan, supaya tuan rumah yang sempat terputus mendapat perannya lagi.
    this.host = (this.members.find((m) => m.peer) ?? this.members[0])?.id ?? 0;
  }

  private announce(): void {
    this.phaseSent = this.phase;
    this.broadcast({
      t: 'room',
      code: this.code,
      phase: this.phase,
      host: this.host,
      place: this.place,
      members: this.members.map((m) => ({ id: m.id, name: m.name, food: m.food, on: !!m.peer })),
      rest: this.match ? Math.round(this.match.restLeft * HZ) : 0,
      standings: this.match?.standings().map((s) => ({ ...s, ...this.crew.get(s.id)! })) ?? [],
    });
  }

  private broadcast(message: ServerMessage): void {
    const text = JSON.stringify(message);
    for (const m of this.members) this.post(m, text);
  }

  private send(member: Member, message: ServerMessage): void {
    this.post(member, JSON.stringify(message));
  }

  private post(member: Member, text: string): void {
    if (!member.peer) return;
    if (member.peer.pending > DROP) member.peer.close();
    else member.peer.send(text);
  }
}
