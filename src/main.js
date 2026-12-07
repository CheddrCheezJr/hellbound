// Entry point: loading screen, boot, and a friendly error panel if WebGL is unavailable.
import { Game } from './game/game.js';

const root = document.getElementById('app');
const canvas = document.getElementById('view');
const load = document.getElementById('loading');
const bar = load.querySelector('.bar i');
const txt = load.querySelector('.ltxt');
// small on-screen banner for unexpected errors, so a black screen never goes unexplained
const banner = document.createElement('div');
banner.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:60;max-width:min(560px,90vw);padding:8px 12px;background:rgba(40,0,0,.88);border:1px solid #a33;color:#f3d6c8;font:13px/1.35 Georgia,serif;display:none;pointer-events:auto';
document.body.appendChild(banner);
let shown = 0;
window.__hbError = (msg) => { if (shown++ > 4) return; banner.style.display = 'block'; banner.textContent = 'HELLBOUND: ' + msg; clearTimeout(banner._t); banner._t = setTimeout(() => { banner.style.display = 'none'; }, 12000); };
window.addEventListener('error', (e) => window.__hbError((e.message || 'Unknown error') + (e.filename ? '' : '')));
window.addEventListener('unhandledrejection', (e) => window.__hbError(String(e.reason && e.reason.message || e.reason)));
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
