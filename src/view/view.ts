import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COOP, COVER, CRUMBS, HEN, HZ, PLAYER, ROUND, SOLIDS, YARD } from '../game/config';
import type { Food } from '../game/friends';
import type { Hen } from '../game/hens';
import { jumpAge, jumpHeight } from '../game/player';
import type { SimEvent, Simulation } from '../game/simulation';
import { Buddy, Chicken, cover, emote, fanGeometry, GRAIN, marker, riceGeometry, yard, type HenPose } from './models';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const clamp01 = (v: number) => clamp(v, 0, 1);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

const DAY_SKY = new THREE.Color(0xa9dcea);
const DUSK_SKY = new THREE.Color(0xf2a565);
const DAY_SUN = new THREE.Color(0xfff1d6);
const DUSK_SUN = new THREE.Color(0xff9a4a);
const CALM = new THREE.Color(0xfff27a);
const WARY = new THREE.Color(0xffb01f);
const MAD = new THREE.Color(0xe03a22);
const MAX_HENS = 5;

interface HenView {
  bird: Chicken;
  fan: THREE.Mesh;
  ring: THREE.Group;
  closing: THREE.Mesh;
  ask: THREE.Sprite;
  shout: THREE.Sprite;
  fade: number;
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
  private lastDrag = -9;
  private readonly gl: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(55, 1, 0.05, 90);
  private readonly sun = new THREE.DirectionalLight(DAY_SUN, 2.7);
  private readonly sky = new THREE.Color(DAY_SKY);
  private readonly hero = new Buddy(true, 'rice');
  private readonly friends: Buddy[] = [];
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
  private lowQuality = false;
  private readonly eye = new THREE.Vector3(0, 2, 8);
  private readonly look = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly heroAt = new THREE.Vector3();
  private readonly pose: HenPose = { head: new THREE.Vector3(), down: 0, look: 0, speed: 0, kick: false, angry: 0, snap: 8 };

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

