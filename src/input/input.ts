import { allowedKey, allowedPad, BINDINGS, MOVE_KEYS, PAD, type Action, type Device } from './bindings';
import { shapeStick, type Vec2 } from './stick';

export type { Device } from './bindings';
export type MenuCommand = 'up' | 'down' | 'left' | 'right' | 'accept' | 'back';

const MOVE_STICK = { inner: 0.16, outer: 0.94, exponent: 1.15 };
const LOOK_STICK = { inner: 0.12, outer: 0.96, exponent: 1.9 };
const TRIGGER_THRESHOLD = 0.35;
/** Some browsers report one huge delta when pointer lock starts. Real flicks stay under this. */
const MAX_MOUSE_DELTA = 500;

const actions = Object.keys(BINDINGS) as Action[];

/** Merges keyboard, mouse and gamepad into named actions. Call `poll` once per frame. */
export class Input {
  device: Device = 'keyboard';
  /** Movement on the ground plane relative to the camera. y is forward. Length is at most 1. */
  readonly move: Vec2 = { x: 0, y: 0 };
  /** Mouse travel in pixels since the last poll. */
  readonly mouseLook: Vec2 = { x: 0, y: 0 };
  /** Right stick after dead zone and curve, -1 to 1. */
  readonly stickLook: Vec2 = { x: 0, y: 0 };
  onDeviceChange?: (device: Device) => void;

  private readonly keys = new Set<string>();
  private readonly mouse = new Set<number>();
  /** Held so a press and release inside one frame is still seen. */
  private readonly freshKeys = new Set<string>();
  private readonly freshMouse = new Set<number>();
  private readonly held = new Set<Action>();
  private readonly pressed = new Set<Action>();
  private pendingLook: Vec2 = { x: 0, y: 0 };
  private padPrev: boolean[] = [];
  private padNow: boolean[] = [];
  private pad: Gamepad | null = null;
  private menuRepeat = 0;
  private menuHeldDirection: MenuCommand | null = null;

