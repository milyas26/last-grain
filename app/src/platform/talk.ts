import type { LocalAudioTrack, Room } from 'livekit-client';

export type TalkState = 'off' | 'joining' | 'on';
/** Kenapa belum bisa bicara. */
export type TalkTrouble = 'mic' | 'server' | 'full' | null;

/** Lebih dari ini suaranya tumpang tindih dan tidak ada yang kedengaran. */
export const MAX_SPEAKERS = 3;
const BITRATE = 16_000;
/** Ekor setelah tombol dilepas, supaya suku kata terakhir tidak terpotong. */
const TAIL = 180;
const PATIENCE = 12_000;

export interface Speaker {
  muted: boolean;
  speaking: boolean;
}

/** Suara di ruang tunggu, lewat server LiveKit. Mikrofon hanya mengirim selama tombolnya ditahan. */
export class Talk {
  state: TalkState = 'off';
  trouble: TalkTrouble = null;
  /** Tombol sedang ditahan dan suaranya terkirim. */
  live = false;
  private room: Room | null = null;
  private mic: LocalAudioTrack | null = null;
  private readonly muted = new Set<number>();
  /** Pemutar suara tiap pemain. */
  private readonly players = new Map<number, HTMLAudioElement>();
  private tail = 0;
  private patience = 0;
  /** Bertambah tiap mulai dan berhenti, supaya sambungan yang telat selesai tidak dipakai. */
  private turn = 0;

  constructor(private readonly changed: () => void) {
    const drop = () => this.release();
    addEventListener('blur', drop);
    document.addEventListener('visibilitychange', () => document.hidden && drop());
  }

  /** Menunggu izin dari server game. */
  wait(): void {
    this.leave();
    this.state = 'joining';
    this.patience = window.setTimeout(() => this.fail(), PATIENCE);
    this.changed();
  }

  async join(url: string, token: string): Promise<void> {
    if (this.state !== 'joining' || this.room) return;
    const turn = this.turn;
    const stale = () => turn !== this.turn;
    try {
      const { Room, RoomEvent, Track, createLocalAudioTrack } = await import('livekit-client');
      if (stale()) return;
      const room = new Room({ publishDefaults: { audioPreset: { maxBitrate: BITRATE }, dtx: true, red: false }, disconnectOnPageLeave: true });
      this.room = room;
      room.on(RoomEvent.TrackSubscribed, (track, _, who) => {
        if (track.kind !== Track.Kind.Audio) return;
        const id = Number(who.identity);
        const el = track.attach() as HTMLAudioElement;
        el.muted = this.muted.has(id);
        this.players.get(id)?.remove();
        this.players.set(id, el);
        document.body.append(el);
      });
      room.on(RoomEvent.TrackUnsubscribed, (track, _, who) => {
        track.detach();
        this.silence(Number(who.identity));
      });
      for (const e of [RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted, RoomEvent.TrackPublished, RoomEvent.TrackUnpublished] as const) room.on(e, () => this.changed());
      room.on(RoomEvent.Disconnected, () => this.room === room && this.fail());
      await room.connect(url, token);
      if (stale()) return void room.disconnect();
      void room.startAudio().catch(() => {});
      clearTimeout(this.patience);
      this.state = 'on';
      this.changed();
      let mic: LocalAudioTrack | null = null;
      try {
        mic = await createLocalAudioTrack({ echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 });
      } catch {
        // Tanpa mikrofon tetap bisa mendengarkan.
        if (!stale()) this.trouble = 'mic';
      }
      if (stale()) return mic?.stop();
      if (mic) {
        await mic.mute();
        await room.localParticipant.publishTrack(mic).catch((e) => {
          mic.stop();
          throw e;
        });
        if (stale()) return mic.stop();
        this.mic = mic;
      }
      this.changed();
    } catch {
      if (!stale()) this.fail();
    }
  }

  get ready(): boolean {
    return !!this.mic;
  }

  press(): void {
    clearTimeout(this.tail);
    if (this.live || !this.mic) return;
    const busy = [...this.speakers().values()].filter((s) => s.speaking).length >= MAX_SPEAKERS;
    this.trouble = busy ? 'full' : null;
    if (!busy) {
      this.live = true;
      void this.mic.unmute();
    }
    this.changed();
  }

  release(): void {
    if (this.trouble === 'full') {
      this.trouble = null;
      this.changed();
    }
    if (!this.live) return;
    clearTimeout(this.tail);
    this.tail = window.setTimeout(() => {
      this.live = false;
      void this.mic?.mute();
      this.changed();
    }, TAIL);
  }

  /** Bisukan satu orang, hanya di HP ini. */
  hush(id: number): void {
    if (!this.muted.delete(id)) this.muted.add(id);
    const el = this.players.get(id);
    if (el) el.muted = this.muted.has(id);
    this.changed();
  }

  /** Pemain lain yang menyalakan suara. */
  speakers(): Map<number, Speaker> {
    const all = new Map<number, Speaker>();
    if (this.state !== 'on') return all;
    this.room?.remoteParticipants.forEach((p) => {
      const id = Number(p.identity);
      all.set(id, { muted: this.muted.has(id), speaking: [...p.trackPublications.values()].some((t) => !t.isMuted) });
    });
    return all;
  }

  /** Ada yang sedang bicara, jadi musiknya perlu mengalah. */
  get chatter(): boolean {
    return this.live || [...this.speakers().values()].some((s) => s.speaking && !s.muted);
  }

  leave(): void {
    this.turn++;
    clearTimeout(this.tail);
    clearTimeout(this.patience);
    const { room, mic } = this;
    this.room = this.mic = null;
    this.live = false;
    this.trouble = null;
    mic?.stop();
    for (const id of [...this.players.keys()]) this.silence(id);
    void room?.disconnect();
    if (this.state === 'off') return;
    this.state = 'off';
    this.changed();
  }

  private silence(id: number): void {
    const el = this.players.get(id);
    if (!el) return;
    el.pause();
    el.srcObject = null;
    el.remove();
    this.players.delete(id);
  }

  private fail(): void {
    this.leave();
    this.trouble = 'server';
    this.changed();
  }
}
