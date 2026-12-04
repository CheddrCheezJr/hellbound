// Entry point: loading screen, boot, and a friendly error panel if WebGL is unavailable.
import { Game } from './game/game.js';

const root = document.getElementById('app');
const canvas = document.getElementById('view');
const load = document.getElementById('loading');
const bar = load.querySelector('.bar i');
const txt = load.querySelector('.ltxt');
const LINES = ['Carving the stones of the causeway…', 'Forging the weapons…', 'Waking the damned…', 'Chaining the Gatekeeper…', 'Lighting the braziers…'];
let li = 0;
const lt = setInterval(() => { txt.textContent = LINES[li++ % LINES.length]; }, 900);

function fail(msg) {
  clearInterval(lt);
  load.innerHTML = `<div class="fail"><h1>HELLBOUND</h1><p>${msg}</p></div>`;
}
(async () => {
  try {
    const test = document.createElement('canvas');
    if (!(test.getContext('webgl2') || test.getContext('webgl'))) return fail('This descent requires WebGL, which your browser could not provide.');
    const game = new Game(canvas, root);
    await game.boot((p) => { bar.style.width = `${Math.round(p * 100)}%`; });
    clearInterval(lt);
    load.classList.add('done');
    setTimeout(() => load.remove(), 900);
  } catch (e) {
    console.error(e);
    fail('Something went wrong while opening the Gate: ' + (e && e.message ? e.message : e));
  }
})();
