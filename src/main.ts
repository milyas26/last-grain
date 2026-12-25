import type { Hen } from './game/hens';
import { Simulation } from './game/simulation';
import { FixedStepper } from './game/stepper';
import { Sfx } from './platform/audio';
import { Flock } from './platform/flock';
import { Score } from './platform/score';
import { Input } from './platform/input';
import { Store } from './platform/storage';
import { endOf } from './view/cinema';
import { Quality } from './view/quality';
import { Ui } from './view/ui';
import { View } from './view/view';

type State = 'menu' | 'playing' | 'paused' | 'ending' | 'result';

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
const fixedSeed = params.get('seed');

const stage = document.getElementById('stage')!;
const store = new Store();
const sfx = new Sfx();
const flock = new Flock(sfx);
const view = createView();
const quality = new Quality();
const stepper = new FixedStepper();
const input = new Input(stage, document.getElementById('stick')!, document.getElementById('jump')!, document.getElementById('call')!);

function createView(): View {
  try {
    return new View(document.querySelector<HTMLCanvasElement>('#world')!);
  } catch (error) {
    document.querySelector('#menu .note')!.textContent = 'Browser ini tidak bisa menampilkan 3D. Aktifkan akselerasi grafis atau coba browser lain.';
    document.querySelector('#menu .zone-b')!.remove();
    throw error;
  }
}

let state: State = 'menu';
let day = Math.max(1, Number(params.get('hari')) || 1);
let sim = newRound();
let last = 0;
let clock = 0;
let alpha = 1;
let since = 0;
let skipped = 0;
let frozen = false;

const ui = new Ui(stage, store, {
  start: () => begin(Math.max(1, Number(params.get('hari')) || 1)),
  resumeDay: () => begin(store.best(store.settings.relaxed ? 'relaxed' : 'normal').day + 1),
  again: () => begin(sim.result?.won ? day + 1 : day),
  menu() {
    sim = newRound();
    setState('menu');
    ui.show('menu');
  },
  food(food) {
    store.wear(food);
    view.wear(food);
  },
  pause,
  resume,
  skip: finish,
  setting(key, value) {
    store.set(key, value);
    applySettings();
  },
});

const score = new Score(sfx, flock, ui);

function newRound(): Simulation {
  const seed = fixedSeed !== null ? Number(fixedSeed) : (Math.random() * 2 ** 32) >>> 0;
  return new Simulation({ seed, day, relaxed: store.settings.relaxed, invincible: debug && params.has('kebal') });
}

function applySettings(): void {
  sfx.enabled = store.settings.sound;
  input.lefty = store.settings.lefty;
  view.shakeEnabled = store.settings.shake;
  ui.syncSettings();
}

function setState(next: State): void {
  state = next;
  input.active = next === 'playing';
  input.reset();
  stepper.reset();
  quality.restart();
}

function begin(next: number): void {
  day = next;
  sfx.unlock();
  sim = newRound();
  since = 0;
  flock.reset();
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

/** Tutup adegan akhir, selesai atau dilewati, lalu tampilkan hasil. */
function finish(): void {
  if (state !== 'ending') return;
  since = Math.max(since, endOf(sim.result!.won));
  score.stop();
  setState('result');
  ui.show('result');
}

const at = (h: Hen) => flock.spot(h, sim, view.yaw);

function handleEvents(): void {
  if (sim.events.length === 0) return;
  for (const e of sim.events) {
    ui.event(e, sim);
    view.event(e, sim);
    if (e.type === 'jump') sfx.jump();
    else if (e.type === 'call') sfx.squeak();
    else if (e.type === 'join') sfx.join();
    else if (e.type === 'hide' || e.type === 'toss') sfx.rustle();
    else if (e.type === 'enter') {
      flock.say(e.hen.rooster ? 'crow' : 'cluck', e.hen, sim, view.yaw, 0.9);
    } else if (e.type === 'suspect') flock.say('wonder', e.hen, sim, view.yaw, 0.8);
    else if (e.type === 'spot') {
      flock.say('petok', e.hen, sim, view.yaw, 1, 0.1);
      sfx.flap(at(e.hen));
    }
    else if (e.type === 'rustle') {
      sfx.scratch(at(e.hen));
    } else if (e.type === 'peck') sfx.peck(at(e.hen));
    else if (e.type === 'hurt') sfx.hurt();
    else if (e.type === 'dusk') sfx.dusk();
    else if (e.type === 'result') {
      const { result } = e;
      const fresh = !debug && store.record(sim.relaxed ? 'relaxed' : 'normal', result.day, result.time, result.won, result.friends);
      ui.result(result, sim.relaxed, fresh);
      score.start(result, sim);
    }
  }
  sim.events.length = 0;
}

const stepOnce = () => sim.step(input.read(view.yaw));

function frame(now: number): void {
  requestAnimationFrame(frame);
  const ms = now - last;
  if (quality.level >= 2 && ms < 1000 / 30 - 4) return;
  last = now;
  const dt = Math.min(ms / 1000, 0.1);

  if (frozen) {
    view.draw(sim, 1, 0, clock, since, false);
    return;
  }
  if (state === 'playing') {
    if (quality.sample(ms)) view.setLowQuality(true);
    alpha = stepper.advance(dt, stepOnce);
    ui.update(sim);
    handleEvents();
    if (!sim.result) flock.update(sim, view.yaw, dt);
    if (sim.result) {
      alpha = 1;
      setState('ending');
      ui.show('ending');
    }
  } else if (state === 'ending' || state === 'result') {
    since += dt;
    if (state === 'ending') {
      score.update(since);
      if (since > endOf(sim.result!.won)) finish();
    }
  }
  if (state === 'paused') {
    // Gambar sekali lagi saja kalau ukuran layar berubah.
    if (skipped++ > 1) return;
  } else {
    skipped = 0;
    clock += dt;
  }
  view.draw(sim, alpha, state === 'paused' ? 0 : dt, clock, since, state === 'menu');
  ui.overlay(dt, view.headOnScreen(), state === 'playing' ? view.threat(sim) : null);
}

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
  if (e.repeat || ui.dialog.open) return;
  if (e.code === 'Escape') {
    if (state === 'playing') pause();
    else if (state === 'paused') resume();
    else finish();
  } else if (e.code === 'Enter' && state === 'ending') {
    // Tanpa ini, Enter yang sama ikut menekan tombol di layar hasil.
    e.preventDefault();
    finish();
  } else if (e.code === 'Enter' && state === 'result' && !(e.target as Element).closest?.('button')) {
    begin(sim.result?.won ? day + 1 : day);
  }
});
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
new ResizeObserver(relayout).observe(stage);

applySettings();
view.wear(store.food);
relayout();
ui.show('menu');
if (debug) {
  Object.assign(window, {
    lastGrain: {
      get sim() { return sim; },
      get state() { return state; },
      quality,
      sfx,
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
requestAnimationFrame((now) => {
  last = now;
  frame(now);
});
