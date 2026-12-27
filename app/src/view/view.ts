import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COVER, CREW, CRUMBS, HEN, HZ, PLAYER, SIZE } from '@ayam/game/config';
import type { Food } from '@ayam/game/friends';
import type { Hen } from '@ayam/game/hens';
import type { PlaceName } from '@ayam/game/places';
import { jumpAge, jumpHeight, leapHeight, skillOn } from '@ayam/game/player';
import { createRng } from '@ayam/game/rng';
import { SKILL } from '@ayam/game/skills';
import type { Survivor } from '@ayam/game/survivor';
import type { SimEvent, Simulation } from '@ayam/game/simulation';
import { DANCE_BEAT, FEAST_BEAT } from '../platform/tunes';
import { BITE, Chicken, type HenPose } from './chicken';
import { dance } from './dance';
import { CHAMPION, Dusk, Flakes, fromHen, LOST, lossShot, type LossPlan, offLine, PARTY, planLeaf, planLoss, planWin, type Shot, SUNSET, winShot, WON } from './cinema';
import { Buddy, decoyModel, emote, fanGeometry, gate, GRAIN, marker, riceGeometry, SMALL, sprout } from './models';
import { crown, DOOR, fury, MISS, nearest, SLAM, type Spot, swing } from './tantrum';
import { SCENERY } from './places';
import { Podium, type Ranked, type Step } from './podium';
import { CLOUDS, type Live } from './places/decor';
import { bake } from './places/bake';
import { type Air, forecastOf } from './forecast';
import { halos, light, Soles } from './glow';
import { relief } from './surfaces';
import { room, vantage } from './vantage';
import { outdoor, Weather } from './weather';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const clamp01 = (v: number) => clamp(v, 0, 1);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Remah sedekat ini terdorong pemain. */
const NUDGE = 0.245 * SMALL;
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

const DUSK_SKY = new THREE.Color(0xf2a565);
const EMBER_SKY = new THREE.Color(0xee8a4e);
const NIGHT_SKY = new THREE.Color(0x6a648f);
const SAD_SKY = new THREE.Color(0x8b9ba6);
const GREY_SKY = new THREE.Color(0x8fa0ab);
const SNOW_SKY = new THREE.Color(0xc2ced9);
const GREY_CLOUD = new THREE.Color(0x8c98a3);
const WHITE = new THREE.Color(0xffffff);
const DAY_SUN = new THREE.Color(0xfff1d6);
const DUSK_SUN = new THREE.Color(0xff9a4a);
const DAY_RIM = new THREE.Color(0.62, 0.6, 0.5);
const DUSK_RIM = new THREE.Color(1, 0.55, 0.24);
const CALM = new THREE.Color(0xfff27a);
const WARY = new THREE.Color(0xffb01f);
const MAD = new THREE.Color(0xe03a22);
/** Bulu ayam yang rontok. */
const FEATHERS = [0xfff6e2, 0xf5ead2, 0xffffff];
const MAX_HENS = CREW.hens;
/** Kerapatan piksel tiap tingkat. */
const SHARP = [1.5, 1.15, 1, 0.8];

interface HenView {
  bird: Chicken;
  fan: THREE.Mesh;
  ring: THREE.Group;
  closing: THREE.Mesh;
  ask: THREE.Sprite;
  shout: THREE.Sprite;
}

/** Pemain di ronde bersama. */
export interface Cast {
  name: string;
  food: Food;
}

export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

