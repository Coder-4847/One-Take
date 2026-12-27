import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import './editor.css';
import { DEG } from '../core/math';
import { gaitFoot, parseClip, type Clip, type Ease } from '../anim/clip';
import type { ClipLibrary } from '../anim/library';
import { channelDefault, Pose, type PoseData } from '../anim/pose';
import type { Rig } from '../anim/skeleton';
import { applyPose } from '../anim/solver';
import { ClipEdit } from './clipEdit';
import { CLIP_LABELS, CLIP_ORDER, GAIT_SLIDERS, PARTS, type Part, type Slider } from './parts';

export interface EditorHost {
  camera: THREE.PerspectiveCamera;
  scene: THREE.Scene;
  canvas: HTMLCanvasElement;
  ui: HTMLElement;
  rig: Rig;
  clips: ClipLibrary;
  close: () => void;
  play: () => void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};
const EASES: [Ease, string][] = [['smooth', 'Smooth'], ['in', 'Speed up'], ['out', 'Slow down'], ['linear', 'Even']];
const PICK_RADIUS = 26;

/** Full-screen tool for fixing any move by eye. Edits save themselves in this browser. */
export class PoseEditor {
  private readonly root = el('section', 'editor');
  private readonly orbit: OrbitControls;
  private readonly gizmo: TransformControls;
  private readonly proxy = new THREE.Object3D();
  private readonly dots = new Map<Part, THREE.Mesh>();
  private readonly dotGroup = new THREE.Group();
  private readonly pose = new Pose();
  private readonly clipButtons = new Map<string, HTMLButtonElement>();
  private readonly partButtons = new Map<Part, HTMLButtonElement>();
  private readonly inspector = el('div', 'inspector');
  private readonly gaitPanel = el('details', 'gait');
  private readonly track = el('div', 'track');
  private readonly head = el('div', 'playhead');
  private readonly steered = el('p', '', 'The hand target is steering this arm. Set its strength to 0 to turn the arm yourself.');
  private readonly status = el('p', 'status');
  private readonly buttons: Record<string, HTMLButtonElement> = {};
  private readonly timeText = el('output', 'time');
  private readonly ease = el('select');
  private readonly duration = el('input');
  private readonly speed = el('select');

  private doc: ClipEdit;
  private part: Part | null = null;
  private time = 0;
  private playing = false;
  private dragging = false;
  private clipboard: PoseData | null = null;
  private down: { x: number; y: number } | null = null;
  private sliderInputs: { input: HTMLInputElement; number: HTMLInputElement }[] = [];

