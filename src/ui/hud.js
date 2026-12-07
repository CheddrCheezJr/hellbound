// In-game HUD (DOM overlay): vitals, weapon/ammo, wrath meter, boss bar, crosshair, hitmarkers,
// damage direction, notifications, prompts, area titles, pickup cards, lore panel, cinematic bars.
import * as THREE from 'three';
import { RELICS } from '../game/pickups.js';
import { WEAPON_ORDER } from '../game/weapons.js';

const el = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; if (parent) parent.appendChild(e); return e; };
const SLOT_NAMES = { hellbreaker: 'HELLBREAKER', soulreaver: 'SOULREAVER', judgement: 'JUDGEMENT', abyssal: 'ABYSSAL' };

export class HUD {
  constructor(game, root) {
    this.game = game;
    const h = this.root = el('div', 'hud hidden', root);
    this.ch = el('div', 'crosshair', h, '<i class="d"></i><i class="l"></i><i class="r"></i><i class="t"></i><i class="b"></i>');
    this.hm = el('div', 'hitmarker', h, '<i></i><i></i><i></i><i></i>');
    this.dirs = el('div', 'dmgdirs', h);
    // boss
    this.boss = el('div', 'bossbar hidden', h);
    this.bossName = el('div', 'boss-name', this.boss);
    const bb = el('div', 'boss-track', this.boss);
    this.bossLag = el('div', 'boss-lag', bb); this.bossFill = el('div', 'boss-fill', bb);
    el('i', 'boss-mark', bb).style.left = '66%'; el('i', 'boss-mark', bb).style.left = '33%';
    this.bossPhaseEl = el('div', 'boss-phase', this.boss);
    // feed & prompt
    this.notes = el('div', 'notes', h);
    this.prompt = el('div', 'prompt hidden', h);
    this.objective = el('div', 'objective', h);
    this.marks = el('div', 'marks', h); this.markEls = []; this._mv = new THREE.Vector3();
    // vitals
    const v = el('div', 'vitals', h);
    this.hpNum = el('div', 'hp-num', v, '100');
    const hb = el('div', 'hp-track', v); this.hpLag = el('div', 'hp-lag', hb); this.hpFill = el('div', 'hp-fill', hb);
    this.dash = el('div', 'dash', v);
    this.dashPips = [el('i', '', this.dash), el('i', '', this.dash), el('i', '', this.dash)];
    this.relics = el('div', 'relics', v);
    // weapon
    const w = el('div', 'weaponbox', h);
    this.wSlots = el('div', 'wslots', w);
    this.slotEls = {};
    WEAPON_ORDER.forEach((id, i) => { this.slotEls[id] = el('span', 'slot', this.wSlots, `${i + 1}`); });
    this.wName = el('div', 'wname', w);
    const am = el('div', 'ammo', w);
    this.wMag = el('span', 'mag', am); this.wRes = el('span', 'res', am);
    this.wUnit = el('div', 'unit', w);
    const sp = this.special = el('div', 'special hidden', w);
    this.spLabel = el('span', 'sp-label', sp); const st = el('div', 'sp-track', sp); this.spFill = el('div', 'sp-fill', st);
    // wrath meter
    const m = this.meter = el('div', 'meter', h);
    el('div', 'meter-label', m, 'WRATH');
    const mt = el('div', 'meter-track', m); this.meterFill = el('div', 'meter-fill', mt);
    // overlays outside the hidden HUD
    this.titles = el('div', 'titles', root);
    this.cardEl = el('div', 'card hidden', root);
    this.loreEl = el('div', 'lore hidden', root);
    this.bars = el('div', 'cinebars', root, '<i class="top"></i><i class="bot"></i>');
    this.fadeEl = el('div', 'cinefade', root);
    this.subs = el('div', 'subs', root);
    this.skip = el('div', 'skiphint', root, 'SPACE · SKIP');
    this.fps = el('div', 'fps hidden', root);
    this.flash = el('div', 'screenflash', root);
    this.dmgVig = el('div', 'dmgvig', root); // damage feedback when post-processing is off
    this.bloodEl = el('div', 'screenblood', root);
    this.splats = this.makeSplats(7);
    this.fpsAcc = 0; this.fpsN = 0;
    this.hpShown = 100; this.hpLagV = 100; this.bossLagV = 1;
    this.hmT = 0; this.cardT = 0; this.promptText = null;
  }
  reset() {
    this.notes.innerHTML = ''; this.dirs.innerHTML = ''; this.hpLagV = 100; this.bossLagV = 1;
    this.hideCard(); this.hideLore(); this.setPrompt(null); this.updateRelics(); this.bloodEl.innerHTML = '';
    this.boss.classList.add('hidden'); this.titles.innerHTML = ''; this._c = {};
  }
  show(on) { this.root.classList.toggle('hidden', !on); }
  setFps(on) { this.fps.classList.toggle('hidden', !on); }
  fpsTick(dt) { this.fpsAcc += dt; this.fpsN++; if (this.fpsAcc > 0.5) { this.fps.textContent = `${Math.round(this.fpsN / this.fpsAcc)} FPS · ${Math.round((this.game.pixelRatio || 1) / Math.min(devicePixelRatio || 1, 2) * 100)}% RES`; this.fpsAcc = 0; this.fpsN = 0; } }
  cinematicBars(on, scope = false) { this.bars.classList.toggle('on', on); this.bars.classList.toggle('scope', on && scope); }
  skipHint(on) { this.skip.classList.toggle('on', on); }
  fade(v, time = 0) { this.fadeEl.style.transition = time ? `opacity ${time}s` : 'none'; this.fadeEl.style.opacity = v; }
  subtitle(text, dur = 3) {
    this.clearSubtitles();
    const s = el('div', 'subline', this.subs, text);
    this._subT = setTimeout(() => s.classList.add('out'), dur * 1000);
  }
  clearSubtitles() { clearTimeout(this._subT); this.subs.innerHTML = ''; }
  megaTitle(text, sub, dur = 3) {
    const t = el('div', 'mega', this.titles, `<h1>${text}</h1><div class="rule"></div><h2>${sub}</h2>`);
    setTimeout(() => t.classList.add('out'), dur * 1000);
    setTimeout(() => t.remove(), dur * 1000 + 1500);
  }

