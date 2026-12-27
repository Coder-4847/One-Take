import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import './ui/style.css';
import { initPhysics } from './physics/physics';
import { createGame, type Game } from './game';

declare global {
  interface Window {
    /** Read by the browser checks. */
    oneTake?: Game;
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

async function start() {
  // Stage lettering is drawn to canvas, so the font has to be ready first.
  await Promise.all([initPhysics(), document.fonts.load('600 32px "Barlow Condensed"')]);
  const game = await createGame(canvas, ui, (message) => fail(message, message));
  window.oneTake = game;
  let last = performance.now();
  await game.view.renderer.setAnimationLoop(() => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    try {
      game.frame(dt);
    } catch (error) {
      void game.view.renderer.setAnimationLoop(null);
      fail('The game stopped because of an error. Reload the page to continue.', error);
    }
  });
  loading.classList.add('done');
  setTimeout(() => loading.remove(), 700);
}

start().catch((error) => fail('One Take could not start. It needs a browser with WebGPU or WebGL2, and hardware acceleration turned on.', error));
