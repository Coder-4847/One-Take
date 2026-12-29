/** Every control of the game, how it is bound, and what it is called on the screen. */
export type Action =
  | 'jump' | 'sprint' | 'walk' | 'light' | 'heavy' | 'shoot'
  | 'parry' | 'grab' | 'focus' | 'pause' | 'recenter';

export interface Binding {
  /** KeyboardEvent.code values, so the layout stays physical on AZERTY and others. */
  keys?: string[];
  /** MouseEvent.button values. */
  mouse?: number[];
  /** Standard Gamepad button indices. */
  pad?: number[];
}

export const PAD = {
  A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7,
  START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15,
} as const;

export const BINDINGS: Record<Action, Binding> = {
  jump: { keys: ['Space'], pad: [PAD.A] },
  sprint: { keys: ['ShiftLeft', 'ShiftRight'], pad: [PAD.B, PAD.L3] },
  walk: { keys: ['KeyC'] },
  light: { mouse: [0], pad: [PAD.X] },
  heavy: { mouse: [2], pad: [PAD.Y] },
  shoot: { keys: ['KeyF'], pad: [PAD.RT] },
  parry: { keys: ['KeyQ'], pad: [PAD.LB] },
  grab: { keys: ['KeyE'], pad: [PAD.RB] },
  focus: { mouse: [1], pad: [PAD.LT] },
  pause: { keys: ['Escape', 'KeyP'], pad: [PAD.START] },
  recenter: { keys: ['KeyR'], pad: [PAD.R3] },
};

/** The arrow keys always move her as well. */
export type Way = 'forward' | 'back' | 'left' | 'right';
export const MOVE_KEYS: Record<Way, string[]> = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
};

export type Device = 'keyboard' | 'gamepad';
export type Slot = Action | Way;
/** What the player changed. Keys are KeyboardEvent codes, or `Mouse0` to `Mouse4`. */
export interface Custom { keys: Partial<Record<Slot, string>>; pad: Partial<Record<Action, number>> }

const WAYS = Object.keys(MOVE_KEYS) as Way[];
const ACTIONS = Object.keys(BINDINGS) as Action[];
export const isWay = (s: Slot): s is Way => WAYS.includes(s as Way);
const ORIGINAL = structuredClone(BINDINGS), ORIGINAL_WAYS = structuredClone(MOVE_KEYS);

/** In the order in which they are listed. */
export const SLOTS: [Slot, string][] = [
  ['forward', 'Forward'], ['back', 'Back'], ['left', 'Left'], ['right', 'Right'], ['light', 'Light attack'], ['heavy', 'Heavy attack'], ['parry', 'Parry, block'],
  ['sprint', 'Dodge, sprint'], ['grab', 'Take down, pick up'], ['shoot', 'Shoot, throw'], ['focus', 'Focus'], ['jump', 'Jump, climb'], ['walk', 'Slide, walk'], ['recenter', 'Look ahead'], ['pause', 'Pause'],
];

const KEY = /^(Key[A-Z]|Digit\d|Numpad\w+|F([1-9]|1[0-2])|Space|Tab|Enter|CapsLock|Backspace|Insert|Delete|Home|End|PageUp|PageDown|(Shift|Control|Alt)(Left|Right)|Arrow(Up|Down|Left|Right)|Minus|Equal|BracketLeft|BracketRight|Semicolon|Quote|Comma|Period|Slash|Backslash|IntlBackslash|Mouse[0-4])$/;
/** Escape always pauses and the key under it opens the tuning panel, so neither can be given away. */
export const allowedKey = (code: string) => KEY.test(code);
const PADS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15];
export const allowedPad = (button: number) => PADS.includes(button);

export function sanitizeCustom(raw: unknown): Custom {
  const r = (raw && typeof raw === 'object' ? raw : {}) as { keys?: Record<string, unknown>; pad?: Record<string, unknown> }, out: Custom = { keys: {}, pad: {} };
  for (const s of [...WAYS, ...ACTIONS]) {
    const k = r.keys?.[s];
    if (typeof k === 'string' && allowedKey(k)) out.keys[s] = k;
  }
  for (const a of ACTIONS) {
    const b = r.pad?.[a];
    if (typeof b === 'number' && allowedPad(b)) out.pad[a] = b;
  }
  return out;
}

