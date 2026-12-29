import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import './ui/style.css';
import { initPhysics } from './physics/physics';
import type { Game } from './game';
import type { LevelEditor } from './editor/levelEditor';

declare global {
  interface Window {
    /** Read by the browser checks. */
    oneTake?: Game;
    oneTakeEditor?: LevelEditor;
  }
}

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ui = document.querySelector<HTMLElement>('#ui')!;
const loading = document.querySelector<HTMLElement>('#loading')!;

function fail(message: string, error: unknown) {
  console.error(error);
  loading.remove();
  const box = document.createElement('div');
  box.className = 'failure';
  box.setAttribute('role', 'alert');
  const text = document.createElement('p');
  text.textContent = message;
  box.append(text);
  ui.append(box);
}

// A link to a level opened in a page that already shows the game.
window.addEventListener('hashchange', () => location.hash.startsWith('#level=') && location.reload());

async function start() {
  // Stage lettering is drawn to canvas, so the font has to be ready first.
  await Promise.all([initPhysics(), document.fonts.load('600 32px "Barlow Condensed"')]);
  const lost = (message: string) => fail(message, message);
  // A link can carry a whole level.
  const packed = /^#level=([\w-]+)$/.exec(location.hash)?.[1];
  let shared = null;
  if (packed) {
    const { LevelError, unpackLevel } = await import('./level/format');
    try {
      shared = await unpackLevel(packed);
    } catch (error) {
      return fail(error instanceof LevelError ? error.message : 'This link could not be read.', error);
    }
  }
  let run: Game | LevelEditor;
  if (new URLSearchParams(location.search).has('edit')) run = window.oneTakeEditor = await (await import('./editor/levelEditor')).createLevelEditor(canvas, ui, lost, shared);
  else run = window.oneTake = await (await import('./game')).createGame(canvas, ui, lost, shared);
  let last = performance.now();
  await run.view.renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    try {
      run.frame(dt);
    } catch (error) {
      void run.view.renderer.setAnimationLoop(null);
      fail('The game stopped because of an error. Reload the page to continue.', error);
    }
  });
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 700);
}

start().catch((error) => fail('One Take could not start. It needs a browser with WebGPU or WebGL2, and hardware acceleration turned on.', error));
