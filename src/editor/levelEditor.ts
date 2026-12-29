import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import './levelEditor.css';
import { clamp, DEG } from '../core/math';
import { loadSettings } from '../core/settings';
import { checkLevel, type Problem } from '../level/check';
import { GROUNDS, LevelError, LIMITS, MEN, packLevel, parseLevel, ROOFS, sizeOf, TWISTS, WALLS, writeLevel, type GroupData, type LevelData, type ManName, type PartData } from '../level/format';
import { MOODS } from '../level/moods';
import { PARTS, type PartName } from '../level/parts';
import type { PartDef } from '../level/partTypes';
import { findLevel, LevelStore } from '../level/store';
import { TEMPLATES } from '../level/templates';
import { Stage3D } from '../render/renderer';
import type { Vec3 } from '../world/stageTypes';
import { LevelDoc, type Pick } from './levelDoc';
import { LevelScene } from './levelScene';
import { fresh, GRID, restAt, settle, snap } from './placing';
import { Thumbs } from './thumbs';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = '') => {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text) e.textContent = text;
  return e;
};
const button = (text: string, run: () => void, className = '') => {
  const b = el('button', className, text);
  b.type = 'button';
  b.addEventListener('click', run);
  return b;
};
const SWATCHES = ['#b0342a', '#c98a2e', '#d9cbb0', '#3f6b3c', '#2c6f77', '#4b7c78', '#5d6f76', '#8c2f56', '#6b3d26', '#2b3236'];
const NEON = ['#ff3d2e', '#ff3d6e', '#ffb03a', '#fff0d0', '#34d6ff', '#7dff9a', '#c06bff', '#ff7a3a'];
const GROUPS: [PartDef['group'], string][] = [['Building', 'Building'], ['Room', 'Room'], ['Street', 'Street'], ['Light', 'Light'], ['Fight', 'Fight']];
type Tab = 'parts' | 'level' | 'men' | 'check';
const same = (a: Pick | null, b: Pick | null) => JSON.stringify(a) === JSON.stringify(b);
const metres = (v: number) => `${Number(v.toFixed(2))} m`;

