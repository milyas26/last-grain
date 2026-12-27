import { placeOf, type PlaceChoice } from '@ayam/game/places';
import { dailyNumber, dailyRound, decode, toScore, type Round } from '@ayam/game/challenge';
import type { Hen } from '@ayam/game/hens';
import { Simulation, type SimEvent } from '@ayam/game/simulation';
import { FixedStepper } from '@ayam/game/stepper';
import { Party } from './party';
import { Ambience } from './platform/ambience';
import { Sfx } from './platform/audio';
import { Installer } from './platform/install';
import { Flock } from './platform/flock';
import { Music, type Mood } from './platform/music';
import { Score } from './platform/score';
import { Input } from './platform/input';
import { daysBefore, shareText } from './platform/share';
import { Store } from './platform/storage';
import { Tally, type Kind } from './platform/tally';
import { PHOTO } from './view/card';
import { endOf, LOST, POSE, WON } from './view/cinema';
import { forced, SKIES } from './view/forecast';
import { portraits } from './view/portraits';
import { LOWEST, Quality } from './view/quality';
import { Ui } from './view/ui';
import { View } from './view/view';

type State = 'menu' | 'playing' | 'paused' | 'ending' | 'passed' | 'result' | 'party';

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const fixedSeed = params.get('seed');
if (debug) forced.sky = SKIES.find((s) => s === params.get('cuaca'));

const stage = document.getElementById('stage')!;
const store = new Store();
const installer = new Installer();
/** Alamat server penghitung, diisi saat build. Kosong berarti penghitung mati. */
const tallyUrl: string | undefined = import.meta.env.VITE_HITUNG_URL || undefined;
const tally = new Tally(debug ? undefined : tallyUrl);
const today = () => dailyNumber(Date.now());
/** Tantangan dari tautan teman. Kosong lagi setelah pemain kembali ke menu. */
let challenge = decode(params.get('lawan'), today());
const sfx = new Sfx();
const flock = new Flock(sfx);
const music = new Music(sfx);
const ambience = new Ambience(sfx);
const view = createView();
const quality = new Quality(matchMedia('(pointer: coarse)').matches, store.gear, Date.now());
const stepper = new FixedStepper();
const input = new Input(stage, document.getElementById('stick')!, document.getElementById('jump')!, document.getElementById('call')!, document.getElementById('skill')!);

function createView(): View {
  try {
    return new View(document.querySelector<HTMLCanvasElement>('#world')!);
  } catch (error) {
    document.querySelector('#menu .note')!.textContent = 'Browser ini tidak bisa menampilkan 3D. Aktifkan akselerasi grafis atau coba browser lain.';
    document.querySelector('#menu .zone-b')!.remove();
    stage.classList.remove('booting');
    throw error;
  }
}

let state: State = 'menu';
let tour = 0;
let round = challenge?.round ?? ordinary(firstDay());
let sim = newRound();
let last = 0;
let clock = 0;
let alpha = 1;
let since = 0;
let skipped = 0;
let frozen = false;
/** Kartu hasil ronde ini sudah difoto. */
let pictured = false;
/** Hitung mundur sebelum hari berikutnya dimulai sendiri. */
const REST = 10;
let rest = 0;
/** Jendela lain sedang di depan: hitung mundur menunggu. */
let away = false;

const ui = new Ui(stage, store, {
  start: () => begin(challenge ? round : { ...round, relaxed: store.settings.relaxed }),
  daily() {
    leaveChallenge();
    begin(dailyRound(today()));
  },
  again,
  text: () => shareText(sim.result!, round, round.daily ? (store.daily(round.daily)?.tries ?? 1) : 1, store.food, location.origin + location.pathname, daysBefore(round, !!challenge)),
  shared: () => tally.add('bagikan', kind()),
  menu() {
    leaveChallenge();
    settle(store.place);
    setState('menu');
    ui.show('menu');
  },
  food(food) {
    store.wear(food);
    view.wear(food);
    sfx.squeak();
    party?.wear(food);
  },
  place(place) {
    if (state === 'party') return party!.travel(place);
    store.travel(place);
    ui.places.choose(place);
    settle(place);
    sfx.rustle();
  },
  pause: () => (state === 'party' ? party?.menu() : pause()),
  resume,
  skip: () => (state === 'party' ? party?.skip() : finish()),
  install() {
    const { way } = installer;
    if (way === 'prompt') void installer.ask();
    else if (way) ui.guide(way);
  },
  later() {
    store.hush(Date.now());
    offerInstall();
  },
  setting(key, value) {
    store.set(key, value);
    applySettings();
  },
  mix(key, value) {
    store.mix(key, value);
    applySettings();
  },
});