  notify(text, color = 'white', small = false) {
    const n = el('div', `note ${color} ${small ? 'small' : ''}`, this.notes, text);
    while (this.notes.children.length > 5) this.notes.removeChild(this.notes.firstChild);
    setTimeout(() => n.classList.add('out'), small ? 1600 : 3000);
    setTimeout(() => n.remove(), small ? 2200 : 3700);
  }
  hitmarker(killed, head) {
    this.hm.className = `hitmarker on ${killed ? 'kill' : ''} ${head ? 'head' : ''}`;
    this.hmT = killed ? 0.28 : 0.12;
  }
  damage(dmg, angle) {
    if (angle === null || angle === undefined) return;
    const p = this.game.player;
    const rot = p.yaw + Math.PI - angle;
    const d = el('div', 'dmgdir', this.dirs);
    d.style.transform = `rotate(${rot}rad)`;
    d.style.opacity = Math.min(1, 0.4 + dmg / 25);
    setTimeout(() => d.remove(), 900);
  }
  // draw irregular blood splats once (blob + spikes + satellite drops + runs), reused as images
  makeSplats(n) {
    const out = [];
    const rnd = Math.random.bind(Math);
    for (let s = 0; s < n; s++) {
      const W = 256, c = document.createElement('canvas'); c.width = W; c.height = W * 1.5;
      const x = c.getContext('2d'), cx = W / 2, cy = W / 2, R = W * (0.16 + rnd() * 0.08);
      const blob = (col, grow) => {
        x.fillStyle = col; x.beginPath();
        for (let i = 0; i < 10; i++) { const a = rnd() * Math.PI * 2, d = rnd() * R * 0.7; x.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, R * (0.45 + rnd() * 0.5) + grow, 0, Math.PI * 2); }
        x.fill();
      };
      x.save();
      blob('rgba(45,0,0,0.95)', 3); blob('rgba(98,0,0,0.96)', 0);
      // spikes thrown outward from the impact
      for (let i = 0; i < 14; i++) {
        const a = rnd() * Math.PI * 2, l = R * (1.2 + rnd() * 1.6), w = 2 + rnd() * 7;
        x.fillStyle = 'rgba(85,0,0,0.95)'; x.beginPath();
        x.moveTo(cx + Math.cos(a + 0.12) * R * 0.8, cy + Math.sin(a + 0.12) * R * 0.8); x.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); x.lineTo(cx + Math.cos(a - 0.12) * R * 0.8, cy + Math.sin(a - 0.12) * R * 0.8); x.fill();
        x.beginPath(); x.arc(cx + Math.cos(a) * l, cy + Math.sin(a) * l, w * 0.6, 0, Math.PI * 2); x.fill();
      }
      // satellite droplets
      for (let i = 0; i < 26; i++) { const a = rnd() * Math.PI * 2, d = R * (1.3 + rnd() * 2.4); x.fillStyle = `rgba(${70 + rnd() * 40},0,0,0.9)`; x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1 + rnd() * 5, 0, Math.PI * 2); x.fill(); }
      // runs down the lens
      for (let i = 0; i < 2 + Math.floor(rnd() * 3); i++) {
        const dx = cx + (rnd() - 0.5) * R * 1.4, w = 4 + rnd() * 8, len = R * (1.2 + rnd() * 3);
        const gr = x.createLinearGradient(0, cy, 0, cy + len); gr.addColorStop(0, 'rgba(92,0,0,0.95)'); gr.addColorStop(1, 'rgba(70,0,0,0.85)');
        x.fillStyle = gr; x.fillRect(dx - w / 2, cy, w, len); x.beginPath(); x.arc(dx, cy + len, w * 0.75, 0, Math.PI * 2); x.fill();
      }
      // a wet highlight
      x.strokeStyle = 'rgba(255,190,170,0.18)'; x.lineWidth = 3; x.beginPath(); x.arc(cx - R * 0.2, cy - R * 0.25, R * 0.55, Math.PI * 1.1, Math.PI * 1.55); x.stroke();
      x.restore();
      out.push(c.toDataURL('image/png'));
    }
    return out;
  }
  // blood spattered across the lens: splats that land, then run down and fade
  bloodSplatter(intensity = 1) {
    if (intensity <= 0) return;
    const n = Math.round(2 + intensity * 4);
    for (let i = 0; i < n; i++) {
      const b = el('div', 'blot', this.bloodEl);
      const size = (140 + Math.random() * 260) * (0.7 + intensity * 0.35);
      // biased toward the edges of the view so the centre stays readable
      const ang = Math.random() * Math.PI * 2, rad = 18 + Math.random() * 32;
      const cx = 50 + Math.cos(ang) * rad * 1.2, cy = 46 + Math.sin(ang) * rad;
      b.style.cssText = `left:${cx}%;top:${cy}%;width:${size}px;height:${size * 1.5}px;background-image:url(${this.splats[Math.floor(Math.random() * this.splats.length)]});--rot:${(Math.random() - 0.5) * 50}deg;--drip:${20 + Math.random() * 60}px;animation-duration:${2.6 + Math.random() * 2}s;animation-delay:${Math.random() * 0.06}s`;
      setTimeout(() => b.remove(), 5200);
    }
    while (this.bloodEl.children.length > 40) this.bloodEl.removeChild(this.bloodEl.firstChild);
  }
  healPulse() { this.root.classList.remove('heal'); void this.root.offsetWidth; this.root.classList.add('heal'); }
  dashFlash() { this.dash.classList.remove('used'); void this.dash.offsetWidth; this.dash.classList.add('used'); }
  weaponChanged(w) {
    this.wName.textContent = w.name;
    for (const id in this.slotEls) this.slotEls[id].classList.toggle('cur', id === w.id);
    this.ch.dataset.w = w.id;
  }
  updateRelics() {
    const r = this.game.save ? this.game.save.data.relics : [];
    this.relics.innerHTML = '';
    for (const id of Object.keys(RELICS)) { const d = el('i', r.includes(id) ? 'has' : '', this.relics); d.title = RELICS[id].name; d.dataset.r = id; }
  }
  setPrompt(text) {
    if (text === this.promptText) return;
    this.promptText = text;
    this.prompt.classList.toggle('hidden', !text);
    if (text) this.prompt.textContent = text;
  }
  areaTitle(text, sub = '', dur = 4.2, big = false) {
    for (const old of this.titles.querySelectorAll('.area:not(.boss):not(.phase)')) { old.classList.add('out'); setTimeout(() => old.remove(), 600); }
    const t = el('div', `area ${big ? 'big' : ''}`, this.titles, `<div class="rule"></div><h1>${text}</h1>${sub ? `<h2>${sub}</h2>` : ''}<div class="rule"></div>`);
    setTimeout(() => t.classList.add('out'), dur * 1000);
    setTimeout(() => t.remove(), dur * 1000 + 1500);
  }
  clearTitles() { this.titles.innerHTML = ''; }
  bossTitle(name, title) {
    const t = el('div', 'area boss', this.titles, `<h1>${name}</h1><h2>${title}</h2>`);
    setTimeout(() => t.classList.add('out'), 3200);
    setTimeout(() => t.remove(), 4800);
  }
  bossPhase(n) {
    const names = { 2: 'IT RAGES', 3: 'IT UNCHAINS ITS FLAME' };
    const t = el('div', 'area phase', this.titles, `<h2>${n === 2 ? 'II' : 'III'}</h2><h1>${names[n] || ''}</h1>`);
    this.flash.classList.remove('go'); void this.flash.offsetWidth; this.flash.classList.add('go');
    setTimeout(() => t.classList.add('out'), 2200);
    setTimeout(() => t.remove(), 3600);
  }
  card(title, desc, kicker, extra = '') {
    this.cardEl.innerHTML = `<div class="kicker">${kicker}</div><h1>${title}</h1><p>${desc}</p>${extra ? `<p class="extra">${extra}</p>` : ''}`;
    this.cardEl.classList.remove('hidden', 'out');
    this.cardT = 5.5;
  }
  hideCard() { this.cardEl.classList.add('hidden'); this.cardT = 0; }
  showLore(title, text) {
    this.loreEl.innerHTML = `<div class="lore-inner"><div class="kicker">INSCRIPTION</div><h1>${title}</h1><p>${text}</p><div class="hint">[E] / CLICK TO CLOSE</div></div>`;
    this.loreEl.classList.remove('hidden');
  }
  hideLore() { this.loreEl.classList.add('hidden'); }

  // write DOM only when a value actually changes (style writes are costly on weak CPUs)
  _set(key, el, prop, val) { const c = this._c || (this._c = {}); if (c[key] === val) return; c[key] = val; if (prop === 'text') el.textContent = val; else if (prop === 'class') el.className = val; else el.style[prop] = val; }
  _tog(key, el, cls, on) { const c = this._c || (this._c = {}); const k = key + cls; if (c[k] === on) return; c[k] = on; el.classList.toggle(cls, on); }
  update(dt) {
    const g = this.game, p = g.player;
    // health
    const hp = Math.max(0, p.health);
    this.hpShown += (hp - this.hpShown) * Math.min(1, dt * 12);
    this.hpLagV = hp > this.hpLagV ? hp : this.hpLagV + (hp - this.hpLagV) * Math.min(1, dt * 2.2);
    const hpMax = p.maxHealth;
    this._set('hpn', this.hpNum, 'text', String(Math.ceil(hp)));
    this._set('hpf', this.hpFill, 'width', `${Math.min(150, (this.hpShown / hpMax) * 100).toFixed(1)}%`);
    this._set('hpl', this.hpLag, 'width', `${Math.min(150, (this.hpLagV / hpMax) * 100).toFixed(1)}%`);
    this._tog('root', this.root, 'lowhp', hp < 30);
    for (let i = 0; i < 3; i++) this._set('dp' + i, this.dashPips[i], 'class', i < p.dashCharges ? 'full' : (i === p.dashCharges ? 'charging' : ''));
    const kk = p.dashRecharge.toFixed(2), pip = this.dashPips[Math.min(2, p.dashCharges)];
    if (this._c.dk !== kk + p.dashCharges) { this._c.dk = kk + p.dashCharges; pip.style.setProperty('--k', kk); }
    // weapon
    const w = g.weapons.current;
    if (w) {
      const info = w.hudInfo();
      let mag, res = '';
      if (info.mag !== null && info.mag !== undefined) { mag = String(info.mag); res = info.reserve !== null ? ` / ${info.reserve}` : ''; }
      else if (info.reserve !== null && info.reserve !== undefined) mag = String(info.reserve);
      else mag = '∞';
      this._set('wm', this.wMag, 'text', mag); this._set('wr', this.wRes, 'text', res);
      this._set('wu', this.wUnit, 'text', info.unit || '');
      this._tog('wm', this.wMag, 'low', info.mag !== null && info.mag !== undefined && !!info.magSize && info.mag <= Math.ceil(info.magSize / 4));
      if (info.special) {
        this._tog('sp', this.special, 'hidden', false);
        this._set('spl', this.spLabel, 'text', info.special.label);
        this._set('spf', this.spFill, 'width', `${Math.round(info.special.value * 100)}%`);
        this._tog('sp', this.special, 'full', !!info.special.full);
        this._tog('sp', this.special, 'danger', !!info.special.danger);
      } else this._tog('sp', this.special, 'hidden', true);
      for (const id in this.slotEls) this._tog('slot' + id, this.slotEls[id], 'owned', p.owned.has(id));
    }
    // meter
    this._set('mf', this.meterFill, 'width', `${Math.round(p.meter)}%`);
    this._tog('meter', this.meter, 'ready', p.meter >= 100);
    // crosshair state
    this._tog('ch', this.ch, 'exec', !!g.abilities.target || !!(g.boss && g.boss.canFinish && g.boss.canFinish()));
    this._tog('ch', this.ch, 'zoom', p.zoom > 0.5);
    // hitmarker
    if (this.hmT > 0) { this.hmT -= dt; if (this.hmT <= 0) this.hm.className = 'hitmarker'; }
    // boss
    const b = g.boss;
    if (b && b.barVisible && b.alive) {
      this._tog('boss', this.boss, 'hidden', false);
      const f = Math.max(0, b.hp / b.maxHp);
      this.bossLagV = f > this.bossLagV ? f : this.bossLagV + (f - this.bossLagV) * Math.min(1, dt * 1.8);
      this._set('bf', this.bossFill, 'width', `${(f * 100).toFixed(1)}%`); this._set('bl', this.bossLag, 'width', `${(this.bossLagV * 100).toFixed(1)}%`);
      this._set('bn', this.bossName, 'text', b.name);
      this._set('bp', this.bossPhaseEl, 'text', ['', 'I', 'II', 'III'][b.phase] || '');
      this._tog('boss', this.boss, 'stagger', b.mode === 'stagger');
      if (this._c.bph !== b.phase) { this._c.bph = b.phase; this.boss.dataset.phase = b.phase; }
    } else this._tog('boss', this.boss, 'hidden', true);
    // objective
    const z = g.level.currentZone, L = g.level, enc = L.activeEncounter();
    const zoneObj = { causeway: 'Cross the causeway', vigil: 'Break the siege of the fortress', chapel: 'Claim what lies on the altar', crypt: 'A forgotten crypt', ossuary: 'A hidden ossuary', burning: 'Descend the Burning Way', pit: 'Survive the Pit of Chains', threshold: 'Face what waits beyond', arena: g.boss && g.boss.alive ? 'Slay the Gatekeeper' : 'The Gate stands open' }[z && z.id] || '';
    let obj = zoneObj;
    if (enc) { const n = (enc.alive || 0) + enc.pending.length; obj = n > 0 ? `Slay the damned — ${n} ${n === 1 ? 'remains' : 'remain'}` : 'Slay the damned'; }
    else if (L.guide) obj = L.guide.text;
    if (this.objective.textContent !== obj) this.objective.textContent = obj;
    this.updateMarkers(enc, L);
    // damage vignette fallback (the post shader normally draws this)
    const post = g.post, vig = post && !post.enabled ? Math.min(1, post.u.uDamage.value * 0.9 + post.u.uLow.value * 0.45) : 0;
    if (Math.abs(vig - (this._vig || 0)) > 0.01) { this._vig = vig; this.dmgVig.style.opacity = vig.toFixed(2); }
    // card timer
    if (this.cardT > 0) { this.cardT -= dt; if (this.cardT <= 0.6 && !this.cardEl.classList.contains('out')) this.cardEl.classList.add('out'); if (this.cardT <= 0) this.hideCard(); }
  }
  // screen markers: remaining enemies when a fight stalls, and the way out once it opens
  updateMarkers(enc, L) {
    const list = this._mk || (this._mk = []); list.length = 0;
    if (enc && enc.pending.length === 0 && enc.alive > 0) {
      const idle = enc.t - (enc.progT || 0);
      if (idle > 8 || (enc.alive <= 2 && idle > 4)) for (const en of enc.spawned) if (en.alive && en.state !== 'spawn') list.push(en.position.x, en.position.y + en.height * 0.6, en.position.z, 0);
    } else if (!enc && L.guide && L.guide.t > 1.5) list.push(L.guide.pos.x, L.guide.pos.y, L.guide.pos.z, 1);
    const n = list.length / 4, cam = this.game.camera, v = this._mv, W = innerWidth, H = innerHeight;
    while (this.markEls.length < n) { const m = el('div', 'mk', this.marks, '<b></b><i></i>'); m._i = m.lastChild; this.markEls.push(m); }
    for (let k = 0; k < this.markEls.length; k++) {
      const m = this.markEls[k];
      if (k >= n) { if (m._on) { m._on = false; m.style.display = 'none'; } continue; }
      if (!m._on) { m._on = true; m.style.display = ''; }
      v.set(list[k * 4], list[k * 4 + 1], list[k * 4 + 2]).applyMatrix4(cam.matrixWorldInverse);
      const mx = 0.9, my = 0.84;
      let x, y, edge, ang;
      if (v.z < -0.1) {
        // in front: project; clamp to the screen edge if outside it
        v.applyMatrix4(cam.projectionMatrix); x = v.x; y = v.y;
        edge = Math.abs(x) > mx || Math.abs(y) > my;
        if (edge) { const s = Math.max(Math.abs(x) / mx, Math.abs(y) / my); x /= s; y /= s; }
        ang = Math.atan2(x, y);
      } else {
        // behind: radar placement on a ring (left/right on the sides, straight behind at the bottom)
        ang = Math.atan2(v.x, -v.z); edge = true;
        x = Math.sin(ang) * 0.86; y = Math.cos(ang) * 0.58;
      }
      const px = (x * 0.5 + 0.5) * W, py = (-y * 0.5 + 0.5) * H;
      m.style.transform = `translate(${px.toFixed(0)}px,${py.toFixed(0)}px)`;
      const cls = `mk ${list[k * 4 + 3] ? 'way' : 'foe'}${edge ? ' edge' : ''}`;
      if (m.className !== cls) m.className = cls;
      if (edge) m._i.style.transform = `rotate(${ang.toFixed(2)}rad)`;
    }
  }
}