  constructor(private readonly surface: HTMLElement) {
    for (const type of ['keydown', 'mousedown', 'mouseup', 'click', 'contextmenu'] as const) window.addEventListener(type, (e) => {
      if (this.listening) this.onListen(e);
      else if (performance.now() < this.deaf && e.type !== 'keydown') {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', (e) => this.mouse.delete(e.button));
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('contextmenu', (e) => {
      if (this.locked || e.target === this.surface) e.preventDefault();
    });
    window.addEventListener('blur', () => this.releaseAll());
    document.addEventListener('visibilitychange', () => document.hidden && this.releaseAll());
  }

  get locked() {
    return document.pointerLockElement === this.surface;
  }

  /** Captures the mouse. Returns false when the browser refuses, for example right after Escape. */
  async lock(): Promise<boolean> {
    if (this.locked) return true;
    const request = async (options?: PointerLockOptions) => {
      await (this.surface.requestPointerLock(options) as unknown as Promise<void> | undefined);
    };
    try {
      await request({ unadjustedMovement: true });
      return true;
    } catch (error) {
      if ((error as DOMException)?.name !== 'NotSupportedError') return false;
    }
    try {
      await request();
      return true;
    } catch {
      return false;
    }
  }

  unlock() {
    if (this.locked) document.exitPointerLock();
  }

  isHeld(action: Action) {
    return this.held.has(action);
  }

  wasPressed(action: Action) {
    return this.pressed.has(action);
  }

  poll() {
    this.pollPad();
    this.held.clear();
    this.pressed.clear();
    for (const action of actions) {
      const b = BINDINGS[action];
      const freshKey = b.keys?.some((k) => this.freshKeys.has(k)) || b.mouse?.some((m) => this.freshMouse.has(m));
      const freshPad = b.pad?.some((i) => this.padNow[i] && !this.padPrev[i]);
      if (freshKey || freshPad) this.pressed.add(action);
      if (
        b.keys?.some((k) => this.keys.has(k)) ||
        b.mouse?.some((m) => this.mouse.has(m)) ||
        b.pad?.some((i) => this.padNow[i])
      ) {
        this.held.add(action);
      }
    }
    this.freshKeys.clear();
    this.freshMouse.clear();

    const any = (codes: string[]) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const kx = any(MOVE_KEYS.right) - any(MOVE_KEYS.left);
    const ky = any(MOVE_KEYS.forward) - any(MOVE_KEYS.back);
    if (kx || ky) {
      const len = Math.hypot(kx, ky);
      this.move.x = kx / len;
      this.move.y = ky / len;
    } else {
      const s = this.pad
        ? shapeStick(this.pad.axes[0] ?? 0, -(this.pad.axes[1] ?? 0), MOVE_STICK.inner, MOVE_STICK.outer, MOVE_STICK.exponent)
        : { x: 0, y: 0 };
      this.move.x = s.x;
      this.move.y = s.y;
    }

    const look = this.pad
      ? shapeStick(this.pad.axes[2] ?? 0, this.pad.axes[3] ?? 0, LOOK_STICK.inner, LOOK_STICK.outer, LOOK_STICK.exponent)
      : { x: 0, y: 0 };
    this.stickLook.x = look.x;
    this.stickLook.y = look.y;

    this.mouseLook.x = this.pendingLook.x;
    this.mouseLook.y = this.pendingLook.y;
    this.pendingLook.x = this.pendingLook.y = 0;
  }

  private listening: { device: Device; done: (to: string | number | null) => void } | null = null;
  /** The next key or button goes to `done` instead of the game. Escape or Start gives null. */
  listen(device: Device, done: (to: string | number | null) => void) {
    this.listening = { device, done };
  }
  private hear(to: string | number | null) {
    const l = this.listening;
    this.listening = null;
    this.releaseAll();
    l?.done(to);
  }
  private readonly onListen = (e: KeyboardEvent | MouseEvent) => {
    if (!this.listening) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type !== 'keydown' && e.type !== 'mousedown') return;
    const code = e instanceof KeyboardEvent ? e.code : `Mouse${e.button}`;
    if (code === 'Escape') this.hear(null);
    else if (this.listening.device === 'keyboard' && allowedKey(code)) {
      this.hear(code);
      // The click that chose a mouse button must not press what lies under it.
      if (e instanceof MouseEvent) this.deaf = performance.now() + 350;
    }
  };
  private deaf = 0;

  /** Controller navigation for menus, with hold-to-repeat. Call after `poll`. */
  menuCommand(dt: number): MenuCommand | null {
    const edge = (i: number) => this.padNow[i] && !this.padPrev[i];
    if (this.listening) {
      if (edge(PAD.START)) this.hear(null);
      else if (this.listening.device === 'gamepad') {
        const i = this.padNow.findIndex((_, n) => edge(n) && allowedPad(n));
        if (i >= 0) this.hear(i);
      }
      return null;
    }
    if (edge(PAD.A)) return 'accept';
    if (edge(PAD.B)) return 'back';
    const x = this.pad?.axes[0] ?? 0;
    const y = this.pad?.axes[1] ?? 0;
    let dir: MenuCommand | null = null;
    if (this.padNow[PAD.UP] || y < -0.6) dir = 'up';
    else if (this.padNow[PAD.DOWN] || y > 0.6) dir = 'down';
    else if (this.padNow[PAD.LEFT] || x < -0.6) dir = 'left';
    else if (this.padNow[PAD.RIGHT] || x > 0.6) dir = 'right';
    if (dir !== this.menuHeldDirection) {
      this.menuHeldDirection = dir;
      this.menuRepeat = 0.38;
      return dir;
    }
    if (!dir) return null;
    this.menuRepeat -= dt;
    if (this.menuRepeat > 0) return null;
    this.menuRepeat = 0.1;
    return dir;
  }

  rumble(strong: number, weak: number, duration: number) {
    if (this.device !== 'gamepad') return;
    this.pad?.vibrationActuator
      ?.playEffect('dual-rumble', { duration, strongMagnitude: strong, weakMagnitude: weak })
      .catch(() => {});
  }

  releaseAll() {
    this.keys.clear();
    this.mouse.clear();
    this.freshKeys.clear();
    this.freshMouse.clear();
    this.pendingLook.x = this.pendingLook.y = 0;
  }

  private setDevice(device: Device) {
    if (this.device === device) return;
    this.device = device;
    this.onDeviceChange?.(device);
  }

  private pollPad() {
    this.padPrev = this.padNow;
    const pads = Array.from(navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p && p.connected);
    // Prefer pads with the standard layout, and the one touched most recently.
    pads.sort((a, b) => Number(b.mapping === 'standard') - Number(a.mapping === 'standard') || b.timestamp - a.timestamp);
    this.pad = pads[0] ?? null;
    this.padNow = this.pad
      ? this.pad.buttons.map((b, i) => (i === PAD.LT || i === PAD.RT ? b.value > TRIGGER_THRESHOLD : b.pressed))
      : [];
    if (!this.pad) {
      this.setDevice('keyboard');
      return;
    }
    if (this.padNow.some(Boolean) || this.pad.axes.slice(0, 4).some((a) => Math.abs(a) > 0.35)) this.setDevice('gamepad');
  }

  private onKeyDown = (e: KeyboardEvent) => {
    // Space, arrows and Tab would scroll or move focus out of the game.
    if (this.locked && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'AltLeft', 'Slash', 'Quote', 'Backspace'].includes(e.code)) e.preventDefault();
    this.setDevice('keyboard');
    if (e.repeat) return;
    this.keys.add(e.code);
    this.freshKeys.add(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    // Middle click would start the browser's scroll mode.
    if (e.button === 1) e.preventDefault();
    this.setDevice('keyboard');
    if (!this.locked) return;
    this.mouse.add(e.button);
    this.freshMouse.add(e.button);
  };

  private onMouseMove = (e: MouseEvent) => {
    if (!this.locked) return;
    if (Math.abs(e.movementX) > MAX_MOUSE_DELTA || Math.abs(e.movementY) > MAX_MOUSE_DELTA) return;
    if (e.movementX || e.movementY) this.setDevice('keyboard');
    this.pendingLook.x += e.movementX;
    this.pendingLook.y += e.movementY;
  };
}