  constructor(private readonly host: EditorHost) {
    this.doc = this.open('idle');
    this.orbit = new OrbitControls(host.camera, host.canvas);
    this.orbit.minDistance = 0.6;
    this.orbit.maxDistance = 9;
    this.orbit.enableDamping = true;

    this.gizmo = new TransformControls(host.camera, host.canvas);
    this.gizmo.setSpace('local');
    this.gizmo.setSize(0.75);
    this.gizmo.addEventListener('dragging-changed', (e) => {
      this.dragging = e.value === true;
      this.orbit.enabled = !this.dragging;
      if (this.dragging) this.beginEdit();
    });
    this.gizmo.addEventListener('objectChange', () => this.readGizmo());
    host.rig.root.add(this.proxy);
    host.scene.add(this.gizmo.getHelper());

    const material = (color: number) => new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.85 });
    const plain = material(0xece4d4), picked = material(0xf2c14e);
    this.dotGroup.userData = { plain, picked };
    for (const part of PARTS) {
      if (part.channel === 'move' || part.drag === 'none') continue;
      const dot = new THREE.Mesh(new THREE.OctahedronGeometry(part.drag === 'move' ? 0.022 : 0.013), plain);
      dot.renderOrder = 20;
      this.dots.set(part, dot);
      this.dotGroup.add(dot);
    }
    host.rig.root.add(this.dotGroup);

    host.canvas.addEventListener('pointerdown', this.onDown);
    host.canvas.addEventListener('pointerup', this.onUp);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('resize', this.frameView);
    this.buildPage();
    host.ui.append(this.root);
    this.resetView();
    this.selectClip('idle');
  }

  dispose() {
    const { host } = this;
    host.canvas.removeEventListener('pointerdown', this.onDown);
    host.canvas.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('resize', this.frameView);
    host.camera.clearViewOffset();
    this.gizmo.detach();
    host.scene.remove(this.gizmo.getHelper());
    this.gizmo.dispose();
    this.orbit.dispose();
    host.rig.root.remove(this.proxy, this.dotGroup);
    this.dots.forEach((d) => d.geometry.dispose());
    this.root.remove();
  }

  frame(dt: number) {
    if (this.playing) {
      const rate = Number(this.speed.value) / (this.doc.clip.kind === 'steps' ? this.doc.clip.duration : 1);
      this.time += dt * rate;
      const end = this.doc.length;
      // One-shot moves rest for a moment before they repeat.
      const pause = this.doc.clip.kind === 'once' ? 0.45 : 0;
      if (this.time > end + pause) this.time = pause ? 0 : this.time % end;
      this.showTime();
    }
    this.applyNow();
    this.orbit.update();
  }

  // ---- pose on screen

  private applyNow() {
    const { rig } = this.host;
    const { clip, sampler } = this.doc;
    sampler.sample(this.time, this.pose);
    if (clip.gait) {
      gaitFoot(clip.gait, this.time % 1, 1, this.pose.v.footL);
      gaitFoot(clip.gait, (this.time + 0.5) % 1, -1, this.pose.v.footR);
    }
    applyPose(rig, this.pose);
    rig.joints.tail1.bone.rotation.set(0.2, 0, 0);
    rig.joints.tail2.bone.rotation.set(0, 0, 0);
    rig.joints.tail3.bone.rotation.set(0, 0, 0);

    const { plain, picked } = this.dotGroup.userData as Record<string, THREE.Material>;
    this.dotGroup.visible = !this.playing;
    for (const [part, dot] of this.dots) {
      dot.visible = !(clip.gait && part.channel.startsWith('foot'));
      dot.position.copy(rig.joints[part.joint].p);
      dot.material = part === this.part ? picked : plain;
    }
    if (!this.dragging) this.placeGizmo();
  }

  private placeGizmo() {
    const part = this.part;
    const usable = part && part.drag !== 'none' && !this.playing && !(this.doc.clip.gait && part.channel.startsWith('foot'));
    if (!usable) {
      if (this.gizmo.object) this.gizmo.detach();
      return;
    }
    const { rig } = this.host;
    if (part.drag === 'turn') {
      this.proxy.position.copy(rig.joints[part.joint].p);
      this.proxy.quaternion.copy(rig.joints[part.joint].q);
      this.gizmo.setMode('rotate');
    } else {
      this.proxy.quaternion.identity();
      if (part.channel === 'move') this.proxy.position.copy(rig.joints.hips.p);
      else if (part.channel.startsWith('foot')) this.proxy.position.fromArray(this.pose.v[part.channel as 'footL']);
      else this.proxy.position.copy(rig.joints[part.channel === 'reachL' ? 'handL' : 'handR'].p);
      this.gizmo.setMode('translate');
    }
    if (this.gizmo.object !== this.proxy) this.gizmo.attach(this.proxy);
  }

  /** Turns what was dragged back into pose numbers. */
  private readGizmo() {
    const part = this.part;
    if (!part || !this.dragging) return;
    const { rig } = this.host;
    const joint = rig.joints[part.joint];
    const values = this.values(part);
    if (part.drag === 'turn') {
      const local = joint.parent ? joint.parent.q.clone().invert().multiply(this.proxy.quaternion) : this.proxy.quaternion;
      const e = new THREE.Euler().setFromQuaternion(local, 'YXZ');
      values.splice(0, 3, e.x / DEG, e.y / DEG, e.z / DEG);
    } else {
      const p = this.proxy.position;
      if (part.channel === 'move') values.splice(0, 3, p.x - joint.offset.x, p.y - joint.offset.y, p.z - joint.offset.z);
      else values.splice(0, 3, p.x, Math.max(p.y, 0), p.z);
      // Dragging a hand means the hand should go there.
      if (part.channel.startsWith('reach')) values[3] = 1;
    }
    this.doc.setChannel(part.channel, values);
    this.showValues();
  }

  private values(part: Part) {
    return [...(this.doc.key.pose[part.channel] ?? channelDefault(part.channel))];
  }

  /** Every edit belongs to a key. Between keys, a new one is made from the current pose. */
  private beginEdit() {
    this.setPlaying(false);
    const steps = this.doc.clip.kind === 'steps';
    if (steps && this.time >= 0.5) this.time -= 0.5;
    this.time = Math.min(this.time, this.doc.keyLimit);
    // The end of the stored half is the mirrored first key.
    if (steps && this.time > 0.495) this.time = 0;
    const count = this.doc.clip.keys.length;
    this.doc.ensureKey(this.time);
    this.time = this.doc.key.t;
    if (this.doc.clip.keys.length > count) this.say('Key added here.');
    this.showAll();
  }

  // ---- picking

  private onDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY };
  };
  private onUp = (e: PointerEvent) => {
    const d = this.down;
    this.down = null;
    if (!d || this.dragging || this.playing || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
    let best: Part | null = null, bestDistance = PICK_RADIUS;
    const p = new THREE.Vector3();
    for (const [part, dot] of this.dots) {
      if (!dot.visible) continue;
      dot.getWorldPosition(p).project(this.host.camera);
      const distance = Math.hypot(((p.x + 1) / 2) * innerWidth - e.clientX, ((1 - p.y) / 2) * innerHeight - e.clientY);
      if (distance < bestDistance) {
        best = part;
        bestDistance = distance;
      }
    }
    if (best) this.selectPart(best);
  };

  private onKey = (e: KeyboardEvent) => {
    const typing = e.target instanceof HTMLInputElement && e.target.type === 'number';
    const control = e.ctrlKey || e.metaKey;
    if (control && e.code === 'KeyZ') {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
    } else if (control && e.code === 'KeyY') {
      e.preventDefault();
      this.redo();
    } else if (typing || control) return;
    else if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      this.setPlaying(!this.playing);
    } else if (e.code === 'BracketLeft') this.jumpKey(-1);
    else if (e.code === 'BracketRight') this.jumpKey(1);
    else if (e.code === 'Delete') this.deleteKey();
  };

  // ---- actions

  private open(name: string) {
    return new ClipEdit(this.host.clips.get(name), (clip) => {
      const stored = this.host.clips.save(clip);
      this.say(stored ? 'Saved in this browser.' : 'This browser is blocking storage. Download the file to keep your work.');
      this.showAll();
    });
  }

  private selectClip(name: string) {
    this.doc = this.open(name);
    this.time = 0;
    this.say(this.host.clips.isEdited(name) ? 'You have edited this move.' : '');
    this.showAll();
    this.setPlaying(true);
  }

  private selectPart(part: Part | null) {
    this.part = part;
    this.setPlaying(false);
    this.buildInspector();
    this.showAll();
  }

  private setPlaying(on: boolean) {
    const changed = this.playing !== on;
    this.playing = on;
    if (on && this.time > this.doc.length) this.time = 0;
    this.buttons.play.textContent = on ? 'Pause' : 'Play';
    if (on || !changed) return;
    this.time = Math.min(this.time, this.doc.length);
    const at = this.doc.keyAt(this.time);
    if (at >= 0) this.doc.selected = at;
    this.showAll();
  }

  private goTo(t: number) {
    this.setPlaying(false);
    this.time = Math.min(Math.max(t, 0), this.doc.length);
    const at = this.doc.keyAt(this.time);
    if (at >= 0) this.doc.selected = at;
    this.showAll();
  }

  private jumpKey(d: number) {
    const { keys } = this.doc.clip;
    this.doc.selected = (this.doc.selected + d + keys.length) % keys.length;
    this.goTo(this.doc.key.t);
  }

  private deleteKey() {
    if (this.doc.keyAt(this.time) < 0) return this.say('Move to a key first.');
    if (!this.doc.deleteKey()) return this.say('A move needs at least one key.');
    this.goTo(this.doc.key.t);
    this.say('Key deleted.');
  }

  private undo() {
    this.doc.undo();
    this.goTo(this.doc.key.t);
  }
  private redo() {
    this.doc.redo();
    this.goTo(this.doc.key.t);
  }

  private resetClip() {
    const { clips } = this.host;
    const name = this.doc.clip.name;
    if (!clips.isEdited(name)) return this.say('This move has no edits.');
    clips.reset(name);
    this.doc.replace(clips.get(name));
    // Replacing saves again, so clear that copy too. Undo brings the edits back.
    clips.reset(name);
    this.goTo(0);
    this.say('Back to the original. Undo brings your edits back.');
  }

  private download() {
    const a = el('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(this.doc.clip, null, 2)], { type: 'application/json' }));
    a.download = `${this.doc.clip.name}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  private async copyText() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(this.doc.clip));
      this.say('Move copied. Paste it to Claude to make it permanent.');
    } catch {
      this.say('The browser blocked copying. Use Download instead.');
    }
  }

  private async load(file: File) {
    try {
      const clip: Clip = parseClip(JSON.parse(await file.text()));
      if (clip.kind !== this.doc.clip.kind) throw new Error(`"${clip.name}" is a different kind of move and does not fit here.`);
      this.doc.replace(clip);
      this.goTo(0);
      this.say(`Loaded ${file.name}.`);
    } catch (error) {
      this.say(error instanceof SyntaxError ? 'That file is not valid JSON.' : (error as Error).message);
    }
  }

  /** Shifts the picture so she stands in the middle of the space the panels leave free. */
  private frameView = () => {
    const box = (q: string) => this.root.querySelector(q)!.getBoundingClientRect();
    const narrow = box('.moves').width > innerWidth * 0.6;
    const left = narrow ? 0 : box('.moves').right;
    const right = narrow ? innerWidth : box('aside').left;
    const top = narrow ? box('.moves').bottom : box('header').bottom;
    const bottom = narrow ? box('aside').top : box('footer').top;
    this.free = Math.max((bottom - top) / innerHeight, 0.2);
    const x = innerWidth / 2 - (left + right) / 2, y = innerHeight / 2 - (top + bottom) / 2;
    this.host.camera.setViewOffset(innerWidth, innerHeight, x, y, innerWidth, innerHeight);
  };
  private free = 1;

  private resetView() {
    this.frameView();
    const { camera, rig } = this.host;
    const p = rig.root.position, a = rig.root.rotation.y + 0.6;
    camera.fov = 38;
    camera.updateProjectionMatrix();
    // Far enough back to fit her with room to spare.
    const distance = 2.15 / this.free / (2 * Math.tan(19 * DEG));
    camera.position.set(p.x + Math.sin(a) * distance, p.y + 1.25, p.z + Math.cos(a) * distance);
    this.orbit.target.set(p.x, p.y + 0.88, p.z);
    this.orbit.update();
  }

  private say(text: string) {
    this.status.textContent = text;
  }

  // ---- page

  private button(name: string, text: string, action: () => void, title = '') {
    const b = el('button', '', text);
    b.type = 'button';
    if (title) b.title = title;
    b.addEventListener('click', action);
    this.buttons[name] = b;
    return b;
  }

  private buildPage() {
    const top = el('header');
    const file = el('input');
    file.type = 'file';
    file.accept = '.json,application/json';
    file.hidden = true;
    file.addEventListener('change', () => {
      if (file.files?.[0]) void this.load(file.files[0]);
      file.value = '';
    });
    top.append(
      this.button('close', 'Back', () => this.host.close()),
      this.button('try', 'Try in game', () => this.host.play()),
      this.button('undo', 'Undo', () => this.undo(), 'Ctrl+Z'),
      this.button('redo', 'Redo', () => this.redo(), 'Ctrl+Shift+Z'),
      this.button('view', 'Reset view', () => this.resetView()),
      this.button('reset', 'Restore original', () => this.resetClip()),
      this.button('copyText', 'Copy move', () => void this.copyText()),
      this.button('download', 'Download', () => this.download()),
      this.button('load', 'Load file', () => file.click()),
      file,
    );

    const moves = el('nav', 'moves');
    moves.setAttribute('aria-label', 'Moves');
    const names = [...this.host.clips.names].sort((a, b) => CLIP_ORDER.indexOf(a) - CLIP_ORDER.indexOf(b));
    for (const name of names) {
      const b = el('button', '', CLIP_LABELS[name] ?? name);
      b.type = 'button';
      b.addEventListener('click', () => this.selectClip(name));
      this.clipButtons.set(name, b);
      moves.append(b);
    }

    const side = el('aside');
    const parts = el('div', 'parts');
    for (const group of ['Body', 'Left', 'Right'] as const) {
      const column = el('div');
      column.append(el('h2', '', group));
      for (const part of PARTS.filter((p) => p.group === group)) {
        const b = el('button', '', part.label);
        b.type = 'button';
        b.setAttribute('aria-label', group === 'Body' ? part.label : `${group} ${part.label.toLowerCase()}`);
        b.addEventListener('click', () => this.selectPart(part === this.part ? null : part));
        this.partButtons.set(part, b);
        column.append(b);
      }
      parts.append(column);
    }
    const tools = el('div', 'tools');
    const onKey = (action: () => void) => () => {
      this.beginEdit();
      action();
    };
    tools.append(
      this.button('copy', 'Copy pose', () => {
        this.beginEdit();
        this.clipboard = structuredClone(this.doc.key.pose);
        this.showAll();
        this.say('Pose copied.');
      }),
      this.button('paste', 'Paste pose', onKey(() => this.clipboard && this.doc.setPose(this.clipboard))),
      this.button('mirror', 'Mirror pose', onKey(() => this.doc.mirrorKey())),
      this.button('leftToRight', 'Left to right', onKey(() => this.doc.copySide('L'))),
      this.button('rightToLeft', 'Right to left', onKey(() => this.doc.copySide('R'))),
    );
    side.append(parts, this.inspector, this.gaitPanel, tools);

    const bottom = el('footer');
    const bar = el('div', 'bar');
    for (const [v, t] of [['1', 'Full speed'], ['0.5', 'Half speed'], ['0.25', 'Quarter speed'], ['0.1', 'Slow motion']]) this.speed.add(new Option(t, v));
    this.speed.setAttribute('aria-label', 'Playback speed');
    for (const [v, t] of EASES) this.ease.add(new Option(t, v));
    this.ease.addEventListener('change', () => {
      const ease = this.ease.value as Ease;
      this.beginEdit();
      this.doc.setEase(ease);
    });
    Object.assign(this.duration, { type: 'number', min: '0.1', max: '20', step: '0.01' });
    this.duration.addEventListener('change', () => {
      const v = Number(this.duration.value);
      if (v > 0) this.doc.setDuration(v);
      this.goTo(this.doc.key.t);
    });
    const label = (text: string, control: HTMLElement) => {
      const l = el('label', '', text);
      l.append(control);
      return l;
    };
    bar.append(
      this.button('play', 'Play', () => this.setPlaying(!this.playing), 'Space'),
      this.button('prev', 'Previous key', () => this.jumpKey(-1), '['),
      this.button('next', 'Next key', () => this.jumpKey(1), ']'),
      this.button('add', 'Add key', () => this.beginEdit()),
      this.button('delete', 'Delete key', () => this.deleteKey(), 'Delete'),
      this.speed,
      label('Into key', this.ease),
      label('Length', this.duration),
      this.timeText,
    );
    this.track.addEventListener('pointerdown', (e) => {
      this.track.setPointerCapture(e.pointerId);
      this.scrub(e);
    });
    this.track.addEventListener('pointermove', (e) => this.track.hasPointerCapture(e.pointerId) && this.scrub(e));
    bottom.append(bar, this.track, this.status);
    this.status.setAttribute('role', 'status');
    this.gaitPanel.append(el('summary', '', 'Steps'));
    this.root.append(top, moves, side, bottom);
    this.buildInspector();
  }

  private timeFrom(e: PointerEvent) {
    const r = this.track.getBoundingClientRect();
    return Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1) * this.doc.length;
  }
  private scrub(e: PointerEvent) {
    this.goTo(this.timeFrom(e));
  }

  private slider(s: Slider, value: number, change: (v: number) => void) {
    const row = el('div', 'slider');
    const input = el('input'), number = el('input');
    for (const i of [input, number]) {
      Object.assign(i, { min: String(s.min), max: String(s.max), step: String(s.step) });
      i.setAttribute('aria-label', s.label);
    }
    input.type = 'range';
    number.type = 'number';
    input.value = number.value = String(value);
    input.addEventListener('input', () => {
      number.value = input.value;
      change(Number(input.value));
    });
    number.addEventListener('change', () => {
      const v = Math.min(Math.max(Number(number.value) || 0, s.min), s.max);
      input.value = number.value = String(v);
      change(v);
    });
    row.append(el('span', '', s.label), input, number);
    return { row, input, number };
  }

  private buildInspector() {
    this.sliderInputs = [];
    const part = this.part;
    if (!part) {
      this.inspector.replaceChildren(el('p', '', 'Choose a body part here, or tap a marker on her body. Drag to orbit.'));
      return;
    }
    const title = el('h3', '', part.group === 'Body' ? part.label : `${part.group} ${part.label.toLowerCase()}`);
    const rows = part.sliders.map((s, i) => {
      const made = this.slider(s, 0, (v) => {
        this.beginEdit();
        const values = this.values(part);
        values[i] = v;
        this.doc.setChannel(part.channel, values);
      });
      this.sliderInputs.push(made);
      return made.row;
    });
    this.steered.hidden = true;
    this.inspector.replaceChildren(title, this.steered, ...rows);
  }

  /** Shows the pose under the playhead, which between keys is a blend. */
  private showValues() {
    const part = this.part;
    if (!part) return;
    let shown = this.values(part);
    const arm = /^(arm|elbow)([LR])$/.exec(part.channel);
    this.steered.hidden = !arm || (this.doc.key.pose[`reach${arm[2] as 'L' | 'R'}`]?.[3] ?? 0) < 0.5;
    if (this.doc.keyAt(this.time) < 0) {
      this.doc.sampler.sample(this.time, { setChannel: (n, v) => void (n === part.channel && (shown = Array.from({ length: shown.length }, (_, i) => v[i]))) });
    }
    this.sliderInputs.forEach(({ input, number }, i) => {
      const text = String(Math.round(shown[i] * 1000) / 1000);
      if (document.activeElement !== number) number.value = text;
      if (document.activeElement !== input) input.value = text;
    });
  }

  private showTime() {
    const { length, clip } = this.doc;
    const t = Math.min(this.time, length);
    this.head.style.left = `${(t / length) * 100}%`;
    this.timeText.textContent = clip.kind === 'steps' ? `${Math.round(t * 100)}%` : `${t.toFixed(2)} s`;
  }

  private showAll() {
    const { doc } = this;
    // The first clip is opened before the page exists.
    if (!this.buttons.play) return;
    const { clip } = doc;
    for (const [name, b] of this.clipButtons) {
      b.setAttribute('aria-pressed', String(name === clip.name));
      b.classList.toggle('edited', this.host.clips.isEdited(name));
    }
    for (const [part, b] of this.partButtons) {
      b.setAttribute('aria-pressed', String(part === this.part));
      b.disabled = !!clip.gait && part.channel.startsWith('foot');
    }
    this.buttons.undo.disabled = !doc.canUndo;
    this.buttons.redo.disabled = !doc.canRedo;
    this.buttons.paste.disabled = !this.clipboard;
    const at = doc.keyAt(this.time);
    this.buttons.delete.disabled = at < 0 || clip.keys.length < 2;
    this.buttons.add.disabled = at >= 0;
    this.ease.value = doc.key.ease ?? 'smooth';
    (this.ease.parentElement as HTMLElement).hidden = clip.kind !== 'once';
    if (document.activeElement !== this.duration) this.duration.value = String(clip.duration);

    // Keys, plus their mirrored copies for steps.
    const marks: HTMLElement[] = [];
    clip.keys.forEach((k, i) => {
      const b = el('button', 'key');
      b.type = 'button';
      b.style.left = `${(k.t / doc.length) * 100}%`;
      b.setAttribute('aria-label', `Key ${i + 1}`);
      b.setAttribute('aria-pressed', String(i === at));
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        doc.selected = i;
        this.goTo(k.t);
        this.dragKey(e);
      });
      b.addEventListener('click', (e) => e.detail === 0 && this.goTo(k.t));
      marks.push(b);
      if (clip.kind === 'steps') {
        const twin = el('i', 'twin');
        twin.style.left = `${(k.t + 0.5) * 100}%`;
        marks.push(twin);
      }
    });
    for (const [name, t] of Object.entries(clip.events ?? {})) {
      const flag = el('i', 'event', name);
      flag.style.left = `${(t / doc.length) * 100}%`;
      marks.push(flag);
    }
    this.track.replaceChildren(...marks, this.head);

    this.gaitPanel.hidden = !clip.gait;
    if (clip.gait && this.gaitPanel.dataset.clip !== clip.name) {
      this.gaitPanel.dataset.clip = clip.name;
      const rows = Object.entries(GAIT_SLIDERS).map(([name, s]) => {
        const made = this.slider(s, clip.gait![name as 'cycle'], (v) => this.doc.setGait(name, v));
        made.row.dataset.gait = name;
        return made.row;
      });
      this.gaitPanel.replaceChildren(el('summary', '', 'Steps'), ...rows);
    } else if (clip.gait) {
      for (const row of this.gaitPanel.querySelectorAll<HTMLElement>('[data-gait]')) {
        for (const i of row.querySelectorAll('input')) if (i !== document.activeElement) i.value = String(clip.gait[row.dataset.gait as 'cycle']);
      }
    }
    this.showTime();
    this.showValues();
  }

  /** Follows the pointer on the window, because the key button is redrawn while it moves. */
  private dragKey(start: PointerEvent) {
    let moved = false;
    const move = (e: PointerEvent) => {
      if (e.pointerId !== start.pointerId) return;
      if (!moved && Math.abs(e.clientX - start.clientX) < 4) return;
      moved = true;
      this.doc.moveKey(this.timeFrom(e));
      this.time = this.doc.key.t;
      this.showAll();
    };
    const stop = (e: PointerEvent) => {
      if (e.pointerId !== start.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  }
}