/** Saran di beranda hanya untuk HP, dan diam seminggu setelah ditutup. */
function offerInstall(): void {
  const rested = Date.now() - store.nudged > 7 * 24 * 3600 * 1000;
  const { way } = installer;
  // Di Android sarannya menunggu sampai Chrome siap, supaya satu ketukan langsung membuka jendela pasang.
  ui.installable(!!way, way !== 'android' && rested && matchMedia('(pointer: coarse)').matches);
}
installer.onChange = offerInstall;
offerInstall();

ui.voice = () => view.worn;
const score = new Score(sfx, flock, ui, music);

/** Alamat server main bareng. Kosong berarti tombolnya tidak ditampilkan. */
const serverUrl: string | undefined = import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? `ws://${location.hostname}:3000/main` : undefined);
const party = serverUrl
  ? new Party({
      url: serverUrl, stage, store, view, ui, input, score, flock,
      sound: (e, on) => play(e, on),
      scene: settle,
      speaker: () => sfx.deck?.bus ?? null,
      shutter: () => sfx.shutter(),
      shared: () => tally.add('bagikan', 'bareng'),
      enter() {
        sfx.unlock();
        leaveChallenge();
        setState('party');
      },
      exit() {
        view.wear(store.food);
        settle(store.place);
        setState('menu');
        ui.show('menu');
      },
    })
  : null;

function newRound(): Simulation {
  return new Simulation({ ...round, foods: [store.food], invincible: debug && params.has('kebal') });
}

function firstDay(): number {
  return Math.max(1, Math.floor(Number(params.get('hari'))) || 1);
}

function ordinary(day: number, choice = store.place): Round {
  // Urutan tempat acak dikocok lagi tiap mulai dari awal.
  if (day === firstDay()) tour = (Math.random() * 2 ** 32) >>> 0;
  const seed = fixedSeed !== null ? Number(fixedSeed) >>> 0 : (Math.random() * 2 ** 32) >>> 0;
  return { daily: null, seed, day, relaxed: store.settings.relaxed, place: placeOf(choice, fixedSeed !== null ? seed : tour, day) };
}

/** Halaman baru di belakang beranda atau ruang tunggu. Yang terlihat di beranda itulah yang dimainkan. */
function settle(place: PlaceChoice): void {
  round = ordinary(firstDay(), place);
  sim = newRound();
}

const advances = (): boolean => !!sim.result?.won && !challenge && !round.daily;

/** Tantangan diulang di halaman yang sama. Ronde biasa dapat halaman baru, dan lanjut hari kalau menang. */
function again(): void {
  const onward = advances();
  begin(challenge || round.daily ? round : ordinary(onward ? round.day + 1 : round.day));
  if (onward) ui.entering(round.day);
}

function leaveChallenge(): void {
  if (!challenge) return;
  challenge = null;
  const url = new URL(location.href);
  url.searchParams.delete('lawan');
  history.replaceState(null, '', url);
  ui.challenge(null);
}

const kind = (): Kind => (challenge ? 'tantangan' : round.daily ? 'harian' : 'biasa');

function applySettings(): void {
  sfx.enabled = store.settings.sound;
  music.enabled = store.settings.music;
  music.volume = ambience.volume = store.levels.back / 100;
  if (party) party.talk.volume = store.levels.voice / 100;
  input.lefty = store.settings.lefty;
  view.shakeEnabled = store.settings.shake;
  ui.syncSettings();
}
view.setQuality(quality.level);

function setState(next: State): void {
  state = next;
  input.active = next === 'playing';
  input.reset();
  stepper.reset();
  quality.restart();
}

/** Terapkan tingkat gambar yang baru dan ingat untuk kunjungan berikutnya. */
function tune(): void {
  view.setQuality(quality.level);
  store.tune(quality.gear(Date.now()));
}

function begin(next: Round): void {
  if (quality.rise()) tune();
  round = next;
  tally.add('mulai', kind());
  sfx.unlock();
  sim = newRound();
  since = 0;
  pictured = false;
  flock.reset();
  view.low = false;
  view.begin();
  setState('playing');
  ui.show('hud');
  ui.startRound();
}

function pause(): void {
  if (state !== 'playing') return;
  setState('paused');
  sfx.suspend();
  ui.show('paused');
}

function resume(): void {
  if (state !== 'paused') return;
  sfx.unlock();
  setState('playing');
  ui.show('hud');
}

/** Tutup adegan akhir, selesai atau dilewati. Kalau masih ada hari berikutnya, pestanya jalan terus sambil menghitung mundur. */
function finish(): void {
  if (state !== 'ending') return;
  if (advances()) {
    score.skip(WON.party);
    since = Math.max(since, WON.party);
    rest = REST;
    ui.countdown(rest);
    view.low = true;
    setState('passed');
    ui.show('passed');
    return;
  }
  since = Math.max(since, endOf(sim.result!.won));
  score.stop();
  setState('result');
  ui.show('result');
}

