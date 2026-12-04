// Collectibles: health, ammo, weapons, demonic relics and health orbs.
import * as THREE from 'three';
import { rand, TAU } from '../core/util.js';
import { buildJudgement, buildAbyssal } from './viewmodels.js';

export const RELICS = {
  hoof: { name: 'Hoof of the Exile', desc: 'Movement speed +12%. Dash recharges 30% faster.', color: 0xffaa40, lore: 'Torn from a demon who fled the First Layer. It never stopped running.' },
  knuckle: { name: "Executioner's Knuckle", desc: 'Melee & Soulreaver damage +40%. Executions restore +10 extra health.', color: 0xff3020, lore: 'A finger bone of the first headsman, still clenched.' },
  ember: { name: 'Ember Heart', desc: 'Wrath meter builds 45% faster.', color: 0xff6a10, lore: 'It beats only when something nearby is dying.' },
};

const DEFS = {
  health: { r: 1.2, label: '+12 VITALITY' },
  healthBig: { r: 1.3, label: '+40 VITALITY' },
  shells: { r: 1.3, label: '+8 SHELLS' },
  slugs: { r: 1.3, label: '+4 SLUGS' },
  cells: { r: 1.3, label: '+50 CELLS' },
  orb: { r: 1.0 },
};

export class Pickup {
  constructor(game, type, x, y, z, opts = {}) {
    this.game = game; this.type = type; this.id = opts.id || null;
    this.base = new THREE.Vector3(x, y, z); this.position = this.base.clone();
    this.alive = true; this.respawn = opts.respawn || 0; this.respawnT = 0;
    this.phase = rand(0, TAU); this.onPick = opts.onPick || null;
    this.vel = new THREE.Vector3(); this.age = 0;
    this.mesh = this.build(type, opts);
    this.mesh.position.copy(this.position);
    game.scene.add(this.mesh);
    if (type.startsWith('weapon') || type.startsWith('relic')) {
      this.light = game.lights.add(x, y + 1.5, z, type.startsWith('relic') ? (RELICS[opts.relic]?.color || 0xffaa40) : 0xff5020, 25, 9, 0.1);
      this.light.dynamic = true;
    }
    if (type === 'orb') { this.vel.set(rand(-3, 3), rand(4, 7), rand(-3, 3)); this.life = 12; }
    this.relic = opts.relic; this.weapon = opts.weapon;
  }
  build(type, opts) {
    const M = this.game.materials, g = new THREE.Group();
    const add = (geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
    const glow = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
    if (type === 'health' || type === 'healthBig') {
      const s = type === 'health' ? 0.22 : 0.38;
      const crys = new THREE.MeshStandardMaterial({ color: 0x400000, emissive: 0xff1a10, emissiveIntensity: 2.2, roughness: 0.2, metalness: 0.2 });
      add(new THREE.OctahedronGeometry(s, 0), crys, 0, 0.5, 0);
      add(new THREE.SphereGeometry(s * 1.7, 10, 8), glow(0xff2010), 0, 0.5, 0);
      if (type === 'healthBig') for (let i = 0; i < 4; i++) add(new THREE.BoxGeometry(0.04, 0.9, 0.04), M.gold, Math.cos(i * TAU / 4) * 0.4, 0.5, Math.sin(i * TAU / 4) * 0.4);
    } else if (type === 'shells') {
      add(new THREE.BoxGeometry(0.5, 0.18, 0.32), M.wood, 0, 0.12, 0);
      for (let i = 0; i < 4; i++) { add(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0x8a1010, roughness: 0.5 }), -0.15 + i * 0.1, 0.32, 0); add(new THREE.CylinderGeometry(0.048, 0.048, 0.06, 8), M.gold, -0.15 + i * 0.1, 0.22, 0); }
      add(new THREE.SphereGeometry(0.5, 8, 6), glow(0xff8030), 0, 0.3, 0);
    } else if (type === 'slugs') {
      for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8), M.gold, -0.12 + i * 0.12, 0.25, 0);
      add(new THREE.BoxGeometry(0.42, 0.06, 0.18), M.iron, 0, 0.08, 0);
      add(new THREE.SphereGeometry(0.45, 8, 6), glow(0xffc050), 0, 0.3, 0);
    } else if (type === 'cells') {
      add(new THREE.CylinderGeometry(0.13, 0.13, 0.42, 10), M.iron, 0, 0.3, 0);
      add(new THREE.CylinderGeometry(0.135, 0.135, 0.16, 10), new THREE.MeshBasicMaterial({ color: 0xff7a20 }), 0, 0.3, 0);
      add(new THREE.SphereGeometry(0.5, 8, 6), glow(0xff6a10), 0, 0.3, 0);
    } else if (type === 'orb') {
      add(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
      add(new THREE.SphereGeometry(0.16, 8, 6), glow(0xff2010));
    } else if (type.startsWith('weapon')) {
      const vm = opts.weapon === 'judgement' ? buildJudgement(M) : buildAbyssal(M);
      vm.group.scale.setScalar(2.4); vm.group.position.y = 1.1; vm.group.rotation.y = Math.PI / 2;
      if (vm.flash) vm.flash.visible = false;
      g.add(vm.group); this.spinner = vm.group;
      add(new THREE.CylinderGeometry(1.2, 1.2, 0.05, 24, 1, true), glow(0xff3010), 0, 0.1, 0);
    } else if (type.startsWith('relic')) {
      const R = RELICS[opts.relic] || RELICS.hoof;
      const mat = new THREE.MeshStandardMaterial({ color: 0x150505, emissive: R.color, emissiveIntensity: 1.5, roughness: 0.3, metalness: 0.6 });
      const inner = new THREE.Group(); inner.position.y = 1.0; g.add(inner); this.spinner = inner;
      if (opts.relic === 'hoof') { const m = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 6), mat); m.rotation.x = Math.PI; inner.add(m); const c = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 12), M.gold); c.rotation.x = Math.PI / 2; c.position.y = 0.2; inner.add(c); }
      else if (opts.relic === 'knuckle') { inner.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.2), mat)); for (let i = -1; i <= 1; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.2, 4), M.gold); s.position.set(i * 0.11, 0.18, 0); inner.add(s); } }
      else { const h = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), mat); inner.add(h); this.heart = h; const c = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 16), M.gold); inner.add(c); }
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 8), glow(R.color)); halo.position.y = 1.0; g.add(halo);
    }
    return g;
  }
  apply() {
    const g = this.game, p = g.player, a = p.ammo, mx = p.maxAmmo;
    switch (this.type) {
      case 'health': if (!p.heal(12)) return false; g.audio.play('pickupHealth', { ui: true }); g.hud.notify('+12 VITALITY', 'red', true); return true;
      case 'healthBig': if (!p.heal(40)) return false; g.audio.play('pickupHealth', { ui: true }); g.hud.notify('+40 VITALITY', 'red', true); return true;
      case 'orb': if (!p.heal(5, false)) { if (this.age < 10) return false; return false; } g.audio.play('pickupHealth', { volume: 0.4, throttle: 0.06 }); return true;
      case 'shells': if (a.shells >= mx.shells) return false; a.shells = Math.min(mx.shells, a.shells + 8); g.audio.play('pickupAmmo', { ui: true }); g.hud.notify('+8 SHELLS', 'ammo', true); return true;
      case 'slugs': if (!p.owned.has('judgement')) { a.slugs = Math.min(mx.slugs, a.slugs + 4); g.audio.play('pickupAmmo', { ui: true }); g.hud.notify('+4 SLUGS', 'ammo', true); return true; }
        if (a.slugs >= mx.slugs) return false; a.slugs = Math.min(mx.slugs, a.slugs + 4); g.audio.play('pickupAmmo', { ui: true }); g.hud.notify('+4 SLUGS', 'ammo', true); return true;
      case 'cells': if (a.cells >= mx.cells) return false; a.cells = Math.min(mx.cells, a.cells + 50); g.audio.play('pickupAmmo', { ui: true }); g.hud.notify('+50 CELLS', 'ammo', true); return true;
      default:
        if (this.type.startsWith('weapon')) { g.giveWeapon(this.weapon); return true; }
        if (this.type.startsWith('relic')) { g.giveRelic(this.relic); return true; }
    }
    return false;
  }
  update(dt) {
    const g = this.game, p = g.player;
    if (!this.alive) {
      if (this.respawn > 0) { this.respawnT -= dt; if (this.respawnT <= 0) { this.alive = true; this.mesh.visible = true; g.fx.spawnPortal(this.base); } }
      return;
    }
    this.age += dt; this.phase += dt;
    if (this.type === 'orb') {
      this.life -= dt;
      const dx = p.pos.x - this.position.x, dy = p.pos.y + 0.7 - this.position.y, dz = p.pos.z - this.position.z, d = Math.hypot(dx, dy, dz);
      if (this.age > 0.4 && d < 9 && p.health < p.maxHealth) { const k = 22 / Math.max(d, 0.5); this.vel.x += dx * k * dt; this.vel.y += dy * k * dt; this.vel.z += dz * k * dt; this.vel.multiplyScalar(Math.exp(-3 * dt)); }
      else { this.vel.y -= 12 * dt; const gy = g.physics.groundAt(this.position.x, this.position.z, this.position.y + 0.3) + 0.3; if (this.position.y < gy) { this.position.y = gy; this.vel.y = Math.abs(this.vel.y) * 0.3; this.vel.x *= 0.7; this.vel.z *= 0.7; } }
      this.position.addScaledVector(this.vel, dt);
      this.mesh.position.copy(this.position);
      if (d < 1.6 && this.age > 0.3) { if (this.apply()) this.kill(); }
      if (this.life <= 0) this.kill();
      return;
    }
    this.position.y = this.base.y + Math.sin(this.phase * 2) * 0.12;
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y += dt * 1.2;
    if (this.spinner) this.spinner.rotation.y += dt * 0.6;
    if (this.heart) this.heart.scale.setScalar(1 + Math.max(0, Math.sin(this.phase * 6)) * 0.15);
    if (this.type.startsWith('relic') && Math.random() < 0.3) g.fx.glow.emit({ x: this.base.x + rand(-0.4, 0.4), y: this.base.y + 0.6, z: this.base.z + rand(-0.4, 0.4), vx: 0, vy: rand(0.5, 1.2), vz: 0, life: 1.2, size: 0.07, size1: 0.01, color: [1, 0.6, 0.2], alpha: 1, alpha1: 0 });
    const r = (DEFS[this.type] || { r: 1.6 }).r;
    const dx = p.pos.x - this.position.x, dz = p.pos.z - this.position.z, dy = p.pos.y - this.base.y;
    if (Math.hypot(dx, dz) < r && dy > -1.2 && dy < 2.2 && p.alive) { if (this.apply()) this.kill(); }
  }
  kill() {
    if (this.id && !(this.respawn > 0)) this.game.level.collected.add(this.id);
    if (this.onPick) this.onPick(this);
    if (this.respawn > 0) { this.alive = false; this.mesh.visible = false; this.respawnT = this.respawn; return; }
    this.alive = false; this.removed = true;
    this.game.scene.remove(this.mesh);
    if (this.light) this.game.lights.remove(this.light);
  }
  dispose() { this.game.scene.remove(this.mesh); if (this.light) this.game.lights.remove(this.light); }
}
