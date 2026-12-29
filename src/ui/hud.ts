import type { Device } from '../input/input';

const HINTS: Record<Device, [string, string][]> = {
  keyboard: [['W A S D', 'Move'], ['Left click', 'Light'], ['Right click', 'Heavy'], ['Q', 'Parry, hold to block'], ['Shift', 'Dodge, hold to sprint'], ['F', 'Shoot, throw'], ['E', 'Take down, pick up'], ['Q + E', 'Finish'], ['Middle click', 'Focus: aim in slow time'], ['Space', 'Jump, climb, vault'], ['C', 'Slide']],
  gamepad: [['Left stick', 'Move'], ['X', 'Light'], ['Y', 'Heavy'], ['LB', 'Parry, hold to block'], ['B', 'Dodge, sprint'], ['RT', 'Shoot, throw'], ['RB', 'Take down, pick up'], ['LB + RB', 'Finish'], ['LT', 'Focus: aim in slow time'], ['A', 'Jump, climb, vault'], ['B at full speed', 'Slide']],
};
const VISIBLE_SECONDS = 14;

/** Control hints that fade once the player is moving, and a notice for the free mouse. */
export class Hud {
  private readonly hints = document.createElement('div');
  private readonly notice = document.createElement('div');
  private remaining = 0;

  constructor(parent: HTMLElement) {
    this.hints.className = 'hints';
    this.notice.className = 'notice';
    this.notice.textContent = 'Click to look around with the mouse';
    parent.append(this.hints, this.notice);
    this.setDevice('keyboard');
  }

  setDevice(device: Device) {
    this.hints.replaceChildren(
      ...HINTS[device].map(([key, action]) => {
        const item = document.createElement('span');
        const cap = document.createElement('kbd');
        cap.textContent = key;
        item.append(cap, action);
        return item;
      }),
    );
    if (this.remaining > 0) this.remaining = VISIBLE_SECONDS;
  }

  showHints() {
    this.remaining = VISIBLE_SECONDS;
  }

  /** On pause all controls can be read. */
  update(dt: number, playing: boolean, needsMouse: boolean, paused = false) {
    if (playing) this.remaining = Math.max(0, this.remaining - dt);
    this.hints.classList.toggle('beside', paused);
    this.hints.classList.toggle('on', paused || (playing && this.remaining > 0));
    this.notice.classList.toggle('on', playing && needsMouse);
  }
}
