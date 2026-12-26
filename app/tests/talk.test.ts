import { beforeEach, expect, test, vi } from 'vitest';

const lk = vi.hoisted(() => ({ asked: 0, published: 0, stopped: 0, allow: (_: boolean) => {} }));
vi.mock('livekit-client', () => {
  const names = new Proxy({}, { get: (_, key) => key });
  class Room {
    remoteParticipants = new Map();
    localParticipant = { isSpeaking: false, publishTrack: async () => void lk.published++ };
    on() {}
    async connect() {}
    async startAudio() {}
    async disconnect() {}
  }
  const mic = () => ({ mute: async () => {}, unmute: async () => {}, stop: () => void lk.stopped++, mediaStreamTrack: { stop: () => void lk.stopped++ } });
  return {
    Room,
    RoomEvent: names,
    Track: { Kind: { Audio: 'audio' } },
    createLocalAudioTrack: () => {
      lk.asked++;
      return new Promise((yes, no) => (lk.allow = (ok) => (ok ? yes(mic()) : no(new Error('ditolak')))));
    },
  };
});
vi.stubGlobal('window', globalThis);
vi.stubGlobal('addEventListener', () => {});
const page = { hidden: false, turned: () => {}, addEventListener: (_: string, fn: () => void) => void (page.turned = fn) };
vi.stubGlobal('document', page);
const { Talk } = await import('../src/platform/talk');

const settle = () => new Promise((done) => setTimeout(done, 5));
async function joined() {
  const talk = new Talk(() => {});
  talk.wait();
  void talk.join('ws://uji', 'token');
  await vi.waitFor(() => expect(lk.asked).toBe(1));
  return talk;
}
beforeEach(() => void Object.assign(lk, { asked: 0, published: 0, stopped: 0 }));

test('ikon mic yang diketuk selagi mic disiapkan tidak meminta mic kedua, dan mic langsung nyala', async () => {
  const talk = await joined();
  talk.toggle();
  talk.toggle();
  await settle();
  lk.allow(true);
  await settle();
  expect([lk.asked, lk.published, talk.open]).toEqual([1, 1, true]);
  talk.leave();
});

test('pindah aplikasi selagi mic disiapkan membatalkan mic yang akan menyala', async () => {
  const talk = await joined();
  talk.toggle();
  page.hidden = true;
  page.turned();
  page.hidden = false;
  lk.allow(true);
  await settle();
  expect([talk.ready, talk.open, talk.live]).toEqual([true, false, false]);
  talk.leave();
});

test('mematikan suara teman membisukan mic tanpa melepasnya', async () => {
  const talk = await joined();
  lk.allow(true);
  await settle();
  talk.toggle();
  talk.deafen();
  await settle();
  expect([talk.live, lk.stopped]).toEqual([false, 0]);
  talk.leave();
  expect(lk.stopped).toBe(1);
});

test('izin yang ditolak bisa diminta lagi lewat ikon mic', async () => {
  const talk = await joined();
  lk.allow(false);
  await settle();
  expect(talk.trouble).toBe('mic');
  talk.toggle();
  await vi.waitFor(() => expect(lk.asked).toBe(2));
  lk.allow(true);
  await settle();
  expect([talk.trouble, talk.open]).toEqual([null, true]);
  talk.leave();
});
