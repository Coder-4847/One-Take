import type { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import { MOVEMENT } from '../player/movementConfig';
import { COMBAT } from '../combat/moves';
import { WEAPONS } from '../combat/weapons';
import { CAMERA } from '../camera/cameraConfig';

export interface Stats {
  fps: number;
  worstFrame: number;
  state: string;
  speed: number;
  height: number;
  backend: string;
  animation: string;
}

/** Live tuning for feel, opened with the ` key. Loaded only when first used. */
export class TuningPanel {
  private gui: GUI | null = null;
  private loading = false;
  open = false;
  private readonly readout = document.createElement('pre');

  constructor(parent: HTMLElement) {
    this.readout.className = 'readout';
    this.readout.hidden = true;
    parent.append(this.readout);
  }

  async toggle() {
    this.open = !this.open;
    this.readout.hidden = !this.open;
    if (!this.gui && !this.loading) {
      this.loading = true;
      const { GUI } = await import('three/addons/libs/lil-gui.module.min.js');
      this.gui = this.build(new GUI({ title: 'Tuning', width: 300 }));
    }
    this.gui?.show(this.open);
  }

  update(s: Stats) {
    if (!this.open) return;
    this.readout.textContent =
      `${s.fps.toFixed(0)} fps  worst ${s.worstFrame.toFixed(1)} ms  ${s.backend}\n` +
      `${s.state}  ${s.speed.toFixed(2)} m/s  height ${s.height.toFixed(2)} m\n${s.animation}`;
  }

  private build(gui: GUI) {
    const fill = (name: string, object: object) => {
      const folder = gui.addFolder(name);
      for (const [key, value] of Object.entries(object)) {
        if (typeof value !== 'number') continue;
        const span = Math.max(Math.abs(value) * 2.5, 0.2);
        folder.add(object as Record<string, number>, key, value < 0 ? -89 : 0, span, span > 20 ? 0.5 : 0.005);
      }
      return folder;
    };
    fill('Movement', MOVEMENT);
    fill('Fight', COMBAT);
    for (const w of Object.values(WEAPONS)) if (w.shot) fill(w.name, w.shot).close();
    fill('Camera', CAMERA).close();
    gui.add({ copy: () => navigator.clipboard?.writeText(JSON.stringify({ movement: MOVEMENT, fight: COMBAT, weapons: WEAPONS, camera: CAMERA }, null, 2)) }, 'copy').name('Copy all values');
    gui.add({ reset: () => gui.reset() }, 'reset').name('Reset');
    return gui;
  }
}