    this.scene.add(new THREE.HemisphereLight(0xdff2ff, 0xb98d5c, 1.1));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target, yard(), this.hero.root, this.pointer, this.star.root);

    const crumbMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    this.crumbs = new THREE.InstancedMesh(riceGeometry(8, 6), crumbMat, CRUMBS.total);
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
      const add = { bird: this.star, fan, ring, closing, ask, shout, fade: 1 };
      for (const o of [fan, ring, ask, shout]) {
        o.visible = false;
        this.scene.add(o);
      }
      this.hens.push(add);
    }
  }

  wear(food: Food): void {
    this.hero.wear(food);
    this.hero.poke(4);
  }

  setLowQuality(low: boolean): void {
    this.lowQuality = low;
    this.sun.castShadow = !low;
    this.resize();
  }

  resize(): void {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.gl.setPixelRatio(Math.min(this.lowQuality ? 1 : devicePixelRatio || 1, 1.5, 1536 / Math.max(w, h)));
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 72 : 56;
    this.camera.updateProjectionMatrix();
  }

  /** Geser kamera, satuan piksel. */
  drag(dx: number, dy: number, clock: number): void {
    this.yaw = wrap(this.yaw + dx * 0.0055);
    this.pitch = clamp(this.pitch + dy * 0.004, -0.25, 0.8);
    this.lastDrag = clock;
  }

  begin(): void {
    this.yaw = 0;
    this.pitch = 0;
    this.intro = 1;
    this.shake = 0;
  }

  event(e: SimEvent, sim: Simulation): void {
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
    else if (e.type === 'nibble') this.burst(e.hen.x + Math.cos(e.hen.dir) * 1.9, e.hen.y + Math.sin(e.hen.dir) * 1.9, 3, 1.4);
    else if (e.type === 'hurt') {
      this.shake = 1;
      this.hero.poke(6);
    } else if (e.type === 'spot') this.hens[e.hen.id].bird.cheer();
    else if (e.type === 'enter') this.dress(e.hen);
  }

  /** Posisi layar di atas kepala pemain, untuk balon kata. */
  headOnScreen(): ScreenPoint {
    return this.project(this.v.copy(this.heroAt).setY(this.heroAt.y + 0.42));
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
    if (!near || this.project(this.v.set(near.x, 2.2, near.y)).visible) return null;
    const dx = near.x - this.heroAt.x;
    const dz = near.y - this.heroAt.z;
    const right = dx * Math.cos(this.yaw) + dz * Math.sin(this.yaw);
    const ahead = dx * Math.sin(this.yaw) - dz * Math.cos(this.yaw);
    return Math.atan2(-ahead, right);
  }

  draw(sim: Simulation, alpha: number, dt: number, clock: number, since: number, menu: boolean): void {
    if (sim !== this.current) this.adopt(sim);
    const lost = !!sim.result && !sim.result.won;
    const won = !!sim.result?.won;
    this.drawHero(sim, alpha, dt, clock, menu, lost, won);
    this.drawHens(sim, alpha, dt, clock, since, won);
    if (lost) this.swallow(sim, since);
    this.drawFriends(sim, alpha, dt, clock, won);
    this.drawCovers(sim, alpha, dt, clock);
    this.drawCrumbs(sim);
    this.drawBits(dt);
    this.drawStar(dt, clock, menu);
    this.drawSky(menu ? 0 : sim.time);
    this.moveCamera(sim, dt, clock, since, menu, lost, won);
    this.gl.render(this.scene, this.camera);
  }

  private project(v: THREE.Vector3): ScreenPoint {
    v.project(this.camera);
    const x = (v.x * 0.5 + 0.5) * this.canvas.clientWidth;
    const y = (-v.y * 0.5 + 0.5) * this.canvas.clientHeight;
    return { x, y, visible: v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 };
  }

  private adopt(sim: Simulation): void {
    this.current = sim;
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
      const o = cover(c.kind, c.r, c.id);
      this.covers.push(o);
      this.coverFade.push(1);
      this.scene.add(o);
    }
    if (!this.friends.length) {
      for (const f of sim.friends.list) {
        const b = new Buddy(false, f.food);
        this.friends.push(b);
        this.scene.add(b.root);
      }
    }
    for (const b of this.friends) b.root.visible = true;
    for (const h of this.hens) {
      if (h.bird !== this.star) this.scene.remove(h.bird.root);
      h.bird = this.star;
      for (const o of [h.fan, h.ring, h.ask, h.shout]) o.visible = false;
    }
    for (const h of sim.hens.list) this.dress(h);
    this.hero.root.visible = true;
    this.hero.root.scale.setScalar(1);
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

  private drawHero(sim: Simulation, alpha: number, dt: number, clock: number, menu: boolean, lost: boolean, won: boolean): void {
    const p = sim.player;
    const h = this.hero;
    const lift = lost ? 0 : jumpHeight(jumpAge(p, sim.tick - 1 + alpha), sim.tick < p.flungUntil + 4 ? 1.7 : 1);
    if (this.wasLift > 0.01 && lift <= 0.01) h.poke(-4.5);
    this.wasLift = lift;
    const danger = menu ? 'open' : sim.danger;
    h.mood = lost || danger === 'chase' || danger === 'suspect' ? 'panic' : won ? 'happy' : danger === 'hidden' ? 'hide' : 'calm';
    if ((menu && clock % 4 < dt) || (won && h.waving < 0.2)) h.waving = 1.4;
    const go = sim.result || menu ? 0 : 1;
    h.update(dt, clock, p.vx * go, p.vy * go, lift, 0, menu ? 0 : this.viewYaw);
    if (!lost) {
      h.root.position.set(lerp(p.prevX, p.x, alpha), 0, lerp(p.prevY, p.y, alpha));
      h.root.visible = !sim.mercy || !!sim.result || clock % 0.2 < 0.13;
    }
    this.heroAt.copy(h.root.position);
    this.heroAt.y += h.height;
    this.pointer.visible = !lost && !menu && !won;
    this.pointer.position.set(this.heroAt.x, this.heroAt.y + 0.36 + Math.sin(clock * 5) * 0.025, this.heroAt.z);
  }

  /** Terjepit di paruh, terangkat, lalu ditelan. */
  private swallow(sim: Simulation, since: number): void {
    const hen = sim.result!.hen!;
    const { bird } = this.hens[hen.id];
    bird.root.updateMatrixWorld();
    this.hero.root.position.copy(bird.head.localToWorld(this.v.set(0, -0.08, 0.92)));
    this.hero.root.position.y -= 0.12;
    this.hero.root.visible = since < 1.15;
    this.heroAt.copy(this.hero.root.position);
  }

  private drawFriends(sim: Simulation, alpha: number, dt: number, clock: number, won: boolean): void {
    sim.friends.list.forEach((f, i) => {
      const b = this.friends[i];
      b.root.visible = f.state !== 'gone';
      if (f.state === 'gone') return;
      b.root.position.set(lerp(f.prevX, f.x, alpha), 0, lerp(f.prevY, f.y, alpha));
      if ((f.state === 'idle' && (clock + i * 0.7) % 3 < dt) || (won && f.state === 'follow' && b.waving < 0.2)) b.waving = 1.2;
      b.mood = won ? 'happy' : f.state === 'follow' ? this.hero.mood : 'calm';
      const go = sim.result ? 0 : HZ;
      b.update(dt, clock, (f.x - f.prevX) * go, (f.y - f.prevY) * go, jumpHeight((sim.tick - 1 + alpha - f.jumpTick) / HZ), 0, this.viewYaw);
    });
  }

  private drawHens(sim: Simulation, alpha: number, dt: number, clock: number, since: number, won: boolean): void {
    for (const h of sim.hens.list) {
      const view = this.hens[h.id];
      const { bird } = view;
      let dir = h.prevDir + wrap(h.dir - h.prevDir) * alpha;
      let x = lerp(h.prevX, h.x, alpha);
      let z = lerp(h.prevY, h.y, alpha);
      const e = sim.tick - 1 + alpha - h.since;
      const p = this.pose;
      Object.assign(p, { down: 0, look: -h.look, speed: h.speed, kick: false, angry: h.alert, snap: 8 });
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
      } else if (h.state === 'chase') p.head.set(0, 3.1, 2);
      else if (h.state === 'aim' || h.state === 'strike' || (h.state === 'recover' && e < 14)) {
        const dx = h.tx - x;
        const dz = h.ty - z;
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
      if (sim.result?.hen === h && since > 0.12) {
        // Mendongak untuk menelan.
        p.head.set(0, 4.4, 1);
        p.down = -0.35;
        p.snap = 7;
      }
      if (won) {
        // Pulang ke kandang.
        const dx = COOP.x - x;
        const dz = COOP.y - 1.6 - z;
        const d = Math.hypot(dx, dz) || 1;
        const k = Math.min(1, (since * 3.4) / d);
        dir = dir + wrap(Math.atan2(dz, dx) - dir) * clamp01(since * 3);
        x += dx * k;
        z += dz * k;
        p.speed = k < 1 ? 3.4 : 0;
        p.angry = p.look = 0;
        p.head.set(0, 4.1, 1.35);
        bird.root.visible = k < 1;
      }
      bird.root.position.set(x, 0, z);
      bird.root.rotation.y = Math.PI / 2 - dir;
      bird.update(dt, clock, p);

      const close = Math.min(this.camera.position.distanceTo(this.v.set(x, 2.3, z)), 9);
      view.fade += ((sim.result ? 1 : clamp((close - 1.6) / 1.5, 0.18, 1)) - view.fade) * damp(12, dt);
      bird.fade(view.fade);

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
      const top = bird.headAt.y + 1.25;
      view.shout.visible = live && h.alert >= 1;
      view.ask.visible = live && !view.shout.visible && (h.alert > 0.3 || h.curious);
      for (const s of [view.ask, view.shout]) {
        s.position.set(x + Math.cos(dir) * 1.3, top + Math.sin(clock * 7) * 0.06, z + Math.sin(dir) * 1.3);
        s.scale.setScalar(clamp(s.position.distanceTo(this.camera.position) * 0.13, 0.6, 1.5));
      }
    }
  }

  private drawCovers(sim: Simulation, alpha: number, dt: number, clock: number): void {
    const t = sim.tick - 1 + alpha;
    sim.covers.list.forEach((c, i) => {
      const o = this.covers[i];
      const fly = 1 - clamp01((c.landAt - t) / COVER.fly);
      o.position.set(lerp(c.fromX, c.x, fly), Math.sin(fly * Math.PI) * 2.4, lerp(c.fromY, c.y, fly));
      if (fly >= 1) o.position.set(c.x, 0, c.y);
      const shaken = !sim.result && sim.hens.list.some((h) => h.state === 'scratch' && h.cover === c);
      const w = shaken ? 1 : 0;
      o.rotation.set(Math.sin(clock * 31) * 0.09 * w + (1 - fly) * 7, c.angle + Math.sin(clock * 23) * 0.12 * w, Math.sin(clock * 27) * 0.08 * w);
      const mine = sim.cover === c && !sim.result;
      this.coverFade[i] += ((mine ? 0.42 : 1) - this.coverFade[i]) * damp(12, dt);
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
        if (d2 < 0.06) {
          const d = Math.sqrt(d2) || 0.01;
          this.crumbX[i] += (dx / d) * (0.245 - d) * 0.35;
          this.crumbZ[i] += (dz / d) * (0.245 - d) * 0.35;
          moved = true;
        }
      }
      if (!fresh && !moved) continue;
      dirty = true;
      if (eaten[i]) this.crumbs.setMatrixAt(i, this.m.makeScale(0, 0, 0));
      else {
        this.e.set(Math.PI / 2, 0, angle[i] + this.crumbX[i] * 3 + this.crumbZ[i] * 2);
        this.crumbs.setMatrixAt(i, this.m.compose(this.v.set(this.crumbX[i], GRAIN.x, this.crumbZ[i]), this.q.setFromEuler(this.e), this.s.copy(GRAIN).multiplyScalar(0.85 + (i % 7) * 0.04)));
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
    Object.assign(p, { down: dip ? 1 : 0, look: Math.sin(clock * 0.7) * 0.4, speed: 0, kick: false, angry: 0, snap: 9 });
    p.head.set(0, dip ? 1.3 + Math.sin(clock * 9) * 0.35 : 4.1, dip ? 1.8 : 1.35);
    this.star.root.position.set(PLAYER.startX + 1.1, 0, PLAYER.startY - 9.6);
    this.star.root.rotation.y = -0.25;
    this.star.fade(1);
    this.star.update(dt, clock, p);
  }

  private drawSky(time: number): void {
    const k = smoothstep(time, ROUND * 0.45, ROUND);
    this.sky.lerpColors(DAY_SKY, DUSK_SKY, k);
    (this.scene.fog as THREE.Fog).color.copy(this.sky);
    this.sun.color.lerpColors(DAY_SUN, DUSK_SUN, k);
    this.sun.intensity = lerp(2.7, 2.1, k);
    this.sun.target.position.set(this.heroAt.x, 0, this.heroAt.z);
    this.sun.position.set(this.heroAt.x - lerp(7, 13, k), lerp(16, 7.5, k), this.heroAt.z + 6);
  }

  private moveCamera(sim: Simulation, dt: number, clock: number, since: number, menu: boolean, lost: boolean, won: boolean): void {
    const at = this.heroAt;
    const narrow = this.camera.aspect < 0.8;
    const p = sim.player;
    if (menu) {
      const sway = Math.sin(clock * 0.45) * 0.22;
      const far = narrow ? 1.5 : 1.25;
      this.eye.set(at.x + Math.sin(sway) * far, 0.42, at.z + Math.cos(sway) * far);
      this.look.set(at.x, narrow ? 0.15 : 0.4, at.z);
      this.place();
      return;
    }
    // Ikuti arah lari pelan-pelan, kecuali pemain baru saja memutar kamera sendiri.
    const speed = Math.hypot(p.vx, p.vy) / PLAYER.speed;
    if (!sim.result && speed > 0.2 && clock - this.lastDrag > 1.2) {
      this.yaw = wrap(this.yaw + Math.sin(wrap(Math.atan2(p.vx, -p.vy) - this.yaw)) * Math.min(1, speed) * 0.85 * dt);
    }
    this.intro = Math.max(0, this.intro - dt / 1.6);
    const turn = this.yaw + (won ? since * 0.4 : 0) + Math.PI * smoothstep(this.intro, 0, 1);
    this.viewYaw = turn;
    const looming = !sim.result && sim.hens.list.some((h) => (h.alert > 0.3 || h.state === 'scratch') && Math.hypot(h.x - p.x, h.y - p.y) < 5);
    this.lift += ((looming ? 1 : 0) - this.lift) * damp(3.5, dt);
    const far = (narrow ? 3.6 : 3.2) + (lost ? 2.6 : this.lift * 1.7);
    const angle = (narrow ? 0.5 : 0.4) - this.lift * 0.08 + this.pitch;
    const base = lost ? Math.max(0.6, at.y * 0.55) : 0.3;
    const goal = this.v.set(at.x - Math.sin(turn) * far * Math.cos(angle), base + far * Math.sin(angle), at.z + Math.cos(turn) * far * Math.cos(angle));
    // Jangan menembus pagar atau benda besar.
    const w = YARD.w + 1.1;
    const h = YARD.h + 1.1;
    const cut = Math.max(0, Math.abs(goal.x) - w) + Math.max(0, Math.abs(goal.z) - h);
    goal.x = clamp(goal.x, -w, w);
    goal.z = clamp(goal.z, -h, h);
    goal.y += cut * 0.7;
    for (const s of SOLIDS) {
      const dx = goal.x - s.x;
      const dz = goal.z - s.y;
      const d = Math.hypot(dx, dz) || 1e-3;
      const r = s.r + 0.45;
      if (d >= r || (s.kind === 'stone' && goal.y > 1.3)) continue;
      goal.x = s.x + (dx / d) * r;
      goal.z = s.y + (dz / d) * r;
    }
    this.eye.lerp(goal, this.intro > 0 ? 1 : damp(lost ? 3 : 11, dt));
    this.look.lerp(this.s.set(at.x + Math.sin(turn) * 1.2, (lost ? at.y : 0.75 + this.lift * 0.5) - (narrow ? 0.5 : 0), at.z - Math.cos(turn) * 1.2), this.intro > 0 ? 1 : damp(lost ? 6 : 14, dt));
    this.place();
    this.shake = Math.max(0, this.shake - dt * 3);
    if (this.shakeEnabled && this.shake > 0) {
      this.camera.position.x += Math.sin(clock * 90) * 0.07 * this.shake;
      this.camera.position.y += Math.cos(clock * 77) * 0.07 * this.shake;
    }
  }

  private place(): void {
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.look);
  }
}
