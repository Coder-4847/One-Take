/**
 * Every control in the plan is mapped here. Phase 1 uses movement, camera, sprint and jump;
 * the combat actions are bound already so later phases only have to read them.
 */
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

export const MOVE_KEYS = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
};
