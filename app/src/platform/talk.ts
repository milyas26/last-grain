import type { LocalAudioTrack, Room } from 'livekit-client';
import { Louder } from './louder';
import { CleanMic } from './mic';

export type TalkState = 'off' | 'joining' | 'on';
/** Kenapa belum bisa bicara. */
export type TalkTrouble = 'mic' | 'server' | 'full' | null;

/** Lebih dari ini suaranya tumpang tindih dan tidak ada yang kedengaran. */
export const MAX_SPEAKERS = 3;
const BITRATE = 32_000;
/**
 * Di Android, peredam gema bawaan memindahkan semua suara ke jalur telepon yang pelan dan mendem, jadi diganti peredam sendiri.
 * Di iPhone justru harus menyala: tanpa itu suaranya keluar dari speaker telinga.
 */
const ANDROID = /Android/.test(navigator.userAgent);
/** Ekor setelah tombol dilepas, supaya suku kata terakhir tidak terpotong. */
const TAIL = 180;
const PATIENCE = 12_000;
/** Musik baru membesar lagi setelah sepi selama ini, supaya tidak naik turun di sela kata. */
const HUSH = 1500;
/** Lama pesan "tunggu giliran" setelah ikon mic diketuk. */
const NOTICE = 2500;

export interface Speaker {
  muted: boolean;
  /** Benar-benar bersuara, bukan sekadar mic-nya menyala. */
  speaking: boolean;
}

/** Suara main bareng, dari ruang tunggu sampai papan juara, lewat server LiveKit. Mikrofon mati sampai tombolnya ditahan atau ikonnya diketuk. */
export class Talk {
  state: TalkState = 'off';
  trouble: TalkTrouble = null;
  /** Mikrofon sedang mengirim. */
  live = false;
  /** Dinyalakan lewat ikon mic, jadi tetap mengirim tanpa ditahan. */
  open = false;
  /** Speaker mati: tidak mendengar siapa pun. */
  deaf = false;
  private room: Room | null = null;
  private mic: LocalAudioTrack | null = null;
  /** Mic asli Android, di belakang peredam gema. */
  private raw: LocalAudioTrack | null = null;
  private clean: CleanMic | null = null;
  private readonly muted = new Set<number>();
  /** Pemutar suara tiap pemain. */
  private readonly players = new Map<number, HTMLAudioElement>();
  private readonly louder = new Louder();
  private tail = 0;
  private patience = 0;
  private notice = 0;
  /** Mic diminta menyala begitu siap. */
  private eager = false;
  private plugging: Promise<void> | null = null;
  private heard = -HUSH;
  /** Bertambah tiap mulai dan berhenti, supaya sambungan yang telat selesai tidak dipakai. */
  private turn = 0;

  /** `game` simpul terakhir suara game sebelum speaker, supaya tidak ikut terkirim lewat mic. */
  constructor(
    private readonly changed: () => void,
    private readonly game: () => AudioNode | null = () => null,
  ) {
    const drop = () => this.release();
    addEventListener('blur', drop);
    // Pindah aplikasi: mic tidak boleh diam-diam tetap menyala.
    document.addEventListener('visibilitychange', () => document.hidden && this.shut());
  }

  /** Menunggu izin dari server game. `open` menyalakan mic begitu tersambung. */
  wait(open = false): void {
    this.leave();
    this.eager = open;
    this.state = 'joining';
    this.patience = window.setTimeout(() => this.fail(), PATIENCE);
    this.changed();
  }

  async join(url: string, token: string): Promise<void> {
    if (this.state !== 'joining' || this.room) return;
    const turn = this.turn;
    const stale = () => turn !== this.turn;
    try {
      const { Room, RoomEvent, Track } = await import('livekit-client');
      if (stale()) return;
      const room = new Room({ publishDefaults: { audioPreset: { maxBitrate: BITRATE }, dtx: true, red: false }, disconnectOnPageLeave: true });
      this.room = room;
      room.on(RoomEvent.TrackSubscribed, (track, _, who) => {
        if (track.kind !== Track.Kind.Audio) return;
        const id = Number(who.identity);
        const el = track.attach() as HTMLAudioElement;
        this.silence(id);
        this.players.set(id, el);
        document.body.append(el);
        this.louder.add(el, track.mediaStreamTrack, this.muted.has(id));
      });
      room.on(RoomEvent.TrackUnsubscribed, (track, _, who) => {
        track.detach();
        this.silence(Number(who.identity));
      });
      for (const e of [RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted, RoomEvent.TrackPublished, RoomEvent.TrackUnpublished] as const) room.on(e, () => this.changed());
      room.on(RoomEvent.ActiveSpeakersChanged, () => this.changed());
      room.on(RoomEvent.TrackPublished, (p) => this.deaf && p.setSubscribed(false));
      room.on(RoomEvent.Disconnected, () => this.room === room && this.fail());
      await room.connect(url, token);
      if (stale()) return void room.disconnect();
      void room.startAudio().catch(() => {});
      clearTimeout(this.patience);
      this.state = 'on';
      this.changed();
      await this.plug();
    } catch {
      if (!stale()) this.fail();
    }
  }

  /** Minta mikrofon, satu permintaan saja: di iPhone, permintaan kedua membuat semua mic halaman ini mengirim sunyi. */
  private plug(): Promise<void> {
    const job = (this.plugging ??= this.request().finally(() => {
      if (this.plugging === job) this.plugging = null;
    }));
    return job;
  }

