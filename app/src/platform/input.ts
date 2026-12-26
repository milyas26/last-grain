import type { Action } from '@ayam/game/player';

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};
const STICK_R = 48;
const DEAD = 8;
/** Sentuhan yang bergeser kurang dari ini dianggap ketukan. */
const TAP = 10;

/**
 * Menyatukan keyboard, mouse, dan multitouch. Sisi kiri menggerakkan, sisi lain memutar kamera.
 * Listener dipasang sekali.
 */
export class Input {
  lefty = false;
  /** Input permainan hanya dibaca saat ronde berjalan. */
  active = false;
  onTouch: () => void = () => {};
  onLook: (dx: number, dy: number) => void = () => {};

  private readonly held = new Set<string>();
  private readonly raw: Required<Action> = { x: 0, y: 0, jump: false, call: false, skill: false };
  private jump = false;
  private call = false;
  private skill = false;
  private movePointer = -1;
  private lookPointer = -1;
  private originX = 0;
  private originY = 0;
  private lookX = 0;
  private lookY = 0;
  private travel = 0;
  private stickX = 0;
  private stickY = 0;

  constructor(
    private readonly stage: HTMLElement,
    private readonly stick: HTMLElement,
    private readonly jumpButton: HTMLElement,
    private readonly callButton: HTMLElement,
    private readonly skillButton: HTMLElement,
  ) {
    addEventListener('keydown', this.onKeyDown);
    addEventListener('keyup', this.onKeyUp);
    addEventListener('blur', () => this.reset());
    stage.addEventListener('pointerdown', this.onDown);
    stage.addEventListener('pointermove', this.onMove);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) stage.addEventListener(type, this.onUp);
    stage.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Dibaca sekali per tick. Arah diputar mengikuti kamera. */
  read(yaw: number): Action {
    let x = this.stickX;
    let y = this.stickY;
    for (const code of this.held) {
      x += KEYS[code][0];
      y += KEYS[code][1];
    }
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    this.raw.x = x * c - y * s;
    this.raw.y = x * s + y * c;
    this.raw.jump = this.jump;
    this.raw.call = this.call;
    this.raw.skill = this.skill;
    this.jump = this.call = this.skill = false;
    return this.raw;
  }

  reset(): void {
    this.held.clear();
    this.jump = this.call = this.skill = false;
    this.movePointer = this.lookPointer = -1;
    this.stickX = this.stickY = 0;
    this.stick.hidden = true;
  }

  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (!this.active || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code in KEYS) this.held.add(e.code);
    else if (e.code === 'Space') this.jump ||= !e.repeat;
    else if (e.code === 'KeyE') this.call ||= !e.repeat;
    else if (e.code === 'KeyQ') this.skill ||= !e.repeat;
    else return;
    e.preventDefault();
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.held.delete(e.code);
    if (this.active && e.code === 'Space') e.preventDefault();
  };

  private readonly onDown = (e: PointerEvent) => {
    const mouse = e.pointerType === 'mouse';
    if (!mouse) this.onTouch();
    if (!this.active) return;
    const target = e.target as Element;
    if (this.jumpButton.contains(target)) this.jump = true;
    else if (this.callButton.contains(target)) this.call = true;
    else if (this.skillButton.contains(target)) this.skill = true;
    else if (target.closest('button')) return;
    else {
      const box = this.stage.getBoundingClientRect();
      const x = e.clientX - box.left;
      const moveSide = !mouse && x < box.width / 2 !== this.lefty;
      if (moveSide && this.movePointer < 0) {
        this.movePointer = e.pointerId;
        this.originX = x;
        this.originY = e.clientY - box.top;
        this.stick.style.left = `${this.originX}px`;
        this.stick.style.top = `${this.originY}px`;
        this.knob(0, 0);
        this.stick.hidden = false;
      } else if (!moveSide && this.lookPointer < 0) {
        this.lookPointer = e.pointerId;
        this.lookX = e.clientX;
        this.lookY = e.clientY;
        this.travel = mouse ? TAP : 0;
      } else return;
      try {
        this.stage.setPointerCapture(e.pointerId);
      } catch {
        // Pointer sudah dilepas sebelum sempat ditangkap.
      }
    }
    e.preventDefault();
  };

  private readonly onMove = (e: PointerEvent) => {
    if (e.pointerId === this.lookPointer) {
      const dx = e.clientX - this.lookX;
      const dy = e.clientY - this.lookY;
      this.lookX = e.clientX;
      this.lookY = e.clientY;
      this.travel += Math.abs(dx) + Math.abs(dy);
      if (this.travel >= TAP) this.onLook(dx, dy);
      return;
    }
    if (e.pointerId !== this.movePointer) return;
    const box = this.stage.getBoundingClientRect();
    const dx = e.clientX - box.left - this.originX;
    const dy = e.clientY - box.top - this.originY;
    const d = Math.hypot(dx, dy);
    const k = d > STICK_R ? STICK_R / d : 1;
    this.knob(dx * k, dy * k);
    const force = d <= DEAD ? 0 : Math.min(1, (d - DEAD) / (STICK_R - DEAD)) / d;
    this.stickX = dx * force;
    this.stickY = dy * force;
  };

  private readonly onUp = (e: PointerEvent) => {
    if (e.pointerId === this.lookPointer) {
      if (e.type === 'pointerup' && this.travel < TAP) this.jump = true;
      this.lookPointer = -1;
    }
    if (e.pointerId !== this.movePointer) return;
    this.movePointer = -1;
    this.stickX = this.stickY = 0;
    this.stick.hidden = true;
  };

  private knob(x: number, y: number): void {
    (this.stick.firstElementChild as HTMLElement).style.transform = `translate(${x}px, ${y}px)`;
  }
}