export class View {
  shakeEnabled = true;
  /** 0 berarti kamera menghadap ke kandang di belakang halaman. */
  yaw = 0;
  private pitch = 0;
  /** Kemiringan pandangan ke pemain: 0 mendatar, 1,57 tegak lurus ke bawah. */
  private steep = 0.87;
  /** Jarak mendatar dan tinggi kamera dari pemain, sudah dihaluskan. */
  private back = 7;
  private high = 8.6;
  private lastDrag = -9;
  private readonly gl: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(55, 1, 0.05, 90);
  private readonly sun = new THREE.DirectionalLight(DAY_SUN, 2.7);
  private readonly daySky = new THREE.Color();
  private readonly sky = new THREE.Color();
  /** Latar yang pernah dipakai disimpan, supaya pindah tempat tidak tersendat dua kali. */
  private readonly scenery = new Map<PlaceName, { still: THREE.Group; live: Live }>();
  private live: Live | null = null;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly hero = new Buddy(true, 'rice');
  private readonly friends: Buddy[] = [];
  /** Pemain lain di ronde bersama, menurut id. */
  private readonly crew = new Map<number, Buddy>();
  private cast: ReadonlyMap<number, Cast> = new Map();
  private food: Food = 'rice';
  /** Karakter yang sedang dipakai butir utama. */
  worn: Food = 'rice';
  /** Umpan dari skill, menurut id. */
  private readonly decoys = new Map<number, THREE.Group>();
  private readonly covers: THREE.Group[] = [];
  private readonly coverFade: number[] = [];
  private readonly hens: HenView[] = [];
  /** Ayam pajangan di layar menu. */
  private readonly star = new Chicken(0, false);
  private readonly crumbs: THREE.InstancedMesh;
  private readonly crumbX = new Float32Array(CRUMBS.total);
  private readonly crumbZ = new Float32Array(CRUMBS.total);
  private crumbVersion = -1;
  private readonly pointer = marker();
  private readonly bits: THREE.InstancedMesh;
  private readonly bitState = Array.from({ length: 48 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 }));
  private nextBit = 0;
  private current: Simulation | null = null;
  private viewYaw = 0;
  private shake = 0;
  private wasLift = 0;
  private intro = 0;
  /** Kamera mundur dan mendongak saat ayam berbahaya mendekat, 0 sampai 1. */
  private lift = 0;
  /** Tingkat dari `Quality`. */
  private level = 0;
  /** Program gambar sedang disiapkan. Beranda menunggu, permainan tidak. */
  private warming = false;
  private blind = false;
  /** Sedang difoto untuk kartu hasil. */
  private posing = false;
  private readonly eye = new THREE.Vector3(0, 2, 8);
  private readonly look = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly heroAt = new THREE.Vector3();
  private readonly pose: HenPose = { head: new THREE.Vector3(), down: 0, look: 0, speed: 0, kick: false, angry: 0, snap: 8, gape: 0, dance: null };
  /** Ketukan musik joget yang sedang terdengar. Null berarti ikut detik adegan. */
  beat: number | null = null;

  // Adegan akhir ronde.
  private readonly skylight = new THREE.HemisphereLight(0xdff2ff, 0xb98d5c, 1.1);
  private readonly flakes = new Flakes(110);
  private readonly dusk = new Dusk();
  private readonly weather = new Weather();
  private readonly soles = new Soles(64);
  private clouds: THREE.MeshStandardMaterial | null = null;
  /** Cuaca yang sedang terlihat. */
  air: Air = { sky: 'cerah', cloud: 0, rain: 0, snow: 0, wet: 0, white: 0 };
  private readonly grey = new THREE.Color();
  private readonly leftover = sprout();
  private loss: LossPlan | null = null;
  private stage: { x: number; z: number } | null = null;
  /** Merayakan satu juara: hari tetap terang, konfeti berulang. */
  champion = false;
  /** Papan juara di layar lebar menutupi sisi kanan, jadi juaranya digeser ke kiri. */
  aside = false;
  /** Pestanya diturunkan ke bawah layar, karena tengahnya dipakai tulisan lolos dan hitung mundur. */
  low = false;
  private readonly bite = new THREE.Vector3();
  private readonly thrown = new THREE.Vector3();
  /** Adegan magrib: ayam yang gagal makan dan pintu kandangnya. */
  private mad: Hen | null = null;
  private readonly gate = gate(DOOR.w, DOOR.h);
  private readonly shoutAt = new THREE.Vector3();
  /** Balon katanya milik ayam, bukan pemain. */
  private henTalks = false;
  private slammed = false;
  private readonly podium = new Podium();
  private feathers = false;
  private tossing = false;
  private snapped = false;
  private moved = false;
  private readonly focus = new THREE.Vector3();
  private readonly shot: Shot = { eye: new THREE.Vector3(), look: new THREE.Vector3(), fov: 56 };

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.gl.toneMapping = THREE.NeutralToneMapping;
    this.gl.toneMappingExposure = 0.95;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    const pmrem = new THREE.PMREMGenerator(this.gl);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.3;
    pmrem.dispose();
    this.scene.background = this.sky;
    this.scene.fog = new THREE.Fog(this.sky, 24, 60);

    this.leftover.scale.setScalar(0.85);
    this.leftover.visible = false;
    this.scene.add(this.skylight, this.flakes.mesh, this.dusk.root, this.leftover, this.gate, this.podium.root, this.weather.root, this.soles.mesh);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target, this.hero.root, this.pointer, this.star.root);

    const crumbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    this.crumbs = new THREE.InstancedMesh(riceGeometry(12, 7), crumbMat, CRUMBS.total);
    this.crumbs.castShadow = this.crumbs.receiveShadow = true;
    this.crumbs.frustumCulled = false;
    const c = new THREE.Color();
    for (let i = 0; i < CRUMBS.total; i++) this.crumbs.setColorAt(i, c.set([0xffffff, 0xfff6e2, 0xffc527, 0xfffdf5, 0xd79a55][i % 5]));
    this.bits = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.06, 0), new THREE.MeshStandardMaterial({ color: 0xa87a4c, roughness: 1 }), this.bitState.length);
    this.bits.frustumCulled = false;
    this.scene.add(this.crumbs, this.bits);

    const flat = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.y = y;
      return o;
    };
    for (let i = 0; i < MAX_HENS; i++) {
      const fan = flat(fanGeometry(HEN.viewAngle), new THREE.MeshBasicMaterial({ color: CALM, transparent: true, opacity: 0.2, depthWrite: false }), 0.06);
      const line = new THREE.MeshBasicMaterial({ color: 0xc22a18, transparent: true, opacity: 0.95, depthTest: false });
      const closing = flat(new THREE.RingGeometry(0.9, 1, 40).rotateX(-Math.PI / 2), line, 0.08);
      const ring = new THREE.Group();
      ring.add(
        flat(new THREE.CircleGeometry(HEN.hit, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd63a26, transparent: true, opacity: 0.5, depthWrite: false }), 0.07),
        flat(new THREE.RingGeometry(HEN.hit - 0.05, HEN.hit, 40).rotateX(-Math.PI / 2), line, 0.08),
        closing,
      );
      const ask = emote('?', '#ffb01f');
      const shout = emote('!', '#ff4a30');
      const add = { bird: this.star, fan, ring, closing, ask, shout };
      for (const o of [fan, ring, ask, shout]) {
        o.visible = false;
        this.scene.add(o);
      }
      this.hens.push(add);
    }
  }

  wear(food: Food): void {
    this.food = food;
    this.dressHero(food);
    this.hero.poke(4);
  }

  /** Siapa saja yang main bareng, supaya butirnya memakai makanan pilihannya. */
  invite(cast: ReadonlyMap<number, Cast>): void {
    this.cast = cast;
    for (const [id, b] of this.crew) b.wear(cast.get(id)?.food ?? 'rice');
  }

  private dressHero(food: Food): void {
    if (food === this.worn) return;
    this.worn = food;
    this.hero.wear(food);
  }

  setQuality(level: number): void {
    this.level = level;
    this.sun.castShadow = !this.lowQuality;
    const size = level ? 1024 : 2048;
    const { shadow } = this.sun;
    if (shadow.mapSize.x !== size) {
      shadow.mapSize.set(size, size);
      shadow.map?.dispose();
      shadow.map = null;
    }
    // Bayangan remah nyaris tidak terlihat, tapi ada ratusan.
    this.crumbs.castShadow = !level;
    for (const { still } of this.scenery.values()) relief(still, !this.lowQuality);
    this.resize();
  }

  private get lowQuality(): boolean {
    return this.level >= 2;
  }

  resize(): void {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.gl.setPixelRatio(Math.min(devicePixelRatio || 1, SHARP[this.level], 1536 / Math.max(w, h)));
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.lens(this.baseFov);
  }

  private get baseFov(): number {
    return this.camera.aspect < 0.8 ? 72 : 56;
  }

  private lens(fov: number): void {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  /** Geser kamera, satuan piksel. */
  drag(dx: number, dy: number, clock: number): void {
    this.yaw = wrap(this.yaw + dx * 0.0055);
    this.pitch = clamp(this.pitch + dy * 0.004, -0.45, 0.4);
    this.lastDrag = clock;
  }

  begin(): void {
    this.yaw = 0;
    this.pitch = 0;
    this.intro = 1;
    this.shake = 0;
  }

  event(e: SimEvent, sim: Simulation): void {
    if (e.type === 'skill' || e.type === 'block' || e.type === 'land') {
      const { x, y } = e.who.body;
      (e.who === sim.me ? this.hero : this.crew.get(e.who.id))?.poke(e.type === 'skill' ? 4 : -5);
      this.burst(x, y, e.type === 'skill' ? 8 : 12, 2);
      return;
    }
    if ('who' in e && e.who !== sim.me) {
      const mate = this.crew.get(e.who.id);
      if (e.type === 'jump') mate?.poke(3.4);
      else if (e.type === 'hurt') mate?.poke(6);
      else if (e.type === 'call' && mate) mate.waving = 0.9;
      else if (e.type === 'eaten') this.burst(e.who.body.x, e.who.body.y, 14, 3);
      return;
    }
    if (e.type === 'jump') this.hero.poke(3.4);
    else if (e.type === 'call') this.hero.waving = 0.9;
    else if (e.type === 'hide') this.hero.poke(-2.5);
    else if (e.type === 'join') {
      this.friends[e.friend.id].poke(4);
      this.friends[e.friend.id].waving = 0.8;
    } else if (e.type === 'peck') {
      this.burst(e.hen.tx, e.hen.ty, 10, 2.2);
      this.shake = Math.max(this.shake, 0.6 * clamp01(1.4 - Math.hypot(e.hen.tx - sim.player.x, e.hen.ty - sim.player.y) / 4));
    } else if (e.type === 'toss') this.burst(e.cover.x === e.cover.fromX ? e.hen.tx : e.cover.fromX, e.cover.fromY, 16, 3);
    else if (e.type === 'nibble') this.burst(e.hen.x + Math.cos(e.hen.dir) * HEN.graze, e.hen.y + Math.sin(e.hen.dir) * HEN.graze, 3, 1.4);
    else if (e.type === 'hurt') {
      this.shake = 1;
      this.hero.poke(6);
    } else if (e.type === 'spot') this.hens[e.hen.id].bird.cheer();
    else if (e.type === 'enter') this.dress(e.hen);
  }

  /** Posisi layar di atas kepala pemain, untuk balon kata. */
  headOnScreen(): ScreenPoint {
    if (this.henTalks) {
      // Kepala ayam bisa menyentuh tepi atas layar. Balonnya ditahan di bawah bingkai film.
      const p = this.project(this.v.copy(this.shoutAt));
      return { ...p, y: Math.max(p.y, this.canvas.clientHeight * 0.2), visible: true };
    }
    return this.project(this.v.copy(this.heroAt).setY(this.heroAt.y + 0.42));
  }

  /** Posisi layar di atas kepala pemain lain yang masih hidup, untuk papan nama. */
  tags(sim: Simulation): { id: number; at: ScreenPoint }[] {
    if (sim.result) return [];
    return sim.survivors.filter((w) => w !== sim.me && w.alive && this.crew.has(w.id)).map((w) => ({ id: w.id, at: this.project(this.v.copy(this.crew.get(w.id)!.root.position).setY(0.55)) }));
  }

  /** Arah ayam berbahaya terdekat yang di luar layar, sebagai sudut layar. */
  threat(sim: Simulation): number | null {
    if (sim.result) return null;
    let near: Hen | null = null;
    let min = 99;
    for (const h of sim.hens.list) {
      const d = Math.hypot(h.x - sim.player.x, h.y - sim.player.y);
      const coming = h.alert > 0.3 || h.curious || (h.cover !== null && h.cover === sim.cover);
      if (coming && d < min) {
        min = d;
        near = h;
      }
    }
    if (!near || this.project(this.v.set(near.x, 2.2 * SIZE.hen, near.y)).visible) return null;
    const dx = near.x - this.heroAt.x;
    const dz = near.y - this.heroAt.z;
    const right = dx * Math.cos(this.yaw) + dz * Math.sin(this.yaw);
    const ahead = dx * Math.sin(this.yaw) - dz * Math.cos(this.yaw);
    return Math.atan2(-ahead, right);
  }

  /** `since` detik sejak ronde berakhir. Semua adegan akhir dihitung dari sini, jadi boleh dilompati. */
  draw(sim: Simulation, alpha: number, dt: number, clock: number, since: number, menu: boolean): void {
    const fresh = sim !== this.current;
    if (fresh) this.adopt(sim);
    const lost = !!sim.result && !sim.result.won;
    const won = !!sim.result?.won;
    if (lost && since > LOST.cut) this.loss ??= planLoss(sim.place, sim.result!.hen!);
    if (this.loss && since > LOST.dance && !this.moved) {
      this.moved = true;
      this.loss = planLeaf(sim.place);
      fromHen(this.loss, 1.2, 0, 3.6, this.thrown);
    }
    if (won && !this.stage) {
      this.stage = planWin(sim);
      this.mad = nearest(sim);
      this.feathers = since < WON.party;
      this.flakes.paint(this.feathers ? FEATHERS : PARTY);
    }
    this.drawHero(sim, alpha, dt, clock, since, menu, lost, won);
    this.drawHens(sim, alpha, dt, clock, since, won);
    if (lost) this.swallow(sim, since);
    this.drawFriends(sim, alpha, dt, clock, since, won);
    this.drawCrew(sim, alpha, dt, clock, since, won);
    this.moveCamera(sim, dt, clock, since, menu);
    this.drawDecoys(sim, alpha);
    this.drawCovers(sim, alpha, dt, clock, menu);
    this.drawSoles(sim, lost);
    this.drawCrumbs(sim);
    this.drawBits(dt);
    this.drawStar(dt, clock, menu);
    if (!this.calm.matches) this.live?.move(clock);
    this.air = this.breathe(sim, since, won);
    this.drawSky(menu ? 0 : sim.time / sim.round, since, lost, won);
    this.weather.draw(this.air, clock, this.camera, this.canvas.height, this.lowQuality || this.calm.matches, menu || this.loss || this.stage ? this.camera.position : this.heroAt);
    if (fresh && menu) this.warm();
    if (!this.blind && !(menu && this.warming)) this.gl.render(this.scene, this.camera);
  }

  /** Siapkan semua program gambar tanpa menahan sentuhan, termasuk untuk benda yang belum muncul. */
  private warm(): void {
    this.warming = true;
    const ready = () => void (this.warming = false);
    // Kalau browser tidak kunjung memberi kabar, gambar saja.
    setTimeout(ready, 4000);
    this.gl.compileAsync(this.scene, this.camera).then(ready, ready);
  }

  /** Foto satu detik dari adegan akhir. Harus disusul `draw` di frame yang sama, karena kanvasnya dipinjam. */
  photo(sim: Simulation, since: number, w: number, h: number): HTMLCanvasElement {
    this.gl.setPixelRatio(1);
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Detik saat ayamnya tidak berkedip.
    const clock = 1.9;
    this.posing = this.blind = this.hero.awake = true;
    // Posenya disusulkan dulu tanpa menggambar.
    for (let i = 0; i < 15; i++) this.draw(sim, 1, 0.1, clock, since, false);
    this.blind = false;
    this.draw(sim, 1, 0, clock, since, false);
    this.posing = this.hero.awake = false;
    const copy = Object.assign(document.createElement('canvas'), { width: w, height: h });
    copy.getContext('2d')!.drawImage(this.canvas, 0, 0);
    this.resize();
    return copy;
  }

  /** Foto tiga teratas di podium. Seperti `photo`, harus disusul `draw` di frame yang sama. */
  ceremony(sim: Simulation, since: number, top: readonly Ranked[], w: number, h: number): { photo: HTMLCanvasElement; steps: Step[] } {
    const { podium } = this;
    const clock = 1.9;
    this.blind = true;
    // Halamannya disiapkan dulu tanpa digambar, lalu semua yang bergerak disingkirkan dari foto.
    this.draw(sim, 1, 0, clock, since, false);
    this.blind = false;
    const away = [this.hero, ...this.crew.values(), ...this.friends].map((b) => b.root).concat(this.hens.map((o) => o.bird.root), this.covers);
    const seen = away.map((o) => o.visible);
    for (const o of away) o.visible = false;
    const steps = podium.arrange(top, this.stage!, clock, w, h);
    podium.root.visible = true;
    this.gl.setPixelRatio(1);
    this.gl.setSize(w, h, false);
    this.gl.render(this.scene, podium.camera);
    const photo = Object.assign(document.createElement('canvas'), { width: w, height: h });
    photo.getContext('2d')!.drawImage(this.canvas, 0, 0);
    podium.root.visible = false;
    away.forEach((o, i) => (o.visible = seen[i]));
    this.resize();
    return { photo, steps };
  }

  private project(v: THREE.Vector3): ScreenPoint {
    v.project(this.camera);
    const x = (v.x * 0.5 + 0.5) * this.canvas.clientWidth;
    const y = (-v.y * 0.5 + 0.5) * this.canvas.clientHeight;
    return { x, y, visible: v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 };
  }

  private travel({ name, solids, coop }: Simulation['place']): void {
    const look = SCENERY[name];
    let set = this.scenery.get(name);
    if (!set) {
      const raw = look.build(createRng(77), solids, coop.x);
      set = { still: outdoor(bake(raw)), live: look.live(createRng(78)) };
      const shine = halos(raw);
      if (shine) set.still.add(shine);
      relief(set.still, !this.lowQuality);
      this.scenery.set(name, set);
      this.scene.add(set.still, set.live.root);
    }
    for (const o of this.scenery.values()) o.still.visible = o.live.root.visible = o === set;
    this.live = set.live;
    this.clouds = (set.live.root.getObjectByName(CLOUDS) as THREE.Mesh | undefined)?.material as THREE.MeshStandardMaterial;
    this.daySky.set(look.sky);
    (this.bits.material as THREE.MeshStandardMaterial).color.set(look.dirt);
  }

  private adopt(sim: Simulation): void {
    this.current = sim;
    this.travel(sim.place);
    this.loss = this.stage = null;
    this.tossing = this.snapped = this.moved = false;
    this.mad = null;
    this.slammed = this.henTalks = false;
    this.leftover.visible = this.flakes.mesh.visible = this.dusk.root.visible = this.gate.visible = false;
    this.lens(this.baseFov);
    this.crumbVersion = -1;
    this.crumbX.set(sim.crumbs.x);
    this.crumbZ.set(sim.crumbs.y);
    for (const c of this.covers) {
      this.scene.remove(c);
      c.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      });
    }
    this.covers.length = this.coverFade.length = 0;
    for (const c of sim.covers.list) {
      const raw = SCENERY[sim.place.name].covers[c.kind](c.r / SIZE.cover, c.id);
      raw.scale.setScalar(SIZE.cover);
      const o = outdoor(bake(raw));
      this.covers.push(o);
      this.coverFade.push(1);
      this.scene.add(o);
    }
    if (!this.friends.length && !sim.shared) {
      for (const f of sim.friends.list) {
        const b = new Buddy(false, f.food);
        this.friends.push(b);
        this.scene.add(b.root);
      }
    }
    for (const b of this.friends) b.root.visible = !sim.shared;
    for (const b of this.crew.values()) b.root.visible = false;
    for (const h of this.hens) {
      if (h.bird !== this.star) this.scene.remove(h.bird.root);
      h.bird = this.star;
      for (const o of [h.fan, h.ring, h.ask, h.shout]) o.visible = false;
    }
    for (const h of sim.hens.list) this.dress(h);
    this.hero.root.visible = true;
    this.hero.root.rotation.set(0, 0, 0);
  }

  /** Bentuk ayam disimpan supaya ronde berikutnya tidak membuat ulang. */
  private readonly wardrobe = new Map<string, Chicken>();
  private dress(h: Hen): void {
    const key = `${h.id}${h.rooster}`;
    const bird = this.wardrobe.get(key) ?? new Chicken(h.id, h.rooster);
    this.wardrobe.set(key, bird);
    bird.root.visible = true;
    this.hens[h.id].bird = bird;
    this.scene.add(bird.root);
  }

  private burst(x: number, z: number, n: number, up: number): void {
    if (this.lowQuality) return;
    for (let i = 0; i < n; i++) {
      const b = this.bitState[this.nextBit++ % this.bitState.length];
      const t = Math.random() * Math.PI * 2;
      const out = 0.6 + Math.random() * 1.8;
      b.p.set(x, 0.1, z);
      b.v.set(Math.cos(t) * out, up * (0.6 + Math.random() * 0.6), Math.sin(t) * out);
      b.life = 0.8;
    }
  }

  private drawDecoys(sim: Simulation, alpha: number): void {
    for (const [id, o] of this.decoys) {
      if (sim.decoys.some((d) => d.id === id)) continue;
      this.scene.remove(o);
      this.decoys.delete(id);
    }
    for (const d of sim.decoys) {
      let o = this.decoys.get(d.id);
      if (!o) {
        o = decoyModel(d.kind);
        this.decoys.set(d.id, o);
        this.scene.add(o);
      }
      const fly = clamp01((d.landAt - (sim.tick - 1 + alpha)) / SKILL.tossTime);
      o.position.set(lerp(d.x, d.fromX, fly), 4 * 1.4 * fly * (1 - fly), lerp(d.y, d.fromY, fly));
      o.rotation.set(fly * 9, d.id, 0);
      o.scale.setScalar(clamp((d.until - sim.tick) / 20, 0.01, 1) * SMALL);
    }
  }

  /** Perubahan rupa dan debu selama skill berjalan. Mengembalikan tinggi letupannya. */
  private trick(b: Buddy, who: Survivor, sim: Simulation, alpha: number, dt: number): number {
    const on = sim.result ? null : skillOn(who.body, sim.tick);
    b.trick = on;
    if ((on === 'corn' || on === 'worm') && Math.random() < dt * 14) this.burst(who.body.x, who.body.y, 1, 1.2);
    return on === 'popcorn' ? leapHeight(who.body, sim.tick - 1 + alpha) : 0;
  }

  private drawHero(sim: Simulation, alpha: number, dt: number, clock: number, since: number, menu: boolean, lost: boolean, won: boolean): void {
    const p = sim.player;
    const h = this.hero;
    h.crowned = this.champion && won && since > WON.party;
    this.dressHero((sim.shared ? this.cast.get(sim.me.id)?.food : null) ?? this.food);
    let lift = sim.result ? 0 : jumpHeight(jumpAge(p, sim.tick - 1 + alpha), sim.tick < p.flungUntil + 4 ? 1.7 : 1);
    lift = Math.max(lift, this.trick(h, sim.me, sim, alpha, dt));
    if (won && since > WON.party) lift = this.leap(since - WON.party);
    if (this.wasLift > 0.01 && lift <= 0.01) h.poke(-4.5);
    this.wasLift = lift;
    const danger = menu ? 'open' : sim.danger;
    const scared = won && since < WON.door;
    const glad = won && since > WON.sure;
    h.mood = lost || scared || (!won && danger === 'chase') || danger === 'suspect' ? 'panic' : glad ? 'happy' : danger === 'hidden' ? 'hide' : 'calm';
    if (this.posing && won) h.mood = 'calm';
    if (menu && clock % 4 < dt) h.waving = 1.4;
    if (won && since > WON.party && h.waving < 0.2) h.waving = 1.4;
    // Meronta selama terjepit paruh, lalu jungkir balik di udara.
    if (this.loss && since < LOST.toss) h.waving = 0.3;
    const spin = lost && since > LOST.toss ? 0.02 : 0;
    const go = sim.result || menu ? 0 : 1;
    // Membelakangi kamera saat menonton matahari tenggelam.
    const back = won && since < WON.peek ? Math.PI : 0;
    h.size = menu ? 1 : this.grain;
    h.lean = menu ? 0.5 : this.tilt;
    h.update(dt, clock, p.vx * go, p.vy * go, lift + spin, 0, menu ? 0 : this.viewYaw + back);
    if (!lost) {
      if (won) this.seat(0, 0, since, h.root.position);
      else h.root.position.set(lerp(p.prevX, p.x, alpha), 0, lerp(p.prevY, p.y, alpha));
      h.root.visible = !sim.mercy || !!sim.result || clock % 0.2 < 0.13;
    }
    this.heroAt.copy(h.root.position);
    this.heroAt.y += h.height;
    this.pointer.visible = !lost && !menu && !won;
    // Selalu di atas butirnya menurut layar, supaya tidak menutupinya saat dilihat dari atas.
    this.pointer.quaternion.copy(this.camera.quaternion);
    this.pointer.position.set(0, 0.24 + Math.sin(clock * 5) * 0.02, 0).applyQuaternion(this.camera.quaternion).add(this.heroAt);
  }

  /** Lompatan besar saat pesta mulai, lalu lompatan kecil yang mendarat di awal tiap birama. */
  private leap(t: number): number {
    const first = FEAST_BEAT * 3;
    if (t < FEAST_BEAT * 4) return t < first ? Math.sin((t / first) * Math.PI) * 1.05 : 0;
    const left = FEAST_BEAT * 4 - (t % (FEAST_BEAT * 4));
    return left < 0.6 ? Math.sin((left / 0.6) * Math.PI) * 0.4 : 0;
  }

  /** Tempat pemain (0) dan teman ke-`i` dari `n` selama adegan selamat. */
  private seat(i: number, n: number, since: number, out: THREE.Vector3): THREE.Vector3 {
    if (since < WON.peek) return out.set(SUNSET.x + (i % 2) * 0.12, 0, SUNSET.z + Math.ceil(i / 2) * (i % 2 ? -0.52 : 0.52));
    const { x, z } = this.stage!;
    if (!i) return out.set(x, 0, z);
    // Teman datang dari kiri kanan dan berjajar melengkung di belakang pemain.
    const a = -Math.PI / 2 + (n > 1 ? (i - 1) / (n - 1) - 0.5 : 0.3) * 2.7;
    const r = lerp(3, 0.72, smoothstep(since, WON.party - 0.1, WON.party + 1));
    return out.set(x + Math.cos(a) * r, 0, z + Math.sin(a) * r);
  }

  /** Terjepit di paruh, dilempar ke atas, ditelan, lalu hanya daunnya yang turun. */
  private swallow(sim: Simulation, since: number): void {
    const hen = sim.result!.hen!;
    const { bird } = this.hens[hen.id];
    const at = this.hero.root.position;
    bird.root.updateMatrixWorld();
    bird.head.localToWorld(this.bite.copy(BITE));
    this.hero.root.visible = since < LOST.snap;
    at.copy(this.bite);
    at.y -= 0.27;
    if (since > LOST.toss && since < LOST.snap) {
      if (!this.tossing) this.thrown.copy(at);
      this.tossing = true;
      const u = (since - LOST.toss) / (LOST.snap - LOST.toss);
      at.lerpVectors(this.thrown, at, u);
      at.y += 4 * 2.5 * u * (1 - u);
    }
    this.heroAt.copy(at);
    this.heroAt.y += this.hero.height;
    if (since >= LOST.snap && !this.snapped) {
      this.snapped = true;
      if (since < LOST.dance) this.shake = 1;
      this.flakes.paint(FEATHERS);
      if (!this.moved) this.thrown.copy(this.bite);
    }
    if (this.snapped) this.flakes.draw(since - LOST.snap, this.thrown.x, this.thrown.y, this.thrown.z, 1.5, 0.9, 0.07);
    if (!this.loss) return;
    const k = clamp01((since - LOST.dance) / (LOST.landed - LOST.dance));
    const swing = Math.sin(k * Math.PI * 3.5) * (1 - k);
    this.leftover.visible = since > LOST.dance;
    fromHen(this.loss, 3.2, 0.5 + swing * 0.45, lerp(2.6, 0.05, k), this.leftover.position);
    this.leftover.rotation.set(0, k * 2, swing * 0.8 + (1.35 * smoothstep(k, 0.85, 1)));
  }

  private drawFriends(sim: Simulation, alpha: number, dt: number, clock: number, since: number, won: boolean): void {
    let row = 0;
    sim.friends.list.forEach((f, i) => {
      const b = this.friends[i];
      b.root.visible = f.state !== 'gone';
      if (f.state === 'gone') return;
      const party = won && f.state === 'follow';
      let lift = jumpHeight((sim.tick - 1 + alpha - f.jumpTick) / HZ);
      const go = sim.result ? 0 : HZ;
      let vx = (f.x - f.prevX) * go;
      let vz = (f.y - f.prevY) * go;
      if (party) {
        const before = this.v.copy(b.root.position);
        this.seat(++row, sim.friends.following, since, b.root.position);
        b.root.visible = since < WON.peek || since > WON.party - 0.1;
        const rolling = dt > 0 && since > WON.party && since < WON.party + 1;
        vx = rolling ? (b.root.position.x - before.x) / dt : 0;
        vz = rolling ? (b.root.position.z - before.z) / dt : 0;
        const beat = (since - WON.party + row * FEAST_BEAT) % (FEAST_BEAT * 4);
        lift = since > WON.party + 1 && beat < 0.5 ? Math.sin((beat / 0.5) * Math.PI) * 0.32 : 0;
      } else b.root.position.set(lerp(f.prevX, f.x, alpha), 0, lerp(f.prevY, f.y, alpha));
      if ((f.state === 'idle' && (clock + i * 0.7) % 3 < dt) || (party && since > WON.party && b.waving < 0.2)) b.waving = 1.2;
      b.mood = won ? 'happy' : f.state === 'follow' ? this.hero.mood : 'calm';
      b.size = this.grain;
      b.lean = this.tilt;
      b.update(dt, clock, vx, vz, lift, 0, this.viewYaw + (party && since < WON.peek ? Math.PI : 0));
    });
  }

  private drawCrew(sim: Simulation, alpha: number, dt: number, clock: number, since: number, won: boolean): void {
    if (!sim.shared) return;
    const mates = sim.survivors.filter((w) => w !== sim.me);
    const alive = mates.filter((w) => w.alive).length;
    this.crewAt(sim.me.id).root.visible = false;
    let row = 0;
    for (const w of mates) {
      const b = this.crewAt(w.id);
      const p = w.body;
      b.root.visible = w.alive;
      if (!w.alive) continue;
      let lift = jumpHeight(jumpAge(p, sim.tick - 1 + alpha), sim.tick < p.flungUntil + 4 ? 1.7 : 1);
      lift = Math.max(lift, this.trick(b, w, sim, alpha, dt));
      const go = sim.result ? 0 : 1;
      if (won) {
        this.seat(++row, alive, since, b.root.position);
        b.root.visible = since < WON.peek || since > WON.party - 0.1;
        const beat = (since - WON.party + row * FEAST_BEAT) % (FEAST_BEAT * 4);
        lift = since > WON.party + 1 && beat < 0.5 ? Math.sin((beat / 0.5) * Math.PI) * 0.32 : 0;
        if (since > WON.party && b.waving < 0.2) b.waving = 1.2;
      } else {
        b.root.position.set(lerp(p.prevX, p.x, alpha), 0, lerp(p.prevY, p.y, alpha));
        b.root.visible = !w.mercy(sim.tick) || clock % 0.2 < 0.13;
        // Jangan menghalangi kamera adegan ditelan.
        if (this.loss) b.root.visible = offLine(p.x, p.y, this.shot.eye, this.focus) > 0.5;
      }
      const danger = sim.dangerOf(w);
      b.mood = won ? 'happy' : danger === 'chase' || danger === 'suspect' ? 'panic' : danger === 'hidden' ? 'hide' : 'calm';
      b.size = this.grain;
      b.lean = this.tilt;
      b.update(dt, clock, p.vx * go, p.vy * go, lift, 0, this.viewYaw + (won && since < WON.peek ? Math.PI : 0));
    }
  }

  /** Besar butir di gambar ini: kecil selama main, penuh di adegan akhir yang dilihat dari dekat. */
  private get grain(): number {
    return this.loss || this.stage ? 1 : SMALL;
  }

  /** Kameranya dari atas selama main, jadi wajahnya ikut mendongak. */
  private get tilt(): number {
    return this.loss || this.stage ? 0.5 : clamp(this.steep, 0.5, 1.4);
  }

  private crewAt(id: number): Buddy {
    let b = this.crew.get(id);
    if (!b) {
      b = new Buddy(false, this.cast.get(id)?.food ?? 'rice');
      this.crew.set(id, b);
      this.scene.add(b.root);
    }
    return b;
  }

  private drawHens(sim: Simulation, alpha: number, dt: number, clock: number, since: number, won: boolean): void {
    for (const h of sim.hens.list) {
      const view = this.hens[h.id];
      if (view.bird === this.star) this.dress(h);
      const { bird } = view;
      // Seperti butirnya, ayam tampil penuh di adegan akhir.
      const size = (bird.size = this.loss || this.stage ? 1 : SIZE.hen);
      let dir = h.prevDir + wrap(h.dir - h.prevDir) * alpha;
      let x = lerp(h.prevX, h.x, alpha);
      let z = lerp(h.prevY, h.y, alpha);
      let hop = 0;
      const e = sim.tick - 1 + alpha - h.since;
      const p = this.pose;
      Object.assign(p, { down: 0, look: -h.look, speed: h.speed, kick: false, angry: h.alert, snap: 8, gape: 0, dance: null });
      p.head.set(0, 4.1, 1.35);
      if (h.state === 'graze') {
        // Kepala turun tepat saat simulasi memakan remah.
        const dip = Math.sin(((e % 34) / 34) * Math.PI);
        p.head.set(0, lerp(2, 0.95, dip), 1.8);
        p.down = 1;
        p.snap = 14;
      } else if (h.state === 'scratch') {
        p.head.set(Math.sin(clock * 3) * 0.2, 1.9, 1.75);
        p.down = 0.9;
        p.kick = true;
      } else if (h.state === 'flee') {
        // Kepedasan: kepala menggeleng dengan paruh menganga.
        p.head.set(Math.sin(clock * 21) * 0.45, 3.5, 1.7);
        p.gape = 0.8;
        p.snap = 16;
      } else if (h.state === 'chase') p.head.set(0, 3.1, 2);
      else if (h.state === 'aim' || h.state === 'strike' || (h.state === 'recover' && e < 14)) {
        const dx = (h.tx - x) / size;
        const dz = (h.ty - z) / size;
        if (h.state === 'aim') {
          p.head.set(0, 3.9, 0.95);
          p.down = 0.45;
          p.snap = 12;
        } else {
          p.head.set(dx * Math.sin(dir) - dz * Math.cos(dir), 0.95, dx * Math.cos(dir) + dz * Math.sin(dir) - 0.15);
          p.down = 1;
          p.snap = 40;
        }
      }
      if (this.loss) {
        p.angry = p.look = p.speed = 0;
        p.kick = false;
        if (sim.result?.hen === h) {
          ({ x, z, dir } = this.loss);
          this.devour(since, p);
          // Kepalanya tegak dan serong, supaya matanya kelihatan di foto.
          if (this.posing) Object.assign(p, { down: 0.35, look: 0.8 * this.loss.side });
          bird.lump = since > LOST.snap && since < LOST.swallowed ? 1.05 - ((since - LOST.snap) / (LOST.swallowed - LOST.snap)) * 1.1 : 9;
        } else {
          p.head.set(0, 4.1, 1.35);
          p.down = 0;
          bird.root.visible = offLine(x, z, this.shot.eye, this.focus) > 1.7 && Math.hypot(x - this.loss.x, z - this.loss.z) > 2;
        }
      }
      if (this.loss && since > LOST.dance) {
        const d = dance(this.beat ?? (since - LOST.dance) / DANCE_BEAT, p);
        x -= Math.sin(dir) * d.side;
        z += Math.cos(dir) * d.side;
        dir += d.turn;
        hop = d.hop;
      }
      if (won) {
        bird.root.visible = since < WON.peek && h === this.mad;
        if (bird.root.visible) {
          const at = fury(since, sim.place.coop.x, p);
          ({ x, z, dir, hop } = at);
          this.fume(at, since, dt, clock);
        }
      }
      bird.root.position.set(x, hop, z);
      bird.root.rotation.y = Math.PI / 2 - dir;
      bird.update(dt, clock, p);

      const sight = sim.hens.view(h);
      const live = !sim.result;
      view.fan.visible = live && sight.range > 0 && h.state !== 'aim' && h.state !== 'chase';
      view.fan.position.set(x, 0.06, z);
      view.fan.rotation.y = -(dir + h.look);
      view.fan.scale.setScalar(Math.max(0.01, sight.range));
      const fan = view.fan.material as THREE.MeshBasicMaterial;
      fan.color.lerpColors(CALM, WARY, clamp01(h.alert * 2.5)).lerp(MAD, clamp01(h.alert * 1.6 - 0.6));
      fan.opacity = 0.34 + h.alert * 0.16;

      const aiming = live && (h.state === 'aim' || h.state === 'strike');
      view.ring.visible = aiming;
      if (aiming) {
        const left = h.state === 'aim' ? 1 - clamp01(e / (h.until - h.since)) : 0;
        view.ring.position.set(h.tx, 0, h.ty);
        view.closing.scale.setScalar(HEN.hit * (1 + left * 1.6));
      }
      const top = (bird.headAt.y + 0.4) * size;
      view.shout.visible = live && h.alert >= 1;
      view.ask.visible = live && !view.shout.visible && (h.alert > 0.3 || h.curious);
      for (const s of [view.ask, view.shout]) {
        // Di samping kepala, supaya tidak keluar dari atas layar.
        s.position.set(x + (Math.cos(dir) * 1.3 + Math.cos(this.viewYaw) * 1.2) * size, top + Math.sin(clock * 7) * 0.06, z + (Math.sin(dir) * 1.3 + Math.sin(this.viewYaw) * 1.2) * size);
        s.scale.setScalar(clamp(s.position.distanceTo(this.camera.position) * 0.095, 0.5, 1.5));
      }
    }
  }

  /** Debu, bulu rontok, dan guncangan yang mengikuti amukannya. */
  private fume(at: Spot, since: number, dt: number, clock: number): void {
    crown(at, this.pose, this.shoutAt);
    const raging = since > WON.rage + 0.3 && since < WON.door;
    if (!raging) return;
    this.shake = Math.max(this.shake, 0.3 + Math.abs(Math.sin(clock * 15)) * 0.35);
    if (Math.random() < dt * 16) this.burst(at.x, at.z + 0.4, 3, 2.4);
  }

  /** Pintu kandang dan bulu yang beterbangan di adegan magrib. */
  private drawGate(sim: Simulation, since: number): void {
    const { x } = sim.place.coop;
    this.henTalks = since < WON.peek;
    this.gate.visible = since > WON.door && !this.champion;
    this.gate.position.set(x - DOOR.w / 2, 0.08, DOOR.z);
    this.gate.rotation.y = -swing(since);
    if (since > WON.door + SLAM && !this.slammed) {
      this.slammed = true;
      if (since < WON.peek) {
        this.shake = 1;
        this.burst(x, DOOR.z + 0.5, 17, 2.4);
      }
    }
    if (since < WON.door) this.flakes.draw(since - WON.rage - 0.3, MISS.x, 2.6, MISS.z, 2.6, 1.7, 0.09);
    else if (since < WON.peek) this.flakes.draw(since - WON.door - SLAM, x, 1.4, DOOR.z + 0.4, 1.9, 1.6, 0.09);
    else if (since < WON.party) this.flakes.mesh.visible = false;
    if (this.feathers && since > WON.party) {
      this.feathers = false;
      this.flakes.paint(PARTY);
    }
  }

  /** Gerak kepala ayam selama menelan. */
  private devour(t: number, p: HenPose): void {
    if (t < LOST.dip) {
      // Mengibaskan mangsa ke kiri dan kanan.
      p.head.set(Math.sin(t * 13) * 0.1, 4, 1.35);
      p.look = Math.sin(t * 13) * 0.12;
      p.gape = 0.35;
      p.snap = 14;
    } else if (t < LOST.toss) {
      p.head.set(0, 3.1, 1.7);
      p.down = 0.35;
      p.gape = 0.35;
      p.snap = 12;
    } else if (t < LOST.snap) {
      p.head.set(0, 4.5, 0.75);
      p.down = -0.95;
      p.gape = smoothstep(t, LOST.toss + 0.1, LOST.toss + 0.4);
      p.snap = 13;
    } else if (t < LOST.swallowed) {
      p.head.set(0, 4.5, 0.95);
      p.down = -0.55;
      p.snap = 9;
    } else {
      p.head.set(0, 4.1, 1.35);
      p.down = 0;
      p.snap = 6;
    }
  }

  private drawCovers(sim: Simulation, alpha: number, dt: number, clock: number, menu: boolean): void {
    const t = sim.tick - 1 + alpha;
    sim.covers.list.forEach((c, i) => {
      const o = this.covers[i];
      const fly = 1 - clamp01((c.landAt - t) / COVER.fly);
      o.position.set(lerp(c.fromX, c.x, fly), Math.sin(fly * Math.PI) * 2.4, lerp(c.fromY, c.y, fly));
      if (fly >= 1) o.position.set(c.x, 0, c.y);
      // Daunnya bergeser menutupi pemain yang baru menyentuh tepinya.
      if (this.coverFade[i] < 0.99) {
        const pull = ((1 - this.coverFade[i]) / 0.58) * 0.6;
        o.position.x += (this.heroAt.x - c.x) * pull;
        o.position.z += (this.heroAt.z - c.y) * pull;
      }
      const shaken = !sim.result && sim.hens.list.some((h) => h.state === 'scratch' && h.cover === c);
      const w = shaken ? 1 : 0;
      o.rotation.set(Math.sin(clock * 31) * 0.09 * w + (1 - fly) * 7, c.angle + Math.sin(clock * 23) * 0.12 * w, Math.sin(clock * 27) * 0.08 * w);
      const mine = sim.cover === c && !sim.result;
      this.coverFade[i] += ((mine ? 0.42 : 1) - this.coverFade[i]) * damp(12, dt);
      // Menu dan adegan akhir: singkirkan yang menghalangi kamera.
      if (menu) o.visible = offLine(c.x, c.y, this.eye, this.heroAt) > c.r + 0.2;
      else o.visible = !(this.loss || this.stage) || offLine(c.x, c.y, this.shot.eye, this.focus) > c.r + 0.35;
      const see = this.coverFade[i] < 0.99;
      o.traverse((m) => {
        if (!(m instanceof THREE.Mesh)) return;
        const mat = m.material as THREE.Material;
        if (mat.transparent !== see) {
          mat.transparent = see;
          mat.needsUpdate = true;
        }
        mat.opacity = this.coverFade[i];
        mat.depthWrite = !see;
      });
    });
  }

  /** Tanpa bayangan matahari di HP lambat, bayangan halusnya dipertebal. */
  private drawSoles(sim: Simulation, lost: boolean): void {
    const { soles } = this;
    const k = this.lowQuality ? 1.5 : 1;
    soles.begin();
    for (const s of sim.place.solids) soles.put(s.x, s.y, s.r * 1.55, s.r * 1.55, 0, 0.5 * k);
    this.covers.forEach((o, i) => {
      const { r, kind } = sim.covers.list[i];
      if (o.visible) soles.put(o.position.x, o.position.z, r * (kind === 'shell' ? 1.4 : 1.6), r * (kind === 'leaf' ? 1.2 : 1.4), o.rotation.y, 0.42 * k * clamp01(1 - o.position.y * 1.5));
    });
    if (!lost) soles.put(this.heroAt.x, this.heroAt.z, 0.42 * this.hero.size, 0.42 * this.hero.size, 0, 0.5 * k * clamp01(1 - this.wasLift * 1.2));
    for (const b of [...this.friends, ...this.crew.values()]) if (b.root.visible) soles.put(b.root.position.x, b.root.position.z, 0.4 * b.size, 0.4 * b.size, 0, 0.4 * k);
    soles.end();
  }

  private drawCrumbs(sim: Simulation): void {
    const { angle, eaten, version } = sim.crumbs;
    const fresh = version !== this.crumbVersion;
    this.crumbVersion = version;
    let dirty = fresh;
    for (let i = 0; i < CRUMBS.total; i++) {
      let moved = false;
      if (!eaten[i] && this.wasLift < 0.05 && !sim.result) {
        // Tersenggol pemain: bergeser sedikit.
        const dx = this.crumbX[i] - this.heroAt.x;
        const dz = this.crumbZ[i] - this.heroAt.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < NUDGE * NUDGE) {
          const d = Math.sqrt(d2) || 0.01;
          this.crumbX[i] += (dx / d) * (NUDGE - d) * 0.35;
          this.crumbZ[i] += (dz / d) * (NUDGE - d) * 0.35;
          moved = true;
        }
      }
      if (!fresh && !moved) continue;
      dirty = true;
      if (eaten[i]) this.crumbs.setMatrixAt(i, this.m.makeScale(0, 0, 0));
      else {
        this.e.set(Math.PI / 2, 0, angle[i] + this.crumbX[i] * 3 + this.crumbZ[i] * 2);
        this.crumbs.setMatrixAt(i, this.m.compose(this.v.set(this.crumbX[i], GRAIN.x * SMALL, this.crumbZ[i]), this.q.setFromEuler(this.e), this.s.copy(GRAIN).multiplyScalar(SMALL * (0.85 + (i % 7) * 0.04))));
      }
    }
    if (dirty) this.crumbs.instanceMatrix.needsUpdate = true;
  }

  private drawBits(dt: number): void {
    this.bitState.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt;
        b.v.y -= 9 * dt;
        b.p.addScaledVector(b.v, dt);
        if (b.p.y < 0.05) b.v.y = Math.abs(b.v.y) * 0.3;
      }
      this.bits.setMatrixAt(i, b.life > 0 ? this.m.makeTranslation(b.p.x, Math.max(0.05, b.p.y), b.p.z) : this.m.makeScale(0, 0, 0));
    });
    this.bits.instanceMatrix.needsUpdate = true;
  }

  private drawStar(dt: number, clock: number, menu: boolean): void {
    this.star.root.visible = menu;
    if (!menu) return;
    const p = this.pose;
    const dip = clock % 7 > 5.2;
    Object.assign(p, { down: dip ? 1 : 0, look: Math.sin(clock * 0.7) * 0.4, speed: 0, kick: false, angry: 0, snap: 9, gape: 0, dance: null });
    p.head.set(0, dip ? 1.3 + Math.sin(clock * 9) * 0.35 : 4.1, dip ? 1.8 : 1.35);
    this.star.root.position.set(PLAYER.startX + 1.1, 0, PLAYER.startY - 9.6);
    this.star.root.rotation.y = -0.25;
    this.star.update(dt, clock, p);
  }

  /** Hujannya reda waktu magrib supaya mataharinya kelihatan. Saljunya tetap turun pelan di pesta. */
  private breathe(sim: Simulation, since: number, won: boolean): Air {
    const air = forecastOf(sim).at(sim.time);
    if (!won) return air;
    const clear = smoothstep(since, 0, WON.rage);
    return { ...air, cloud: air.cloud * (1 - clear * 0.8), rain: air.rain * (1 - clear), snow: air.snow * (1 - clear * 0.5) };
  }

  /** `day` 0 pagi, 1 magrib. */
  private drawSky(day: number, since: number, lost: boolean, won: boolean): void {
    const k = smoothstep(day, 0.45, 1);
    const ember = won && !this.champion ? smoothstep(since, 0, WON.door) : 0;
    const night = won && !this.champion ? smoothstep(since, WON.party, WON.end) : 0;
    const sad = lost ? smoothstep(since, LOST.snap, LOST.dance) * (0.75 - smoothstep(since, LOST.dance, LOST.landed) * 0.4) : 0;
    const { cloud, snow } = this.air;
    this.grey.lerpColors(GREY_SKY, SNOW_SKY, Math.max(snow, this.air.white * 0.6));
    this.sky.lerpColors(this.daySky, DUSK_SKY, k).lerp(this.grey, cloud * (0.9 - k * 0.45)).lerp(EMBER_SKY, ember).lerp(NIGHT_SKY, night).lerp(SAD_SKY, sad);
    (this.scene.fog as THREE.Fog).color.copy(this.sky);
    this.sun.color.lerpColors(DAY_SUN, DUSK_SUN, k);
    this.sun.intensity = lerp(2.7, 2.1, k) * (1 - night * 0.45) * (1 - sad * 0.4) * (1 - cloud * 0.62);
    this.skylight.intensity = 1.1 - k * 0.3 - ember * 0.25 - night * 0.1 + cloud * 0.45;
    // Lampu menyala menjelang magrib, dan sebagian saat langit gelap.
    light.lamp.value = Math.max(smoothstep(day, 0.45, 0.85), cloud * 0.55);
    light.rim.value.lerpColors(DAY_RIM, DUSK_RIM, k).multiplyScalar(1 - cloud * 0.35);
    this.clouds?.color.lerpColors(WHITE, GREY_CLOUD, cloud);
    if (this.clouds) this.clouds.emissiveIntensity = 0.25 * (1 - cloud * 0.8);
    const at = this.loss || this.stage ? this.focus : this.heroAt;
    this.sun.target.position.set(at.x, 0, at.z);
    this.sun.position.set(at.x - lerp(7, 13, k), lerp(16, 7.5, k) - ember * 2.5, at.z + 6);
    if (!won) return;
    this.drawGate(this.current!, since);
    this.dusk.root.visible = !this.champion;
    if (!this.champion) this.dusk.draw(since, this.stage!);
    const age = since - WON.party;
    if (age > 0) this.flakes.draw(this.champion ? age % CHAMPION.again : age, this.stage!.x, 0.1, this.stage!.z - 0.3, 2.3, 2.6, 0.05);
  }

  /** Kamera adegan akhir. Mengembalikan false kalau belum mulai. */
  private film(sim: Simulation, since: number, clock: number): boolean {
    if (!this.loss && !this.stage) return false;
    const narrow = this.camera.aspect < 0.8;
    const { shot } = this;
    if (this.loss) {
      lossShot(since, this.loss, this.bite, this.heroAt, this.thrown, this.leftover.position, narrow, shot);
      if (this.posing) shot.look.y += 0.07;
      this.focus.set(this.loss.x, 0, this.loss.z);
    } else {
      // Juara cuma sendirian, jadi kameranya boleh lebih dekat.
      winShot(since, this.stage!, sim.place.coop.x, this.wasLift, narrow && !this.champion, shot);
      if (this.posing) {
        shot.eye.lerp(shot.look, 0.42);
        shot.look.y -= 0.02;
      }
      if (this.aside && this.camera.aspect > 1) shot.look.x += 0.34;
      if (this.low) shot.look.y += (narrow ? 0.75 : 0.62) * smoothstep(since, WON.party, WON.party + 0.8);
      if (since < WON.door) this.focus.set(SUNSET.x - 2, 0, SUNSET.z - 0.3);
      else if (since < WON.peek) this.focus.set(sim.place.coop.x, 0, DOOR.z);
      else this.focus.set(this.stage!.x, 0, this.stage!.z);
    }
    this.eye.copy(shot.eye);
    this.look.copy(shot.look);
    this.viewYaw = Math.atan2(this.heroAt.x - this.eye.x, this.eye.z - this.heroAt.z);
    const fov = shot.fov * (narrow ? 1.28 : 1);
    if (this.camera.fov !== fov) this.lens(fov);
    this.place();
    this.jolt(clock);
    return true;
  }

  private jolt(clock: number): void {
    if (!this.shakeEnabled || this.shake <= 0) return;
    this.camera.position.x += Math.sin(clock * 90) * 0.07 * this.shake;
    this.camera.position.y += Math.cos(clock * 77) * 0.07 * this.shake;
  }

  private moveCamera(sim: Simulation, dt: number, clock: number, since: number, menu: boolean): void {
    this.shake = Math.max(0, this.shake - dt * 3);
    if (this.film(sim, since, clock)) return;
    const at = this.heroAt;
    const narrow = this.camera.aspect < 0.8;
    const p = sim.player;
    if (menu) {
      const sway = Math.sin(clock * 0.45) * 0.22;
      if (this.camera.fov !== this.baseFov) this.lens(this.baseFov);
      const far = narrow ? 1.5 : 1.25;
      this.eye.set(at.x + Math.sin(sway) * far, 0.42, at.z + Math.cos(sway) * far);
      // Di layar tegak butirnya dinaikkan, di antara judul dan pilihan karakter.
      this.look.set(at.x, narrow ? -0.07 : 0.4, at.z);
      this.place();
      return;
    }
    // Ikuti arah lari pelan-pelan, kecuali pemain baru saja memutar kamera sendiri.
    const speed = Math.hypot(p.vx, p.vy) / PLAYER.speed;
    if (!sim.result && speed > 0.2 && clock - this.lastDrag > 1.2) {
      this.yaw = wrap(this.yaw + Math.sin(wrap(Math.atan2(p.vx, -p.vy) - this.yaw)) * Math.min(1, speed) * 0.85 * dt);
    }
    this.intro = Math.max(0, this.intro - dt / 1.6);
    const turn = this.yaw + Math.PI * smoothstep(this.intro, 0, 1);
    this.viewYaw = turn;
    const looming = !sim.result && sim.hens.list.some((h) => (h.alert > 0.3 || h.state === 'scratch') && Math.hypot(h.x - p.x, h.y - p.y) < 5);
    this.lift += ((looming ? 1 : 0) - this.lift) * damp(3.5, dt);
    // Dari atas miring, dengan lensa sempit supaya benda dekat dan jauh besarnya mirip.
    const far = (narrow ? 11 : 9.4) + this.lift * 0.9;
    const angle = (narrow ? 0.86 : 0.8) - this.lift * 0.08 + this.pitch;
    const goal = vantage(at, turn, far, Math.min(angle, 1.35), sim.place.solids);
    // Maju mundurnya dihaluskan lebih pelan daripada mengikuti pemain, supaya tidak menyentak saat melewati benda.
    const calm = this.intro > 0 ? 1 : damp(4, dt);
    const inside = room(at, turn);
    this.back = Math.min(inside, this.back + (Math.hypot(goal.x - at.x, goal.z - at.z) - this.back) * calm);
    this.high += (goal.y - this.high) * calm;
    this.eye.lerp(this.v.set(at.x - Math.sin(turn) * this.back, this.high, at.z + Math.cos(turn) * this.back), this.intro > 0 ? 1 : damp(11, dt));
    // Titik tatapnya sejauh sudut yang sama dari pemain, jadi letaknya di layar tetap walau kameranya naik.
    const { x, y, z } = this.eye;
    const reach = Math.hypot(x - at.x, z - at.z);
    const down = Math.atan2(y - 0.3, reach);
    const ahead = Math.max(0.6, (y - 0.4) / Math.tan(down - (narrow ? 0.14 : 0.16)) - reach);
    this.steep += (down - this.steep) * damp(8, dt);
    this.look.lerp(this.s.set(at.x + Math.sin(turn) * ahead, 0.4 + this.lift * 0.5, at.z - Math.cos(turn) * ahead), this.intro > 0 ? 1 : damp(14, dt));
    const fov = narrow ? 54 : 44;
    if (this.camera.fov !== fov) this.lens(fov);
    this.place();
    this.jolt(clock);
  }

  private place(): void {
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.look);
  }
}