/** From now on these are the controls. */
export function useCustom({ keys, pad }: Custom) {
  for (const a of ACTIONS) {
    const b = structuredClone(ORIGINAL[a]), k = keys[a];
    if (k) {
      const mouse = /^Mouse(\d)$/.exec(k);
      b.keys = [...(a === 'pause' ? ['Escape'] : []), ...(mouse ? [] : [k])];
      b.mouse = mouse ? [Number(mouse[1])] : undefined;
    }
    if (pad[a] !== undefined) b.pad = [pad[a]!, ...(a === 'pause' && pad[a] !== PAD.START ? [PAD.START] : [])];
    BINDINGS[a] = b;
  }
  for (const w of WAYS) MOVE_KEYS[w] = keys[w] ? [keys[w]!, ORIGINAL_WAYS[w][1]] : [...ORIGINAL_WAYS[w]];
}

/** The first key or button of an action, as it is stored. */
export function bound(slot: Slot, device: Device): string | number | null {
  if (isWay(slot)) return device === 'keyboard' ? MOVE_KEYS[slot][0] : null;
  const b = BINDINGS[slot];
  if (device === 'gamepad') return b.pad?.[0] ?? null;
  const own = b.keys?.filter((k) => k !== 'Escape');
  return own?.[0] ?? (b.mouse ? `Mouse${b.mouse[0]}` : b.keys?.[0] ?? null);
}

/** Gives a key to an action. Whoever had it before takes what this one had, so nothing is ever without a key. */
export function rebind(custom: Custom, slot: Slot, device: Device, to: string | number) {
  const from = bound(slot, device);
  if (from === to || from === null) return;
  const other = [...WAYS, ...ACTIONS].find((s) => s !== slot && bound(s, device) === to);
  if (device === 'keyboard') {
    custom.keys[slot] = to as string;
    if (other) custom.keys[other] = from as string;
  } else {
    custom.pad[slot as Action] = to as number;
    if (other) custom.pad[other as Action] = from as number;
  }
  useCustom(custom);
}

const PAD_NAMES: Record<number, string> = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'View', 9: 'Start', 10: 'Left stick press', 11: 'Right stick press', 12: 'Up', 13: 'Down', 14: 'Left', 15: 'Right' };
const MOUSE_NAMES = ['Left click', 'Middle click', 'Right click', 'Mouse 4', 'Mouse 5'];
const KEY_NAMES: Record<string, string> = {
  ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  Escape: 'Esc', CapsLock: 'Caps Lock', PageUp: 'Page Up', PageDown: 'Page Down', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', IntlBackslash: '<',
};
export function keyName(code: string | number) {
  if (typeof code === 'number') return PAD_NAMES[code] ?? `Button ${code}`;
  const mouse = /^Mouse(\d)$/.exec(code);
  if (mouse) return MOUSE_NAMES[Number(mouse[1])];
  return KEY_NAMES[code] ?? code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ');
}
/** What a prompt can ask for. `slide` sits on two different buttons. */
export type Prompt = Slot | 'move' | 'look' | 'slide';
/** The name of the key or button to press, as it is bound right now. */
export function label(p: Prompt, device: Device): string {
  if (p === 'move') return device === 'gamepad' ? 'Left stick' : [MOVE_KEYS.forward, MOVE_KEYS.left, MOVE_KEYS.back, MOVE_KEYS.right].map(([k]) => keyName(k)).join(' ');
  if (p === 'look') return device === 'gamepad' ? 'Right stick' : 'Mouse';
  if (p === 'slide') return label(device === 'gamepad' ? 'sprint' : 'walk', device);
  const code = bound(p, device);
  return code === null ? '' : keyName(code);
}