/** Suara untuk satu kejadian. Di ronde bersama, hanya pemain yang diikuti kamera yang terdengar. */
function play(e: SimEvent, on: Simulation): void {
  const at = (h: Hen) => flock.spot(h, on, view.yaw);
  if (e.type === 'eaten') sfx.gulp();
  if ('who' in e && e.who !== on.me) return;
  if (e.type === 'jump') sfx.jump();
  else if (e.type === 'call') sfx.squeak();
  else if (e.type === 'skill') sfx.skill(e.who.body.food);
  else if (e.type === 'block') sfx.tock(at(e.hen));
  else if (e.type === 'land') sfx.pop();
  else if (e.type === 'spicy') {
    flock.say('squawk', e.hen, on, view.yaw, 1, 0.3);
    sfx.flap(at(e.hen));
  } else if (e.type === 'join') sfx.join();
  else if (e.type === 'hide' || e.type === 'toss') sfx.rustle();
  else if (e.type === 'enter') flock.say(e.hen.rooster ? 'crow' : 'cluck', e.hen, on, view.yaw, 0.9);
  else if (e.type === 'suspect') flock.say('wonder', e.hen, on, view.yaw, 0.8);
  else if (e.type === 'spot') {
    flock.say('petok', e.hen, on, view.yaw, 1, 0.1);
    sfx.flap(at(e.hen));
  } else if (e.type === 'rustle') sfx.scratch(at(e.hen));
  else if (e.type === 'peck') sfx.peck(at(e.hen));
  else if (e.type === 'hurt') sfx.hurt();
  else if (e.type === 'dusk') sfx.dusk();
}

function handleEvents(): void {
  if (sim.events.length === 0) return;
  for (const e of sim.events) {
    ui.event(e, sim);
    view.event(e, sim);
    play(e, sim);
    if (e.type === 'result') {
      const { result } = e;
      // Ronde harian dan kiriman teman bukan bagian dari urutan hari, jadi tidak mengubah rekor biasa.
      const fresh = !debug && !challenge && !round.daily && store.record(sim.relaxed ? 'relaxed' : 'normal', result.day, result.time, result.won, result.friends);
      if (!debug && round.daily === today()) store.recordDaily(round.daily, toScore(result));
      tally.add(result.won ? 'menang' : 'kalah', kind(), Math.floor(result.time));
      if (advances()) ui.passed(result);
      else ui.result(result, round, challenge, fresh);
      score.start(result, sim);
    }
  }
  sim.events.length = 0;
}

const stepOnce = () => sim.step(input.read(view.yaw));

const MOODS: Record<Exclude<State, 'party'>, Mood> = { menu: 'home', playing: 'yard', paused: 'yard', ending: 'off', passed: 'merry', result: 'rest' };

function playMusic(dt: number): void {
  const lost = !!sim.result && !sim.result.won;
  let mood = state === 'party' ? party!.mood : MOODS[state];
  if (state === 'ending' && lost) mood = since < LOST.dance ? 'grip' : 'dance';
  else if (state === 'ending' && since >= WON.party) mood = 'feast';
  else if (state === 'passed') mood = since < WON.end ? 'feast' : 'merry';
  else if (state === 'result') mood = lost ? 'encore' : 'merry';
  const on = state === 'party' ? party!.replica.sim : sim;
  music.duck = ambience.duck = party?.talk.backdrop ?? 1;
  music.update(mood, mood === 'yard' && on ? on.danger : 'over', dt);
  view.beat = music.beat;
  ambience.update(view.air, mood === 'yard' && on?.danger === 'hidden');
}

