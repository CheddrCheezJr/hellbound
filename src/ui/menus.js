// Menus: main, difficulty, layers, relics, settings, controls, credits, pause, death and victory.
import { RELICS } from '../game/pickups.js';
import { LAYERS } from '../levels/registry.js';
import { GFX_PRESET_ORDER, GFX_PRESET_INFO, GFX_KEYS } from '../core/settings.js';
import { VERSION } from '../version.js';

const DIFFS = [
  { id: 'mortal', name: 'MORTAL', desc: 'For those who wish to witness Hell. Enemies hit softer and attack less often.' },
  { id: 'damned', name: 'DAMNED', desc: 'The intended descent. Fast, punishing, fair.' },
  { id: 'hellbound', name: 'HELLBOUND', desc: 'Relentless. Enemies are tougher, faster and strike harder. No mercy.' },
];
const DEATH_LINES = [
  'The Gate does not remember those who fall before it.',
  'Your blood joins the river. Rise, and spill theirs instead.',
  'Even the damned are given a second sentence.',
  'Hell is patient. Be faster.',
  'The Wardens fell here too. They did not get back up.',
];
const fmtTime = (s) => { s = Math.floor(s || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export class Menus {
  constructor(game, root) {
    this.game = game;
    this.el = document.createElement('div'); this.el.className = 'menu hidden'; root.appendChild(this.el);
    this.stack = [];
  }
  get audio() { return this.game.audio; }
  hideAll() { this.el.classList.add('hidden'); this.el.innerHTML = ''; this.stack = []; }
  render(html, cls = '') {
    this.el.className = `menu ${cls}`;
    this.el.innerHTML = html;
    this.el.querySelectorAll('[data-act]').forEach((b) => {
      b.addEventListener('mouseenter', () => this.audio.ready && this.audio.play('uiHover', { ui: true, throttle: 0.04 }));
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.game.initAudio();
        const act = b.dataset.act;
        this.audio.play(act === 'back' ? 'uiBack' : 'uiClick', { ui: true });
        this.action(act, b.dataset.arg);
      });
    });
  }
  push(screen) { this.stack.push(this.current); this.current = screen; this[screen](); }
  back() { const s = this.stack.pop() || (this.inGame() ? 'showPause' : 'showMain'); this.current = s; this[s](); }
  inGame() { return ['paused', 'dead'].includes(this.game.state); }
  action(act, arg) {
    const g = this.game;
    switch (act) {
      case 'continue': g.continueGame(); break;
      case 'new': this.push('showDifficulty'); break;
      case 'diff': g.newGame(arg); break;
      case 'layers': this.push('showLayers'); break;
      case 'relics': this.push('showRelics'); break;
      case 'settings': this.push('showSettings'); break;
      case 'controls': this.push('showControls'); break;
      case 'credits': this.push('showCredits'); break;
      case 'back': this.back(); break;
      case 'resume': g.resume(); break;
      case 'restart': g.restartCheckpoint(); break;
      case 'quit': g.quitToMenu(); break;
      case 'again': g.newGame(g.settings.get('difficulty')); break;
      case 'reset': g.settings.reset(); this.showSettings(); break;
    }
  }
  // ---------------------------------------------------------------- screens
  showMain() {
    this.current = 'showMain'; this.stack = [];
    const cp = this.game.save.data.checkpoint;
    const done = this.game.save.data.completed;
    this.game.music && this.game.music.started && this.game.music.setState('menu');
    this.render(`
      <div class="main-wrap">
        <div class="logo"><div class="logo-sub">A DESCENT IN SEVEN LAYERS</div><h1>HELLBOUND</h1><div class="logo-rule"></div></div>
        <nav class="btns">
          ${cp ? `<button data-act="continue">CONTINUE<small>${(cp.id || 'start').toUpperCase()} — ${fmtTime(cp.stats && cp.stats.time)}</small></button>` : ''}
          <button data-act="new">NEW DESCENT</button>
          <button data-act="layers">THE SEVEN LAYERS</button>
          <button data-act="relics">RELICS</button>
          <button data-act="settings">SETTINGS</button>
          <button data-act="controls">CONTROLS</button>
          <button data-act="credits">CREDITS</button>
        </nav>
        <div class="foot">${done ? 'THE GATE HAS FALLEN · ' : ''}CLICK TO BEGIN · HEADPHONES RECOMMENDED · v${VERSION}${this.game.gfxDetected ? `<br>GRAPHICS SET TO ${({ potato: 'POTATO', verylow: 'VERY LOW', low: 'LOW', medium: 'MEDIUM', high: 'HIGH', ultra: 'ULTRA' })[this.game.gfxDetected.preset]} FOR THIS DEVICE — CHANGE IN SETTINGS` : ''}</div>
      </div>`, 'main');
  }
  showDifficulty() {
    this.render(`
      <div class="panel">
        <h2>CHOOSE YOUR SENTENCE</h2>
        <div class="diffs">${DIFFS.map((d) => `<button class="diff ${d.id === this.game.settings.get('difficulty') ? 'sel' : ''}" data-act="diff" data-arg="${d.id}"><b>${d.name}</b><span>${d.desc}</span></button>`).join('')}</div>
        <button class="back" data-act="back">BACK</button>
      </div>`);
  }
  showLayers() {
    const unlocked = this.game.save.data.unlocked;
    this.render(`
      <div class="panel wide">
        <h2>THE SEVEN LAYERS</h2>
        <div class="layers">${LAYERS.map((l) => {
          const open = l.def && unlocked.includes(l.id);
          return `<div class="layer ${open ? 'open' : 'locked'}"><div class="num">${l.num}</div><div><b>${l.name}</b><span>${open ? l.desc : (unlocked.includes(l.id) ? 'The way is open — this layer is still being forged.' : 'Sealed.')}</span>${open ? `<em>Guardian: ${l.boss}${this.game.save.data.bestTimes[l.id] ? ` · Best ${fmtTime(this.game.save.data.bestTimes[l.id])}` : ''}</em>` : ''}</div></div>`;
        }).join('')}</div>
        <button class="back" data-act="back">BACK</button>
      </div>`);
  }
  showRelics() {
    const have = this.game.save.data.relics;
    this.render(`
      <div class="panel">
        <h2>DEMONIC RELICS</h2>
        <p class="note">Hidden across the layers. Once claimed, a relic's power stays with you in every descent.</p>
        <div class="relic-list">${Object.entries(RELICS).map(([id, r]) => have.includes(id)
          ? `<div class="relic has" style="--c:#${r.color.toString(16).padStart(6, '0')}"><b>${r.name}</b><span>${r.desc}</span><em>${r.lore}</em></div>`
          : `<div class="relic"><b>UNKNOWN RELIC</b><span>Somewhere within THE GATE.</span></div>`).join('')}</div>
        <button class="back" data-act="back">BACK</button>
      </div>`);
  }
  showSettings(tab) {
    const s = this.game.settings;
    tab = this.settingsTab = tab || this.settingsTab || 'graphics';
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const fmtPct = (v) => Math.round(v * 100) + '%';
    const FMT = { fov: (v) => `${v}°`, sensitivity: (v) => (+v).toFixed(2), renderScale: (v) => `${Math.round(Math.min(v, dpr) / dpr * 100)}%` };
    const slider = (k, label, min, max, step) => `<label class="row"><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${s.get(k)}"><output>${(FMT[k] || fmtPct)(s.get(k))}</output></label>`;
    const toggle = (k, label, note = '') => `<label class="row"><span>${label}${note ? `<small>${note}</small>` : ''}</span><button class="tog ${s.get(k) ? 'on' : ''}" data-tog="${k}">${s.get(k) ? 'ON' : 'OFF'}</button></label>`;
    const choice = (k, label, opts, note = '') => `<div class="row wide"><span>${label}${note ? `<small>${note}</small>` : ''}</span><div class="choice">${opts.map(([v, n]) => `<button class="${String(s.get(k)) === String(v) ? 'on' : ''}" data-ch="${k}" data-v="${v}">${n}</button>`).join('')}</div></div>`;
    const preset = s.get('graphicsPreset');
    const tabs = [['graphics', 'GRAPHICS'], ['audio', 'AUDIO'], ['gameplay', 'GAMEPLAY'], ['controls', 'CONTROLS']];
    let body = '';
    if (tab === 'graphics') {
      body = `
        <div class="presets">${GFX_PRESET_ORDER.map((p) => `<button class="${preset === p ? 'on' : ''}" data-preset="${p}">${{ potato: 'POTATO', verylow: 'VERY LOW', low: 'LOW', medium: 'MEDIUM', high: 'HIGH', ultra: 'ULTRA' }[p]}</button>`).join('')}</div>
        <p class="preset-info">${preset === 'custom' ? 'CUSTOM — you have changed individual options below.' : GFX_PRESET_INFO[preset] || ''}</p>
        <div class="cols"><div>
          ${slider('renderScale', 'Render Resolution', 0.3, Math.max(1, dpr), 0.05)}
          ${toggle('dynamicRes', 'Dynamic Resolution', 'Lowers resolution automatically to keep the frame rate up')}
          ${choice('shadows', 'Shadows', [['off', 'OFF'], ['low', 'LOW'], ['high', 'HIGH'], ['ultra', 'ULTRA']])}
          ${choice('lights', 'Dynamic Lights', [[2, '2'], [4, '4'], [6, '6'], [8, '8'], [12, '12']], 'Changing this briefly recompiles shaders')}
          ${choice('particles', 'Particles', [['low', 'LOW'], ['medium', 'MEDIUM'], ['high', 'HIGH']])}
          ${choice('materials', 'Material Detail', [['low', 'LOW'], ['high', 'HIGH']], 'Low removes surface relief and reflections')}
          ${choice('aniso', 'Texture Filtering', [[1, 'OFF'], [2, '2×'], [4, '4×'], [8, '8×'], [16, '16×']])}
        </div><div>
          ${slider('brightness', 'Brightness', 0.5, 2, 0.05)}
          ${toggle('post', 'Post-Processing', 'Off is fastest; disables bloom, AA and impact frames')}
          ${toggle('bloom', 'Bloom')}
          ${choice('aa', 'Anti-Aliasing', [['off', 'OFF'], ['fxaa', 'FXAA']])}
          ${toggle('filmFx', 'Film Grain & Aberration')}
          ${toggle('impactFrames', 'Impact Frames', 'Full-screen flashes on the heaviest hits')}
          ${choice('fpsLimit', 'FPS Limit', [[0, 'OFF'], [144, '144'], [60, '60'], [30, '30']])}
          ${slider('fov', 'Field of View', 80, 120, 1)}
          ${toggle('showFps', 'Show FPS')}
        </div></div>`;
    } else if (tab === 'audio') {
      body = `<div class="single">${slider('master', 'Master Volume', 0, 1, 0.01)}${slider('music', 'Music', 0, 1, 0.01)}${slider('sfx', 'Effects', 0, 1, 0.01)}</div>`;
    } else if (tab === 'gameplay') {
      body = `<div class="single">${choice('difficulty', 'Difficulty', [['mortal', 'MORTAL'], ['damned', 'DAMNED'], ['hellbound', 'HELLBOUND']])}${choice('gore', 'Gore', [['reduced', 'REDUCED'], ['full', 'FULL']], 'Full: dismemberment, fountains and blood on the screen')}${slider('shake', 'Screen Shake', 0, 1.5, 0.05)}</div>`;
    } else {
      body = `<div class="single">${slider('sensitivity', 'Mouse Sensitivity', 0.2, 3, 0.05)}${toggle('invertY', 'Invert Y')}</div>`;
    }
    this.render(`
      <div class="panel settings">
        <h2>SETTINGS</h2>
        <div class="tabs">${tabs.map(([id, n]) => `<button class="${tab === id ? 'on' : ''}" data-tab="${id}">${n}</button>`).join('')}</div>
        ${body}
        <div class="row-btns"><button class="back" data-act="reset">RESET DEFAULTS</button><button class="back" data-act="back">BACK</button></div>
      </div>`);
    const custom = (k) => { if (GFX_KEYS.includes(k) && s.get('graphicsPreset') !== 'custom') s.set('graphicsPreset', 'custom'); };
    this.el.querySelectorAll('input[type=range]').forEach((r) => {
      r.addEventListener('input', () => { const k = r.dataset.k, v = parseFloat(r.value); r.nextElementSibling.textContent = (FMT[k] || fmtPct)(v); if (k !== 'renderScale') s.set(k, v); });
      // resolution is applied on release so dragging the slider stays smooth
      r.addEventListener('change', () => { const k = r.dataset.k; if (k === 'renderScale') { s.set(k, parseFloat(r.value)); custom(k); this.showSettings(); } });
    });
    const click = (sel, fn) => this.el.querySelectorAll(sel).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this.audio.play('uiClick', { ui: true }); fn(b); this.showSettings(); }));
    click('[data-tog]', (b) => { const k = b.dataset.tog; s.set(k, !s.get(k)); custom(k); });
    click('[data-ch]', (b) => { const k = b.dataset.ch, raw = b.dataset.v; const v = /^\d+$/.test(raw) ? +raw : raw; s.set(k, v); custom(k); });
    click('[data-preset]', (b) => s.applyPreset(b.dataset.preset));
    click('[data-tab]', (b) => { this.settingsTab = b.dataset.tab; });
  }
  showControls() {
    const rows = [['W A S D', 'Move'], ['MOUSE', 'Look'], ['SPACE', 'Jump · Wall jump (3 in the air)'], ['SHIFT / Q', 'Dash — 3 stamina, brief invulnerability'], ['C (ground)', 'Slide — keeps your speed'], ['C (air)', 'Ground slam — damages on impact'], ['DASH → JUMP', 'Dash-jump: a huge horizontal leap'], ['SLIDE → JUMP', 'Slide-jump: carry your momentum'], ['SLAM → JUMP', 'Slam bounce: jump on landing to launch high'], ['LMB', 'Fire / Slash'], ['RMB', 'Alt-fire (double blast · cleave · aim · charge)'], ['R', 'Reload / Vent heat'], ['1 – 4 / WHEEL', 'Switch weapon'], ['F', 'Execute staggered enemy (heals) / Quick melee'], ['G', 'Unleash WRATH when the meter is full'], ['E', 'Read inscriptions'], ['ESC / P', 'Pause']];
    this.render(`
      <div class="panel">
        <h2>CONTROLS</h2>
        <div class="controls">${rows.map(([k, v]) => `<div><kbd>${k}</kbd><span>${v}</span></div>`).join('')}</div>
        <p class="note">Momentum is everything: chain slides, jumps, dashes and wall jumps to stay fast. Enemies flash orange when staggered — get close and press <b>F</b> to execute them for health. Damage fills your <b>WRATH</b> meter. Cracked walls hide secrets.</p>
        <button class="back" data-act="back">BACK</button>
      </div>`);
  }
  showCredits() {
    this.render(`
      <div class="panel">
        <h2>CREDITS</h2>
        <p class="note center">HELLBOUND — Layer I: The Gate<br><br>Design, code, procedural art and synthesized audio created for this build.<br>All textures, models, sound effects and music are generated at runtime — no external assets.<br><br>Built with three.js</p>
        <button class="back" data-act="back">BACK</button>
      </div>`);
  }
  showPause() {
    this.current = 'showPause'; this.stack = [];
    const g = this.game;
    this.render(`
      <div class="panel small">
        <h2>PAUSED</h2>
        <div class="pause-info">${g.layer.num ? `LAYER ${g.layer.num} — ${g.layer.name}` : ''}<br>${g.level.currentZone && g.level.currentZone.title ? g.level.currentZone.title : ''}</div>
        <nav class="btns">
          <button data-act="resume">RESUME</button>
          <button data-act="restart">RESTART FROM CHECKPOINT</button>
          <button data-act="settings">SETTINGS</button>
          <button data-act="controls">CONTROLS</button>
          <button data-act="quit">QUIT TO MENU</button>
        </nav>
        <div class="pause-stats">v${VERSION} · KILLS ${g.stats.kills} · EXECUTIONS ${g.stats.executions} · SECRETS ${g.level.secrets.size}/${g.level.totalSecrets} · ${fmtTime(g.stats.time)}</div>
      </div>`, 'dim');
  }
  showDeath() {
    this.current = 'showDeath'; this.stack = [];
    const line = DEATH_LINES[Math.floor(Math.random() * DEATH_LINES.length)];
    this.render(`
      <div class="death">
        <h1>YOU HAVE FALLEN</h1>
        <p>${line}</p>
        <nav class="btns row">
          <button data-act="restart">RISE AGAIN</button>
          <button data-act="quit">ABANDON</button>
        </nav>
      </div>`, 'blood');
  }
  showVictory(stats) {
    this.current = 'showVictory'; this.stack = [];
    const g = this.game;
    const rows = [['TIME', fmtTime(stats.time)], ['GATEKEEPER SLAIN IN', fmtTime(stats.bossTime)], ['DEMONS SLAIN', stats.kills], ['EXECUTIONS', stats.executions], ['SECRETS', `${g.level.secrets.size} / ${g.level.totalSecrets}`], ['RELICS', `${g.save.data.relics.length} / 3`], ['DEATHS', stats.deaths], ['DAMAGE DEALT', Math.round(stats.damageDealt)]];
    this.render(`
      <div class="victory">
        <div class="kicker">LAYER I CONQUERED</div>
        <h1>THE GATE STANDS OPEN</h1>
        <p>The Warden of the First Seal is dead. Beyond the Gate, the Flesh is waiting.</p>
        <div class="stats">${rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
        <div class="next"><b>LAYER II — THE FLESH</b><span>The descent continues in a future update.</span></div>
        <nav class="btns row">
          <button data-act="again">DESCEND AGAIN</button>
          <button data-act="quit">MAIN MENU</button>
        </nav>
      </div>`, 'victory-bg');
  }
}