  /** Tanpa mikrofon tetap bisa mendengarkan. */
  private async request(): Promise<void> {
    const { room, turn } = this;
    if (!room || this.mic) return;
    const lk = await import('livekit-client');
    const raw = await lk.createLocalAudioTrack({ echoCancellation: !ANDROID, noiseSuppression: true, autoGainControl: !ANDROID, channelCount: 1 }).catch(() => null);
    if (turn !== this.turn || this.mic) return raw?.stop();
    let mic = raw;
    if (raw && ANDROID) {
      const clean = await CleanMic.open(raw.mediaStreamTrack, [this.louder.exit, this.game()]).catch(() => null);
      if (turn !== this.turn) {
        clean?.close();
        return raw.stop();
      }
      if (clean) {
        this.raw = raw;
        this.clean = clean;
        mic = new lk.LocalAudioTrack(clean.track, undefined, true);
        mic.source = lk.Track.Source.Microphone;
      }
    }
    this.trouble = mic ? null : 'mic';
    if (mic) {
      await mic.mute();
      try {
        await room.localParticipant.publishTrack(mic);
      } catch (e) {
        mic.stop();
        throw e;
      }
      if (turn !== this.turn) return mic.stop();
      this.mic = mic;
      this.louder.refresh();
    }
    const open = this.eager && !!mic;
    this.eager = false;
    if (open) this.toggle();
    else this.changed();
  }

  /** Volume suara teman dari pengaturan, 1 berarti biasa. */
  set volume(value: number) {
    this.louder.volume = value;
  }

  get ready(): boolean {
    return !!this.mic;
  }

  press(): void {
    clearTimeout(this.tail);
    clearTimeout(this.notice);
    if (this.live || !this.mic) return;
    const busy = [...this.speakers().values()].filter((s) => s.speaking).length >= MAX_SPEAKERS;
    this.trouble = busy ? 'full' : null;
    if (!busy) {
      this.live = true;
      void this.mic.unmute().catch(() => this.shut());
    }
    this.changed();
  }

  release(): void {
    if (this.open) return;
    if (this.trouble === 'full') {
      this.trouble = null;
      this.changed();
    }
    if (!this.live) return;
    clearTimeout(this.tail);
    this.tail = window.setTimeout(() => this.shut(), TAIL);
  }

  /** Ikon mic: nyala terus sampai diketuk lagi. Kalau tadi ditolak, minta izin sekali lagi. */
  toggle(): void {
    if (this.open) return this.shut();
    if (!this.mic) {
      this.eager = true;
      void this.plug().catch(() => this.fail());
      return;
    }
    this.press();
    this.open = this.live;
    if (this.trouble === 'full') {
      this.notice = window.setTimeout(() => {
        this.trouble = null;
        this.changed();
      }, NOTICE);
    }
    this.changed();
  }

  /** Ikon speaker. Mati berarti tidak menerima suara, dan mikrofonnya ikut dibisukan. */
  deafen(): void {
    this.deaf = !this.deaf;
    this.room?.remoteParticipants.forEach((p) => p.trackPublications.forEach((t) => t.setSubscribed(!this.deaf)));
    if (this.deaf) this.shut();
    else this.changed();
  }

  private shut(): void {
    clearTimeout(this.tail);
    this.live = this.open = this.eager = false;
    // Cukup dibisukan. Kalau dilepas di tengah ruangan, mic penggantinya mengirim sunyi di iPhone.
    void this.mic?.mute();
    this.changed();
  }

  /** Bisukan satu orang, hanya di HP ini. */
  hush(id: number): void {
    if (!this.muted.delete(id)) this.muted.add(id);
    const el = this.players.get(id);
    if (el) this.louder.mute(el, this.muted.has(id));
    this.changed();
  }

  /** Pemain lain yang menyalakan suara. */
  speakers(): Map<number, Speaker> {
    const all = new Map<number, Speaker>();
    if (this.state !== 'on') return all;
    this.room?.remoteParticipants.forEach((p) => {
      const id = Number(p.identity);
      all.set(id, { muted: this.muted.has(id), speaking: p.isSpeaking && [...p.trackPublications.values()].some((t) => !t.isMuted) });
    });
    return all;
  }

  /** Sisa keras musik dan suara latar: setengah selama mic atau suara teman menyala, lebih kecil lagi saat ada yang bicara. */
  get backdrop(): number {
    if (this.state !== 'on' || (this.deaf && !this.live)) return 1;
    return this.chatter ? 0.2 : 0.5;
  }

  /** Ada yang sedang bicara. */
  private get chatter(): boolean {
const now = performance.now();
    const me = this.live && (!this.open || !!this.room?.localParticipant.isSpeaking);
    if (me || (!this.deaf && [...this.speakers().values()].some((s) => s.speaking && !s.muted))) this.heard = now;
    return now - this.heard < HUSH;
  }

  leave(): void {
    this.turn++;
    clearTimeout(this.tail);
    clearTimeout(this.patience);
    clearTimeout(this.notice);
    const { room, mic } = this;
    this.room = this.mic = null;
    this.plugging = null;
    this.eager = false;
    this.live = this.open = this.deaf = false;
    this.heard = -HUSH;
    this.trouble = null;
    mic?.stop();
    this.clean?.close();
    this.raw?.stop();
    this.clean = this.raw = null;
    for (const id of [...this.players.keys()]) this.silence(id);
    this.louder.close();
    void room?.disconnect();
    if (this.state === 'off') return;
    this.state = 'off';
    this.changed();
  }

  private silence(id: number): void {
    const el = this.players.get(id);
    if (!el) return;
    this.louder.remove(el);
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