/** The level editor: a page of its own, with its own light and its own copy of the level. */
export async function createLevelEditor(canvas: HTMLCanvasElement, ui: HTMLElement, onFatal: (message: string) => void, shared: LevelData | null) {
  const params = new URLSearchParams(location.search), store = new LevelStore(storage()), asked = params.get('edit') ?? 'start';
  const found = shared ?? findLevel(asked, store);
  const doc = new LevelDoc(structuredClone(found ?? TEMPLATES[0].make()));
  /** Where it is kept. A copy of someone else's level gets a name at the first change. */
  let id = found && !shared && asked.startsWith('my-') ? asked : null;

  const view = new Stage3D(canvas, params.get('renderer') === 'webgl', { ...MOODS[doc.level.mood], lamps: [], roaming: true });
  const { graphics } = loadSettings();
  // Things are moved about here, so nothing may trail behind them.
  await view.init({ ...graphics, smoothing: graphics.smoothing === 'full' ? 'edges' : graphics.smoothing, motionBlur: 0, surroundings: false });
  view.onLost = () => {
    save();
    if (view.backend !== 'WebGPU') return onFatal('The graphics card stopped responding. Your level is saved. Reload the page to continue.');
    params.set('renderer', 'webgl');
    if (id) params.set('edit', id);
    location.replace(`?${params}`);
  };
  const scene = new LevelScene(view), thumbs = new Thumbs(view), orbit = new OrbitControls(view.camera, canvas);
  Object.assign(orbit, { enableDamping: true, dampingFactor: 0.12, minDistance: 1.5, maxDistance: 70, maxPolarAngle: 86 * DEG, zoomToCursor: false, screenSpacePanning: false });

  // ---- State
  let pick: Pick | null = null;
  let tab: Tab = 'parts';
  let armed: PartName | null = null;
  let problems: Problem[] = [];
  let kept = true;
  const root = el('section', 'leveled');
  root.setAttribute('aria-label', 'Level editor');
  ui.append(root);
  ui.classList.add('editing');

  const status = el('p', 'say');
  status.setAttribute('role', 'status');
  let quiet = 0;
  const say = (text: string, seconds = 5) => {
    status.textContent = text;
    status.classList.toggle('on', !!text);
    clearTimeout(quiet);
    if (text && seconds) quiet = window.setTimeout(() => status.classList.remove('on'), seconds * 1000);
  };

  // ---- Keeping it
  const address = (extra: Record<string, string>) => {
    const next = new URLSearchParams();
    if (params.get('renderer')) next.set('renderer', params.get('renderer')!);
    for (const [k, v] of Object.entries(extra)) next.set(k, v);
    return `${location.pathname}?${next}`;
  };
  const save = () => {
    if (kept) return true;
    if (id) kept = store.put(id, doc.level);
    else {
      id = store.add(doc.level);
      kept = !!id;
      if (id) history.replaceState(null, '', address({ edit: id }));
    }
    if (!kept) say('This browser will not keep your level. Use "Save file" so it is not lost.', 0);
    return kept;
  };
  let saving = 0, settling = 0;
  const later = () => {
    kept = false;
    clearTimeout(saving);
    saving = window.setTimeout(save, 400);
    clearTimeout(settling);
    settling = window.setTimeout(settleAll, 320);
  };
  /** What is slow waits for a quiet moment: walls, small detail and the walk through the level. */
  const settleAll = () => {
    if (drag) return;
    scene.surround(doc.level);
    try {
      problems = checkLevel(doc.level);
    } catch (error) {
      console.error(error);
      problems = [{ text: 'The level could not be checked. Undo the last step.', wrong: true }];
    }
    showCount();
    if (tab === 'check' && !pick) inspect();
  };
  doc.onChange = () => {
    if (pick?.kind === 'part' && !doc.level.parts[pick.index]) pick = null;
    if (pick?.kind === 'group' && !doc.level.groups[pick.index]) pick = null;
    scene.show(doc.level);
    scene.frame(pick && scene.boxOf(pick));
    bar();
    later();
  };

  // ---- Bar at the top
  const header = el('header'), nameInput = el('input', 'name'), undoButton = button('Undo', () => step('undo')), redoButton = button('Redo', () => step('redo'));
  nameInput.maxLength = LIMITS.name;
  nameInput.setAttribute('aria-label', 'Name of the level');
  nameInput.addEventListener('change', () => doc.change((l) => (l.name = nameInput.value.trim() || 'Untitled level')));
  const above = button('From above', () => look(above.getAttribute('aria-pressed') !== 'true'));
  above.setAttribute('aria-pressed', 'false');
  const bright = button('Work light', () => {
    const on = bright.getAttribute('aria-pressed') !== 'true';
    bright.setAttribute('aria-pressed', String(on));
    scene.worklight.visible = scene.marksShown = on;
    if (!on) say('This is the light of the game.', 3);
  });
  bright.setAttribute('aria-pressed', 'true');
  const file = el('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.hidden = true;
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try {
      if (f.size > 2_000_000) throw new LevelError('This file is too big to be a level.');
      let data: unknown;
      try {
        data = JSON.parse(await f.text());
      } catch {
        throw new LevelError('This is not a One Take level.');
      }
      begin(parseLevel(data));
      say('Opened as a new level.');
    } catch (error) {
      say(error instanceof LevelError ? error.message : 'This file could not be read.');
    }
  });
  const playButton = button('Play', () => {
    kept = false;
    const wrong = problems.find((p) => p.wrong);
    if (!save() || !id) return;
    if (wrong && playButton.dataset.sure !== '1') {
      playButton.dataset.sure = '1';
      setTimeout(() => delete playButton.dataset.sure, 6000);
      open('check');
      return say(`${wrong.text} Press Play again to play anyway.`, 6);
    }
    location.assign(address({ stage: id, from: 'edit' }));
  }, 'play');
  header.append(
    button('Menu', () => (save(), location.assign(address(id ? { stage: id } : {})))), nameInput, undoButton, redoButton, above, bright, el('i'),
    button('New', () => chooser(true)), button('Open file', () => file.click()),
    button('Save file', () => {
      const a = el('a');
      a.href = URL.createObjectURL(new Blob([writeLevel(doc.level)], { type: 'application/json' }));
      a.download = `${doc.level.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'level'}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      say(`Saved as ${a.download}.`);
    }),
    button('Copy link', async () => {
      const link = `${location.origin}${location.pathname}#level=${await packLevel(doc.level)}`;
      try {
        await navigator.clipboard.writeText(link);
        say('Link copied. Whoever opens it can play this level as it is now.');
      } catch {
        history.replaceState(null, '', link);
        say('The browser did not allow copying. The link is in the address bar now.', 9);
      }
    }),
    playButton, file,
  );
  const step = (way: 'undo' | 'redo') => {
    doc[way]();
    inspect();
  };
  const bar = () => {
    undoButton.disabled = !doc.canUndo;
    redoButton.disabled = !doc.canRedo;
    if (document.activeElement !== nameInput) nameInput.value = doc.level.name;
  };

  // ---- The shelf of parts
  const shelf = el('nav', 'shelf'), shelfTabs = el('div', 'tabs'), shelfGrid = el('div', 'grid'), pages = new Map<string, HTMLElement>(), partButtons = new Map<PartName, HTMLButtonElement>();
  shelf.setAttribute('aria-label', 'Parts');
  const page = (group: string) => {
    for (const [g, p] of pages) p.hidden = g !== group;
    for (const b of shelfTabs.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.group === group));
    shelfGrid.scrollTop = 0;
  };
  for (const [group, title] of GROUPS) {
    const p = el('div', 'page'), t = button(title, () => page(group));
    t.dataset.group = group;
    for (const [name, def] of Object.entries(PARTS) as [PartName, PartDef][]) {
      if (def.group !== group) continue;
      const b = button('', () => arm(armed === name ? null : name)), picture = el('canvas');
      picture.setAttribute('aria-hidden', 'true');
      b.append(picture, el('span', '', def.label));
      b.setAttribute('aria-pressed', 'false');
      thumbs.add(name, picture);
      partButtons.set(name, b);
      p.append(b);
    }
    pages.set(group, p);
    shelfTabs.append(t);
    shelfGrid.append(p);
  }
  shelf.append(shelfTabs, shelfGrid);
  page('Building');
  const arm = (name: PartName | null) => {
    armed = name;
    for (const [n, b] of partButtons) b.setAttribute('aria-pressed', String(n === name));
    root.classList.toggle('arming', !!name);
    canvas.style.cursor = name ? 'crosshair' : '';
    if (!name) return say('');
    choose(null);
    const def: PartDef = PARTS[name];
    say(`${name === 'door' || def.wall !== undefined ? 'Click the wall' : 'Click the spot'} where it should go.`, 0);
  };

  // ---- The panel on the right
  const aside = el('aside'), tabsRow = el('div', 'tabs'), panel = el('div', 'panel'), count = el('b');
  const TABS: [Tab, string][] = [['parts', 'Parts'], ['level', 'Level'], ['men', 'Opponents'], ['check', 'Check']];
  for (const [t, title] of TABS) {
    const b = button(title, () => open(t));
    b.dataset.tab = t;
    if (t === 'check') b.append(count);
    tabsRow.append(b);
  }
  const showCount = () => {
    count.textContent = problems.length ? String(problems.length) : '';
    count.classList.toggle('wrong', problems.some((p) => p.wrong));
  };
  const open = (t: Tab) => {
    tab = t;
    choose(null);
  };
  const choose = (next: Pick | null) => {
    pick = next;
    if (next) arm(null);
    scene.frame(next && scene.boxOf(next));
    inspect();
  };

  const field = (label: string, ...inside: HTMLElement[]) => {
    const f = el('div', 'field');
    f.append(el('span', '', label), ...inside);
    return f;
  };
  const slider = (label: string, value: number, [lo, hi]: readonly [number, number], by: number, show: (v: number) => string, set: (v: number) => void) => {
    const l = el('label', 'slider'), i = el('input'), o = el('output', '', show(value));
    Object.assign(i, { type: 'range', min: String(lo), max: String(hi), step: String(by) });
    i.value = String(value);
    i.addEventListener('input', () => {
      o.textContent = show(Number(i.value));
      set(Number(i.value));
    });
    l.append(el('span', '', label), i, o);
    return l;
  };
  const chips = (label: string, options: Record<string, string>, value: string, set: (v: string) => void) => {
    const g = el('div', 'chips');
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', label);
    for (const [k, text] of Object.entries(options)) {
      const b = button(text, () => {
        for (const o of g.children) o.setAttribute('aria-pressed', String(o === b));
        set(k);
      });
      b.setAttribute('aria-pressed', String(k === value));
      g.append(b);
    }
    return field(label, g);
  };
  const colours = (label: string, value: string, list: readonly string[], set: (v: string) => void) => {
    const g = el('div', 'colours'), own = el('input');
    const press = (v: string) => [...g.querySelectorAll('button')].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.c === v)));
    for (const c of list) {
      const b = button('', () => {
        own.value = c;
        press(c);
        set(c);
      });
      b.dataset.c = c;
      b.style.setProperty('--c', c);
      b.setAttribute('aria-label', `Colour ${c}`);
      g.append(b);
    }
    own.type = 'color';
    own.value = value;
    own.setAttribute('aria-label', 'Any other colour');
    own.addEventListener('input', () => {
      press(own.value);
      set(own.value);
    });
    g.append(own);
    press(value);
    return field(label, g);
  };
  const select = <T extends string>(label: string, options: Record<T, string>, value: T, set: (v: T) => void) => {
    const s = el('select');
    for (const [k, text] of Object.entries(options)) s.add(new Option(text as string, k));
    s.value = value;
    s.setAttribute('aria-label', label);
    s.addEventListener('change', () => set(s.value as T));
    return s;
  };

  const inspect = () => {
    // Keep the place in the panel and the control in hand while its own value changes.
    const top = panel.scrollTop;
    panel.replaceChildren();
    root.dataset.tab = pick ? 'pick' : tab;
    for (const b of tabsRow.children) b.setAttribute('aria-pressed', String(!pick && (b as HTMLElement).dataset.tab === tab));
    if (pick?.kind === 'part') inspectPart(pick.index);
    else if (pick) inspectMark(pick);
    else if (tab === 'men') inspectMen();
    else if (tab === 'check') inspectCheck();
    else inspectLevel();
    panel.scrollTop = top;
  };
  const inspectPart = (index: number) => {
    const p = doc.level.parts[index], def: PartDef = PARTS[p.part], set = (v: Partial<PartData>, key = '') => doc.part(index, v, key);
    const row = el('div', 'tools');
    row.append(button('Copy', () => copy()), button('Delete', () => remove()), button('Done', () => choose(null)));
    panel.append(el('h2', '', def.label), row);
    if (def.text) {
      const t = el('input');
      t.maxLength = 18;
      t.value = p.text ?? def.text;
      t.setAttribute('aria-label', 'Words on the sign');
      t.addEventListener('input', () => set({ text: t.value.trim() || def.text }, 'text'));
      panel.append(field('Words', t));
    }
    if (def.kinds) {
      const now = p.kind ?? Object.keys(def.kinds)[0];
      if (Object.keys(def.kinds).length > 6) panel.append(field('Kind', select('Kind', def.kinds, now, (kind) => set({ kind }))));
      else panel.append(chips('Kind', def.kinds, now, (kind) => set({ kind })));
    }
    const names = p.part === 'neon' ? ['', 'Size', ''] : def.wall !== undefined && p.part !== 'awning' ? ['Width', 'Height', ''] : ['Width', 'Height', 'Depth'];
    def.size?.forEach((range, i) => {
      if (!range) return;
      const [, lo, hi] = range;
      panel.append(slider(names[i], sizeOf(p)[i], [lo, hi], hi - lo > 4 ? 0.1 : 0.02, metres, (v) => {
        const size = sizeOf(doc.level.parts[index]);
        size[i] = v;
        set({ size }, `size${i}`);
      }));
    });
    if (def.color) panel.append(colours('Colour', p.color ?? def.color, def.group === 'Light' ? NEON : SWATCHES, (color) => set({ color }, 'color')));
    if (p.part !== 'door') {
      const by = def.step === 90 ? 90 : 45, turn = (v: number) => {
        set({ turn: (((doc.level.parts[index].turn ?? 0) + v) % 360 + 360) % 360 });
        inspect();
      };
      const row = el('div', 'chips');
      row.append(button('Turn left', () => turn(by)), button('Turn right', () => turn(-by)));
      panel.append(field('Direction', row));
      if (def.step !== 90) panel.append(slider('Angle', p.turn ?? 0, [0, 345], 15, (v) => `${v}°`, (v) => set({ turn: v }, 'turn')));
      panel.append(slider(def.wall !== undefined || def.hangs !== undefined ? 'Height above floor' : 'Lift', p.at[1], [0, 9], 0.05, metres, (y) => set({ at: [doc.level.parts[index].at[0], y, doc.level.parts[index].at[2]] }, 'lift')));
    }
    const bad = problems.filter((x) => x.part === index);
    for (const b of bad) panel.append(el('p', b.wrong ? 'bad' : 'hint', b.text));
  };
  const inspectMark = (m: Exclude<Pick, { kind: 'part' }>) => {
    if (m.kind === 'start') {
      panel.append(el('h2', '', 'Where Mara starts'), slider('Looks to', doc.level.start.facing, [0, 345], 15, (v) => `${v}°`, (v) => doc.change((l) => (l.start.facing = v), 'facing')));
    } else {
      panel.append(el('h2', '', `Group ${m.index + 1}`), groupBox(m.index));
    }
    const row = el('div', 'tools');
    row.append(button('Done', () => choose(null)));
    panel.append(row);
  };
  const groupBox = (index: number) => {
    const g = doc.level.groups[index], box = el('div', 'group'), men = el('div', 'men'), all = doc.level.groups.reduce((s, x) => s + x.men.length, 0);
    const edit = (f: (g: GroupData, l: LevelData) => void, key = '') => {
      doc.change((l) => f(l.groups[index], l), key);
      inspect();
    };
    g.men.forEach((man, i) => {
      const row = el('div');
      row.append(select<ManName>(`Man ${i + 1} of group ${index + 1}`, MEN, man, (v) => edit((x) => (x.men[i] = v))));
      if (g.men.length > 1) {
        const x = button('Remove', () => edit((o) => o.men.splice(i, 1)));
        x.setAttribute('aria-label', `Remove man ${i + 1}`);
        row.append(x);
      }
      men.append(row);
    });
    if (g.men.length < LIMITS.men && all < LIMITS.all) men.append(button('Add a man', () => edit((o) => o.men.push('any'))));
    box.append(men, chips('They', { doors: 'Come through the doors', wait: 'Wait at a mark' }, g.at ? 'wait' : 'doors', (v) => {
      edit((o) => {
        if (v === 'doors') {
          delete o.at;
          delete o.facing;
        } else if (!o.at) {
          const { x, z } = orbit.target, [w, d] = doc.level.size, px = clamp(snap(x), 0.5 - w / 2, w / 2 - 0.5), pz = clamp(snap(z), 0.5 - d / 2, d / 2 - 0.5);
          o.at = [px, restAt(px, pz, 0, solids(), false), pz];
          o.facing = (Math.round(Math.atan2(doc.level.start.at[0] - px, doc.level.start.at[2] - pz) / DEG / 15) * 15 + 360) % 360;
        }
      });
      if (v === 'wait') choose({ kind: 'group', index });
      else if (pick) open('men');
    }));
    if (g.at) box.append(slider('Look to', g.facing ?? 0, [0, 345], 15, (v) => `${v}°`, (v) => doc.change((l) => (l.groups[index].facing = v), `facing ${index}`)));
    return box;
  };
  const inspectMen = () => {
    const { groups } = doc.level;
    panel.append(el('h2', '', 'Opponents'), el('p', 'hint', 'The next group comes when the one before it is beaten.'));
    groups.forEach((g, i) => {
      const head = el('div', 'head');
      head.append(el('h3', '', `Group ${i + 1}`));
      if (g.at) head.append(button('Show', () => (choose({ kind: 'group', index: i }), closer())));
      head.append(button('Remove', () => {
        doc.change((l) => l.groups.splice(i, 1));
        inspect();
      }));
      panel.append(head, groupBox(i));
    });
    if (groups.length < LIMITS.groups && groups.reduce((s, g) => s + g.men.length, 0) < LIMITS.all) panel.append(button('Add a group', () => {
      doc.change((l) => l.groups.push({ men: ['any', 'any'] }));
      inspect();
    }, 'wide'));
  };
  const inspectCheck = () => {
    panel.append(el('h2', '', 'Check'));
    if (!problems.length) {
      const men = doc.level.groups.reduce((s, g) => s + g.men.length, 0);
      panel.append(el('p', '', `Ready to play. ${men} opponents in ${doc.level.groups.length} groups, ${doc.level.parts.length} parts.`), el('p', 'hint', 'Everyone can reach everyone, and the doors are free.'));
    }
    for (const p of problems) {
      const row = el('div', p.wrong ? 'bad' : 'hint'), target: Pick | null = p.part !== undefined ? { kind: 'part', index: p.part } : p.start ? { kind: 'start' } : p.group !== undefined && doc.level.groups[p.group]?.at ? { kind: 'group', index: p.group } : null;
      row.append(el('p', '', p.text));
      if (target) row.append(button('Show me', () => (choose(target), closer())));
      panel.append(row);
    }
  };
  const inspectLevel = () => {
    const l = doc.level, set = <K extends keyof LevelData>(k: K, v: LevelData[K], key = '') => doc.change((x) => (x[k] = v), key), open = l.roof === 'open';
    const wide = (i: 0 | 1) => (v: number) => doc.change((x) => {
      const old = x.size[i] / 2, half = v / 2;
      x.size[i] = v;
      // What hangs on a wall moves with it. The rest stays inside.
      const c = i === 0 ? 0 : 2, move = (at: Vec3, onWall: boolean) => (at[c] = onWall && Math.abs(Math.abs(at[c]) - old) < 0.35 ? Math.sign(at[c]) * Math.max(0, half - (old - Math.abs(at[c]))) : clamp(at[c], -half, half));
      for (const p of x.parts) move(p.at, p.part === 'door' || PARTS[p.part].wall !== undefined);
      for (const m of [x.start, ...x.groups]) if (m.at) m.at[c] = clamp(m.at[c], 0.5 - half, half - 0.5);
    }, `size ${i}`);
    panel.append(
      el('h2', '', 'Level'),
      chips('Light', Object.fromEntries(Object.entries(MOODS).map(([k, m]) => [k, m.label])), l.mood, (v) => set('mood', v as LevelData['mood'])),
      slider('Brightness', l.light, [0.5, 1.8], 0.05, (v) => `${Math.round(v * 100)}%`, (v) => set('light', v, 'light')),
      slider('Width', l.size[0], LIMITS.width, 0.2, metres, wide(0)),
      slider('Length', l.size[1], LIMITS.depth, 1, metres, wide(1)),
      chips('Above', ROOFS, l.roof, (v) => (set('roof', v as LevelData['roof']), inspect())),
      ...(open ? [] : [slider('Ceiling', l.height, LIMITS.height, 0.1, metres, (v) => doc.change((x) => {
        for (const p of x.parts) if (PARTS[p.part].hangs !== undefined && p.at[1] > x.height - 0.6) p.at[1] = Math.max(0, Math.round((p.at[1] + v - x.height) * 100) / 100);
        x.height = v;
      }, 'height'))]),
      ...(open ? [chips('Weather', { dry: 'Dry', rain: 'Rain' }, l.rain ? 'rain' : 'dry', (v) => set('rain', v === 'rain')), chips('Overhead', { lanterns: 'Lanterns', cables: 'Cables' }, l.lanterns ? 'lanterns' : 'cables', (v) => set('lanterns', v === 'lanterns'))] : []),
      chips('Walls', WALLS, l.walls, (v) => set('walls', v as LevelData['walls'])),
      colours('Wall colour', l.wallColor, SWATCHES, (v) => set('wallColor', v, 'wall')),
      chips('Ground', GROUNDS, l.ground, (v) => set('ground', v as LevelData['ground'])),
      colours('Ground colour', l.groundColor, ['#6b6a70', '#9a8a72', '#8a5a3c', '#5f6b66', '#7d7165', '#4b4f52'], (v) => set('groundColor', v, 'ground')),
      chips('Special', TWISTS, l.twist, (v) => set('twist', v as LevelData['twist'])),
      slider('Small detail', l.clutter, [0, 1], 0.05, (v) => `${Math.round(v * 100)}%`, (v) => set('clutter', v, 'clutter')),
    );
    const row = el('div', 'tools');
    row.append(button(l.walls === 'houses' ? 'Other houses' : 'Other detail', () => set('seed', (doc.level.seed + 1) % 9999)));
    panel.append(row);
  };

  // ---- Placing and moving
  const solids = (except = -1) => scene.parts.flatMap((b, i) => (i === except ? [] : b.tops));
  const at = (e: PointerEvent): [number, number] => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2];
  };
  /** Turned toward the room when it is new. */
  const place = (name: PartName, x: number, y: number) => {
    const spot = scene.spot(x, y);
    if (!spot) return say('That is outside the level.');
    if (doc.level.parts.length >= LIMITS.parts) return say(`A level can hold ${LIMITS.parts} parts.`);
    const def: PartDef = PARTS[name], start = fresh(name);
    if (def.hangs !== undefined && doc.level.roof !== 'open') start.at[1] = Math.max(1, name === 'duct' ? doc.level.height - 1 : name === 'tube' ? doc.level.height - 0.5 : doc.level.height);
    const p = settle(start, spot.x, spot.z, doc.level, solids(), spot);
    doc.change((l) => l.parts.push(p));
    choose({ kind: 'part', index: doc.level.parts.length - 1 });
    say(def.wall !== undefined || name === 'door' ? 'Drag it along the wall.' : 'Drag to move it. R turns it.', 4);
  };
  let drag: { pick: Pick; off: { x: number; z: number }; plane: number; part: PartData | null; mark: { at: Vec3; facing: number } | null; moved: boolean; solids: ReturnType<typeof solids> } | null = null;
  let press: { x: number; y: number; hit: Pick | null; id: number; moved: boolean } | null = null;
  const pointers = new Set<number>();
  const lift = () => {
    drag = null;
    orbit.enabled = true;
  };
  // Before the camera hears of it.
  canvas.addEventListener('pointerdown', (e) => {
    pointers.add(e.pointerId);
    (document.activeElement as HTMLElement | null)?.blur();
    if (pointers.size > 1) {
      // A second finger means the camera.
      if (drag) {
        scene.show(doc.level);
        scene.frame(pick && scene.boxOf(pick));
        lift();
      }
      press = null;
      return;
    }
    if (e.button !== 0) return;
    const [x, y] = at(e), hit = armed ? null : scene.pick(x, y);
    press = { x: e.clientX, y: e.clientY, hit, id: e.pointerId, moved: false };
    // With a finger only what is chosen already moves, so the view can be turned from anywhere.
    if (!hit || (e.pointerType !== 'mouse' && !same(hit, pick))) return;
    const part = hit.kind === 'part' ? doc.level.parts[hit.index] : null, mark = hit.kind === 'start' ? doc.level.start : hit.kind === 'group' ? doc.level.groups[hit.index] : null;
    const from = part?.at ?? mark!.at!, p = scene.across(x, y, from[1]);
    orbit.enabled = false;
    drag = { pick: hit, off: p ? { x: from[0] - p.x, z: from[2] - p.z } : { x: 0, z: 0 }, plane: from[1], part, mark: mark && { at: mark.at!, facing: mark.facing ?? 0 }, moved: false, solids: solids(hit.kind === 'part' ? hit.index : -1) };
  }, { capture: true });
  canvas.addEventListener('pointermove', (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) press.moved = true;
    if (!drag || !press?.moved) return;
    if (!drag.moved) {
      drag.moved = true;
      if (!same(drag.pick, pick)) choose(drag.pick);
    }
    const [x, y] = at(e);
    if (drag.part) {
      const def: PartDef = PARTS[drag.part.part], index = (drag.pick as { index: number }).index;
      if (def.wall !== undefined || drag.part.part === 'door') {
        const spot = scene.spot(x, y, index);
        if (spot) drag.part = settle(drag.part, spot.x, spot.z, doc.level, drag.solids, spot, e.altKey);
      } else {
        const p = scene.across(x, y, drag.plane);
        if (p) drag.part = settle(drag.part, p.x + drag.off.x, p.z + drag.off.z, doc.level, drag.solids, undefined, e.altKey);
      }
      scene.move(scene.parts[index], drag.part);
      const box = scene.boxOf(drag.pick);
      if (box) scene.frame({ ...box, at: drag.part.at, turn: drag.part.turn ?? 0 });
    } else if (drag.mark) {
      const p = scene.across(x, y, drag.plane);
      if (!p) return;
      const [w, d] = doc.level.size, px = clamp(snap(p.x + drag.off.x), 0.5 - w / 2, w / 2 - 0.5), pz = clamp(snap(p.z + drag.off.z), 0.5 - d / 2, d / 2 - 0.5);
      drag.mark.at = [px, restAt(px, pz, drag.mark.at[1], drag.solids, false), pz];
      scene.moveMark(drag.pick, drag.mark.at, drag.mark.facing);
      const box = scene.boxOf(drag.pick);
      if (box) scene.frame({ ...box, at: drag.mark.at });
    }
  });
  const release = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (!press || press.id !== e.pointerId) return;
    const was = drag, { moved, hit } = press;
    press = null;
    lift();
    if (was?.moved) {
      doc.change((l) => {
        if (was.part) l.parts[(was.pick as { index: number }).index] = was.part;
        else if (was.pick.kind === 'start') l.start.at = was.mark!.at;
        else if (was.pick.kind === 'group') l.groups[was.pick.index].at = was.mark!.at;
      });
      inspect();
    } else if (!moved && e.type === 'pointerup') {
      const [x, y] = at(e);
      if (armed) {
        const name = armed;
        place(name, x, y);
        if (e.shiftKey) arm(name);
      } else choose(hit);
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', (e) => {
    if (drag?.moved) {
      scene.show(doc.level);
      scene.frame(pick && scene.boxOf(pick));
    }
    drag = null;
    release(e);
  });

  const copy = () => {
    if (pick?.kind !== 'part' || doc.level.parts.length >= LIMITS.parts) return;
    const p = structuredClone(doc.level.parts[pick.index]), a = (p.turn ?? 0) * DEG, by = Math.max(0.5, snap((sizeOf(p)[0] || 1) + 0.25));
    const [w, d] = doc.level.size, x = p.at[0] + Math.cos(a) * by, z = p.at[2] - Math.sin(a) * by, out = Math.abs(x) > w / 2 || Math.abs(z) > d / 2 ? -1 : 1;
    p.at = [clamp(Math.round((p.at[0] + Math.cos(a) * by * out) * 1000) / 1000, -w / 2, w / 2), p.at[1], clamp(Math.round((p.at[2] - Math.sin(a) * by * out) * 1000) / 1000, -d / 2, d / 2)];
    doc.change((l) => l.parts.push(p));
    choose({ kind: 'part', index: doc.level.parts.length - 1 });
  };
  const remove = () => {
    if (pick?.kind !== 'part') return;
    const { index } = pick;
    pick = null;
    doc.change((l) => l.parts.splice(index, 1));
    choose(null);
    say('Deleted. Undo brings it back.', 4);
  };
  const nudge = (dx: number, dz: number) => {
    if (!pick) return;
    // Along the axis the camera looks along.
    const quarter = Math.round(orbit.getAzimuthalAngle() / (Math.PI / 2)) * (Math.PI / 2), x = Math.round(Math.cos(quarter)) * dx + Math.round(Math.sin(quarter)) * dz, z = -Math.round(Math.sin(quarter)) * dx + Math.round(Math.cos(quarter)) * dz, chosen = pick;
    doc.change((l) => {
      const [w, d] = l.size, o = chosen.kind === 'part' ? l.parts[chosen.index] : chosen.kind === 'start' ? l.start : l.groups[chosen.index];
      if (o.at) o.at = [clamp(o.at[0] + x * GRID, -w / 2, w / 2), o.at[1], clamp(o.at[2] + z * GRID, -d / 2, d / 2)];
    }, 'nudge');
  };
  window.addEventListener('keydown', (e) => {
    const typing = document.activeElement?.matches('input:not([type="range"]), select');
    if (dialog.open || typing) return;
    const key = e.key.toLowerCase(), held = e.ctrlKey || e.metaKey;
    const act = (f: () => void) => (e.preventDefault(), f());
    if (held && key === 'z') act(() => step(e.shiftKey ? 'redo' : 'undo'));
    else if (held && key === 'y') act(() => step('redo'));
    else if (held && key === 'd') act(copy);
    else if (held) return;
    else if (key === 'escape') act(() => (armed ? arm(null) : choose(null)));
    else if ((key === 'delete' || key === 'backspace') && pick?.kind === 'part') act(remove);
    else if (key === 'r' && pick) act(() => {
      const chosen = pick!;
      if (chosen.kind === 'part' && doc.level.parts[chosen.index].part === 'door') return;
      const by = (chosen.kind === 'part' && PARTS[doc.level.parts[chosen.index].part].step === 90 ? 90 : 45) * (e.shiftKey ? -1 : 1);
      doc.change((l) => {
        if (chosen.kind === 'part') l.parts[chosen.index].turn = ((l.parts[chosen.index].turn ?? 0) + by + 360) % 360;
        else {
          const m = chosen.kind === 'start' ? l.start : l.groups[chosen.index];
          m.facing = ((m.facing ?? 0) + by + 360) % 360;
        }
      });
      inspect();
    });
    else if (key === 'f') act(closer);
    else if (key.startsWith('arrow') && pick && !document.activeElement?.matches('input')) act(() => nudge(key === 'arrowleft' ? -1 : key === 'arrowright' ? 1 : 0, key === 'arrowup' ? -1 : key === 'arrowdown' ? 1 : 0));
  });

  // ---- Camera
  /** The part of the picture that is not covered. */
  const lens = () => {
    const w = window.innerWidth, h = window.innerHeight, phone = matchMedia('(max-width: 860px)').matches;
    const left = phone ? 0 : shelf.offsetWidth, right = phone ? 0 : aside.offsetWidth, bottom = phone ? aside.offsetHeight : 0, top = header.offsetHeight;
    view.camera.setViewOffset(w, h, (right - left) / 2, (bottom - top) / 2, w, h);
  };
  const home = () => {
    const [w, d] = doc.level.size, s = Math.max(w, d) * (window.innerWidth < window.innerHeight ? 1.5 : 1);
    orbit.target.set(0, 0.5, d > w * 1.4 ? d * 0.12 : 0);
    view.camera.position.set(s * 0.34, s * 0.52, orbit.target.z + s * 0.72);
  };
  const look = (down: boolean) => {
    above.setAttribute('aria-pressed', String(down));
    if (!down) return home();
    const [w, d] = doc.level.size, aspect = window.innerWidth / window.innerHeight, tall = Math.max(d, w / aspect) * 1.25;
    orbit.target.set(0, 0, 0);
    view.camera.position.set(0, tall / (2 * Math.tan((view.camera.fov * DEG) / 2)) + 1, 0.01);
  };
  const closer = () => {
    const b = pick && scene.boxOf(pick);
    if (!b) return;
    const shift = view.camera.position.clone().sub(orbit.target), r = Math.max(3.5, Math.hypot(b.box.max[0] - b.box.min[0], b.box.max[1] - b.box.min[1], b.box.max[2] - b.box.min[2]) * 2.2);
    orbit.target.set(b.at[0], b.at[1] + (b.box.min[1] + b.box.max[1]) / 2, b.at[2]);
    view.camera.position.copy(orbit.target).add(shift.setLength(Math.min(shift.length(), r)));
  };
  window.addEventListener('resize', () => {
    view.resize();
    lens();
  });
  document.addEventListener('visibilitychange', () => document.hidden && save());
  window.addEventListener('pagehide', () => void save());

  // ---- Starting a new one
  const dialog = el('dialog');
  dialog.setAttribute('aria-label', 'New level');
  /** Another level takes the place of this one, which stays saved. */
  const begin = (level: LevelData) => {
    save();
    id = null;
    history.replaceState(null, '', address({ edit: 'start' }));
    choose(null);
    doc.replace(level);
    inspect();
    settleAll();
    home();
    dialog.close();
  };
  const chooser = (canClose: boolean) => {
    save();
    dialog.replaceChildren(el('h2', '', canClose ? 'New level' : 'Level editor'));
    const list = el('div', 'starts');
    for (const t of TEMPLATES) {
      const b = button('', () => {
        begin(t.make());
        say('Choose a part on the shelf, then click where it should go.', 7);
      });
      b.append(el('strong', '', t.name), el('span', '', t.about));
      list.append(b);
    }
    dialog.append(list);
    const mine = store.list();
    if (mine.length) {
      const own = el('div', 'own');
      dialog.append(el('h3', '', 'Your levels'), own);
      for (const m of mine) {
        const row = el('div');
        const b = button('Delete', () => {
          if (b.dataset.sure !== '1') {
            b.dataset.sure = '1';
            b.textContent = 'Delete for good?';
            return;
          }
          store.remove(m.id);
          if (m.id === id) {
            id = null;
            kept = false;
          }
          row.remove();
        });
        row.append(button(m.name, () => location.assign(address({ edit: m.id }))), b);
        own.append(row);
      }
    }
    const row = el('div', 'tools');
    row.append(button('Open a file', () => file.click()), button(canClose ? 'Cancel' : 'Back to the game', () => (canClose ? dialog.close() : location.assign(address({})))));
    dialog.append(row);
    dialog.oncancel = (e) => {
      if (!canClose) e.preventDefault();
    };
    dialog.showModal();
  };

  aside.append(tabsRow, panel);
  root.append(header, shelf, aside, status, dialog);
  scene.show(doc.level);
  scene.surround(doc.level);
  settleAll();
  bar();
  inspect();
  home();
  lens();
  orbit.update();
  if (!found) {
    if (asked.startsWith('my-')) say('This level is not in this browser any more.', 9);
    chooser(false);
  } else if (shared) {
    kept = false;
    save();
    say('A copy of this level is now yours to change.');
  }

  let still = 0;
  const frame = (dt: number) => {
    orbit.update();
    const { target } = orbit, [w, d] = doc.level.size;
    target.set(clamp(target.x, -w / 2, w / 2), clamp(target.y, 0, 6), clamp(target.z, -d / 2, d / 2));
    view.follow(target.x, target.y, target.z);
    scene.update(dt);
    // Not while something is being moved, so the hand never waits.
    if (++still > 3 && !drag) void thumbs.work();
    view.render();
  };
  return { view, doc, scene, frame, orbit, getPick: () => pick, getProblems: () => problems, getId: () => id, choose, arm, closer };
}
function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
export type LevelEditor = Awaited<ReturnType<typeof createLevelEditor>>;
