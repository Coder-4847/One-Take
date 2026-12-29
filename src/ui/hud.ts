import { label, type Device, type Prompt } from '../input/bindings';

const HINTS: [readonly Prompt[], string][] = [
  [['move'], 'Move'], [['light'], 'Light'], [['heavy'], 'Heavy'], [['parry'], 'Parry, hold to block'], [['sprint'], 'Dodge, hold to sprint'], [['shoot'], 'Shoot, throw'], [['grab'], 'Take down, pick up'],
  [['parry', 'grab'], 'Finish'], [['focus'], 'Focus: aim in slow time'], [['jump'], 'Jump, climb, wall run'], [['slide'], 'Slide, walk'], [['pause'], 'Pause'],
];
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
      ...HINTS.map(([prompts, action]) => {
        const item = document.createElement('span');
        const cap = document.createElement('kbd');
        cap.textContent = prompts.map((p) => label(p, device)).join(' + ');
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
