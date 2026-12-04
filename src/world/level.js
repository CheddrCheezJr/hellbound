// Runtime level: triggers, encounters (waves + seals), checkpoints, zones, pickups, secrets, lore.
import * as THREE from 'three';
import { LevelBuilder } from './builder.js';
import { Seal, BreakableWall, Interactable } from '../game/objects.js';
import { Pickup } from '../game/pickups.js';

const inBox = (p, b) => p.x >= b[0] && p.x <= b[3] && p.y >= b[1] && p.y <= b[4] && p.z >= b[2] && p.z <= b[5];

export class Level {
  constructor(game, def) {
    this.game = game; this.def = def;
    this.lights = game.lights; this.fx = game.fx;
    this.killY = def.killY ?? -30;
    this.triggers = []; this.encounterDefs = []; this.pickupDefs = []; this.seals = {}; this.breakableDefs = [];
    this.breakables = {}; this.interactables = []; this.checkpoints = {}; this.zones = [];
    this.collected = new Set(); this.broken = new Set(); this.completed = new Set(); this.secrets = new Set(); this.loreRead = new Set();
    this.pickups = []; this.encounters = []; this.updaters = [];
    this.totalSecrets = 0;
    this.currentZone = null; this.firedTriggers = new Set();
  }
  buildStatic(onProgress) {
    const B = this.builder = new LevelBuilder(this.game);
    this.def.build(B, this);
    this.meshes = B.build(this.game.scene);
    if (onProgress) onProgress(1);
  }
  // ---- registration API used by layer definitions ----
  trigger(box, onEnter, opts = {}) { const t = { box, onEnter, once: opts.once !== false, id: opts.id || 'trg' + this.triggers.length, inside: false }; this.triggers.push(t); return t; }
  zone(box, z) { this.zones.push({ box, ...z }); }
  pickup(type, x, y, z, opts = {}) { const id = opts.id || `${type}@${x.toFixed(1)},${z.toFixed(1)}`; this.pickupDefs.push({ type, x, y, z, opts: { ...opts, id } }); return id; }
  seal(id, x0, y0, z0, x1, y1, z1, startClosed = false) { const s = new Seal(this.game, x0, y0, z0, x1, y1, z1); s.startClosed = startClosed; this.seals[id] = s; return s; }
  breakable(id, x0, y0, z0, x1, y1, z1, opts = {}) { this.breakableDefs.push({ id, box: [x0, y0, z0, x1, y1, z1], opts }); }
  encounter(def) { this.encounterDefs.push(def); return def; }
  checkpoint(id, box, spawn) { this.checkpoints[id] = { id, box, spawn }; this.trigger(box, () => this.game.reachCheckpoint(id), { id: 'cp_' + id }); }
  lore(id, x, y, z, title, text) { this.interactables.push(new Interactable(this.game, x, y, z, { id, title, text, prompt: '[E] READ INSCRIPTION', onUse: () => this.game.showLore(id, title, text) })); }
  secret(id) { this.totalSecrets = Math.max(this.totalSecrets, 0); if (!this.secrets.has(id)) { this.secrets.add(id); this.game.onSecret(id); } }
  onUpdate(fn) { this.updaters.push(fn); }