function frame(now: number): void {
  requestAnimationFrame(frame);
  const ms = now - last;
  if (quality.level === LOWEST && ms < 1000 / 30 - 4) return;
  last = now;
  const dt = Math.min(ms / 1000, 0.1);

  if (frozen) {
    view.draw(sim, 1, 0, clock, since, false);
    return;
  }
  playMusic(dt);
  if (state === 'party') {
    if (quality.sample(ms)) tune();
    clock += dt;
    if (!party!.frame(dt, clock)) {
      view.draw(sim, 1, dt, clock, 0, true);
      ui.overlay(dt, view.headOnScreen(), null);
    }
    return;
  }
  if (state === 'playing') {
    if (quality.sample(ms)) tune();
    tally.play(dt);
    alpha = stepper.advance(dt, stepOnce);
    ui.update(sim);
    handleEvents();
    if (!sim.result) flock.update(sim, view.yaw, dt);
    if (sim.result) {
      alpha = 1;
      setState('ending');
      ui.show('ending');
    }
  } else if (state === 'ending' || state === 'passed' || state === 'result') {
    since += dt;
    if (state === 'result' && ui.print.develop()) sfx.shutter();
    if (state === 'ending') {
      score.update(since);
      if (since > (advances() ? WON.party : endOf(sim.result!.won))) finish();
    } else if (state === 'passed') {
      score.update(since);
      if (!away && !document.querySelector('dialog[open]')) rest -= dt;
      ui.countdown(rest);
      if (rest <= 0) again();
    }
  }
  if (state === 'paused') {
    // Gambar sekali lagi saja kalau ukuran layar berubah.
    if (skipped++ > 1) return;
  } else {
    skipped = 0;
    clock += dt;
  }
  if (sim.result && !pictured && !advances()) {
    const { pose, at } = POSE[sim.result.won ? 'won' : 'lost'];
    if (since >= at) {
      pictured = true;
      ui.print.picture(view.photo(sim, pose, PHOTO.w, PHOTO.h));
    }
  }
  view.draw(sim, alpha, state === 'paused' ? 0 : dt, clock, since, state === 'menu');
  ui.overlay(dt, view.headOnScreen(), state === 'playing' ? view.threat(sim) : null);
}

/** Tampilkan beranda. Kalau browser menolak suara sebelum layar disentuh, minta satu ketukan dulu supaya musiknya langsung ada. */
async function open(): Promise<void> {
  const heard = !sfx.enabled || (await sfx.early());
  stage.classList.toggle('asleep', !heard);
  stage.classList.remove('booting');
  if (state === 'menu') document.getElementById(heard ? 'play' : 'wake')!.focus({ preventScroll: true });
}
document.getElementById('wake')!.addEventListener('click', () => {
  sfx.unlock();
  stage.classList.remove('asleep');
  document.getElementById('play')!.focus({ preventScroll: true });
});

function relayout(): void {
  const wasPortrait = stage.classList.contains('portrait');
  const portrait = stage.clientHeight > stage.clientWidth * 1.05;
  stage.classList.toggle('portrait', portrait);
  stage.classList.toggle('landscape', !portrait);
  view.resize();
  skipped = 0;
  if (state === 'playing' && wasPortrait !== portrait) pause();
}

input.onTouch = ui.touch;
input.onLook = (dx, dy) => view.drag(dx, dy, clock);
addEventListener('keydown', (e) => {
  if (e.repeat || document.querySelector('dialog[open]')) return;
  if (e.code === 'Escape') {
    if (state === 'party') party!.menu();
    else if (state === 'playing') pause();
    else if (state === 'paused') resume();
    else finish();
  } else if (state === 'party' && !(e.target as Element).closest?.('input') && (e.code === 'KeyM' || e.code === 'KeyN')) {
    if (e.code === 'KeyM') party!.mic();
    else party!.ears();
  } else if (e.code === 'Enter' && state === 'ending') {
    // Tanpa ini, Enter yang sama ikut menekan tombol di layar hasil.
    e.preventDefault();
    finish();
  } else if (e.code === 'Enter' && state === 'result' && !(e.target as Element).closest?.('button')) {
    again();
  }
});
addEventListener('blur', () => {
  away = true;
  pause();
});
for (const type of ['focus', 'pointerdown', 'keydown']) addEventListener(type, () => (away = false));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause();
    sfx.suspend();
  } else if (state !== 'paused') sfx.wake();
});
// Suara bisa dihentikan sistem, misalnya karena telepon masuk. Sentuhan berikutnya menyalakannya lagi.
for (const type of ['mousedown', 'pointerup', 'touchend', 'click', 'keydown']) {
  document.addEventListener(type, () => {
    if (state !== 'paused') sfx.unlock();
  });
}
new ResizeObserver(relayout).observe(stage);

applySettings();
view.wear(store.food);
relayout();
ui.challenge(challenge);
void open();
ui.show('menu');
party?.resume(params.get('ruang'));
tally.visit(!!challenge);
if (debug) {
  Object.assign(window, {
    lastGrain: {
      get sim() { return sim; },
      get state() { return state; },
      party,
      quality,
      sfx,
      music,
      ambience,
      view,
      /** Lompat ke detik ronde tertentu lalu bekukan. Tanpa argumen: lanjutkan. */
      freeze(seconds?: number) {
        frozen = seconds !== undefined;
        while (seconds !== undefined && !sim.result && sim.time < seconds) {
          sim.step(input.read(view.yaw));
          handleEvents();
        }
        ui.update(sim);
      },
    },
  });
}
setTimeout(() => {
  ui.picker.dress(portraits());
  party?.redraw();
}, 0);
requestAnimationFrame((now) => {
  last = now;
  frame(now);
});