  // ---- runtime ----
  resetDynamic(state) {
    const g = this.game;
    for (const p of this.pickups) p.dispose();
    this.pickups = [];
    this.collected = new Set(state ? state.collected : []);
    this.broken = new Set(state ? state.broken : []);
    this.completed = new Set(state ? state.completed : []);
    this.secrets = new Set(state ? state.secrets : []);
    this.firedTriggers = new Set(state ? state.fired : []);
    for (const t of this.triggers) t.inside = false;
    for (const d of this.pickupDefs) {
      if (this.collected.has(d.opts.id)) continue;
      if (d.opts.requires && !this.completed.has(d.opts.requires)) { /* spawns later */ }
      const p = new Pickup(g, d.type, d.x, d.y, d.z, d.opts);
      this.pickups.push(p);
    }
    for (const [id, s] of Object.entries(this.seals)) { s.open(true); if (s.startClosed) s.close(true); }
    for (const d of this.breakableDefs) {
      let b = this.breakables[d.id];
      if (b && !b.broken && !this.broken.has(d.id)) continue;
      if (b && b.broken && !this.broken.has(d.id)) { this.game.scene.remove(b.mesh); }
      if (!b || (b.broken && !this.broken.has(d.id))) {
        if (b) b.box.active = false;
        b = new BreakableWall(g, ...d.box, { id: d.id, hp: d.opts.hp, onBreak: d.opts.onBreak });
        this.breakables[d.id] = b;
      }
      if (this.broken.has(d.id) && !b.broken) b.break(true);
    }
    this.encounters = this.encounterDefs.map((def) => ({ def, state: this.completed.has(def.id) ? 'done' : 'idle', wave: -1, spawned: [], pending: [], t: 0 }));
    for (const e of this.encounters) if (e.state === 'done' && e.def.onRestoreDone) e.def.onRestoreDone();
    for (const e of this.encounters) if (e.state === 'done' && e.def.seals) for (const s of e.def.seals) if (this.seals[s]) this.seals[s].open(true);
    for (const e of this.encounters) if (e.state === 'done' && e.def.openSeals) for (const s of e.def.openSeals) if (this.seals[s]) this.seals[s].open(true);
    if (this.def.onReset) this.def.onReset(this, state);
    this.currentZone = null;
    g.nav.build();
  }
  snapshot() {
    return { collected: [...this.collected], broken: [...this.broken], completed: [...this.completed], secrets: [...this.secrets], fired: [...this.firedTriggers] };
  }
  startEncounter(id) {
    const e = this.encounters.find((q) => q.def.id === id);
    if (!e || e.state !== 'idle') return;
    e.state = 'active'; e.wave = -1; e.t = 0;
    for (const s of e.def.seals || []) this.seals[s] && this.seals[s].close();
    if (e.def.onStart) e.def.onStart(e);
    this.game.onEncounterStart(e);
    this.nextWave(e);
  }
  nextWave(e) {
    e.wave++;
    const w = e.def.waves[e.wave];
    if (!w) return this.completeEncounter(e);
    e.pending = w.spawns.map((s) => ({ ...s, at: e.t + (s.delay || 0) + (e.wave > 0 ? 0.8 : 0) }));
    e.threshold = w.advanceAt ?? 0;
    if (e.wave > 0) this.game.hud.notify('MORE OF THE DAMNED APPROACH', 'red', true);
  }
  completeEncounter(e) {
    e.state = 'done';
    this.completed.add(e.def.id);
    for (const s of e.def.seals || []) this.seals[s] && this.seals[s].open();
    for (const s of e.def.openSeals || []) this.seals[s] && this.seals[s].open();
    if (e.def.onComplete) e.def.onComplete(e);
    this.game.onEncounterComplete(e);
  }
  update(dt) {
    const g = this.game, p = g.player.pos;
    const probe = { x: p.x, y: p.y + 0.9, z: p.z };
    for (const t of this.triggers) {
      if (t.once && this.firedTriggers.has(t.id)) continue;
      const inside = inBox(probe, t.box);
      if (inside && !t.inside) { if (t.once) this.firedTriggers.add(t.id); t.onEnter(t); }
      t.inside = inside;
    }
    let z = null;
    for (const zn of this.zones) if (inBox(probe, zn.box)) { z = zn; break; }
    if (z && z !== this.currentZone) { this.currentZone = z; g.enterZone(z); }
    for (const e of this.encounters) {
      if (e.state !== 'active') continue;
      e.t += dt;
      for (let i = e.pending.length - 1; i >= 0; i--) {
        const s = e.pending[i];
        if (e.t >= s.at) {
          e.pending.splice(i, 1);
          const y = s.y ?? g.physics.groundAt(s.x, s.z, (s.maxY ?? 50));
          const en = g.spawnEnemy(s.type, s.x, y, s.z, { spawn: true, aware: true, encounter: e, facing: s.facing });
          e.spawned.push(en);
        }
      }
      const alive = e.spawned.filter((en) => en.alive).length;
      if (e.pending.length === 0 && alive <= e.threshold) this.nextWave(e);
    }
    for (const p2 of this.pickups) p2.update(dt);
    for (const s of Object.values(this.seals)) s.update(dt);
    for (const fn of this.updaters) fn(dt);
  }
  activeEncounter() { return this.encounters.find((e) => e.state === 'active'); }
  nearestInteractable(pos) {
    let best = null, bd = Infinity;
    for (const it of this.interactables) { const d = it.position.distanceTo(pos); if (d < it.radius && d < bd) { bd = d; best = it; } }
    return best;
  }
}
