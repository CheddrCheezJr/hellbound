// The four weapons of the Condemned + the weapon system (switching, viewmodel motion, recoil).
import * as THREE from 'three';
import { buildHellbreaker, buildSoulreaver, buildJudgement, buildAbyssal, buildArms } from './viewmodels.js';
import { clamp, damp, rand, TAU, DEG, lerp } from '../core/util.js';

const _o = new THREE.Vector3(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
const _d = new THREE.Vector3(), _m = new THREE.Vector3();
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

function spreadDir(out, f, r, u, angle) {
  const rr = Math.sqrt(Math.random()) * Math.tan(angle), a = Math.random() * TAU;
  return out.copy(f).addScaledVector(r, Math.cos(a) * rr).addScaledVector(u, Math.sin(a) * rr).normalize();
}

class Weapon {
  constructor(sys, def) {
    this.sys = sys; this.game = sys.game; Object.assign(this, def);
    this.cool = 0; this.state = 'idle';
    this.offset = { p: new THREE.Vector3(), r: new THREE.Euler() };
  }
  get player() { return this.game.player; }
  get ammo() { return this.game.player.ammo; }
  onEquip() {} onHolster() { this.state = 'idle'; }
  canHolster() { return true; }
  flash(scale = 1) {
    const fl = this.model.flash; if (!fl) return;
    fl.visible = true; fl.rotation.z = rand(0, TAU); fl.scale.setScalar((this.flashScale || 0.35) * scale * rand(0.85, 1.2));
    this.flashT = 0.05;
    this.sys.vmFlash(this.flashColor || 0xff8a30, 5 * scale);
    this.game.lights.flash(this.sys.muzzleWorld(_m), this.flashColor || 0xff8a30, 45 * scale, 14, 0.07);
  }
  tickFlash(dt) { if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0 && this.model.flash) this.model.flash.visible = false; } }
  hudInfo() { return { name: this.name, mag: this.mag, reserve: this.ammoKey ? this.ammo[this.ammoKey] : null }; }
}

// ---------------- HELLBREAKER ----------------
class Hellbreaker extends Weapon {
  constructor(sys) {
    super(sys, { id: 'hellbreaker', name: 'HELLBREAKER', slot: 1, ammoKey: 'shells', magSize: 8, desc: 'Close-range scattergun. [RMB] Double blast.' });
    this.mag = 8; this.model = buildHellbreaker(sys.game.materials);
    this.base = { p: [0.25, -0.27, -0.52], r: [0, 0.035, 0] };
    this.reloadT = 0; this.pumpT = 0; this.pumpDur = 0.8; this.flashScale = 0.4;
  }
  startReload() { if (this.mag >= this.magSize || this.ammo.shells <= 0) return; this.state = 'reload'; this.reloadT = 0.32; this.game.audio.play('reloadStart'); }
  update(dt, c, ready) {
    this.cool -= dt; this.tickFlash(dt);
    if (this.state === 'reload') {
      if ((c.firePressed || c.altPressed) && this.mag > 0) this.state = 'idle';
      else {
        this.reloadT -= dt;
        if (this.reloadT <= 0) {
          if (this.mag < this.magSize && this.ammo.shells > 0) { this.mag++; this.ammo.shells--; this.game.audio.play('shellInsert'); this.reloadT = 0.38; this.sys.kick(0.02, -0.02, 0); }
          if (this.mag >= this.magSize || this.ammo.shells <= 0) { this.state = 'idle'; this.game.audio.play('pump'); this.pumpT = 0.4; this.pumpDur = 0.4; }
        }
      }
    }
    if (this.pumpT > 0) this.pumpT -= dt;
    const pk = this.pumpT > 0 ? Math.sin((1 - this.pumpT / this.pumpDur) * Math.PI) : 0;
    this.model.pump.position.z = -0.4 + pk * 0.11;
    // reload pose
    const rl = this.state === 'reload' ? 1 : 0;
    this.offset.r.x = damp(this.offset.r.x, rl * 0.35, 12, dt); this.offset.r.z = damp(this.offset.r.z, rl * 0.5, 12, dt);
    this.offset.p.y = damp(this.offset.p.y, rl * -0.05, 12, dt);
    if (!ready) return;
    if (c.reload && this.state === 'idle') this.startReload();
    if (this.state === 'idle' && this.cool <= 0) {
      if (c.alt && this.mag >= 2) this.fire(true);
      else if (c.alt && this.mag === 1) this.fire(false);
      else if (c.fire) {
        if (this.mag > 0) this.fire(false);
        else if (this.ammo.shells > 0) this.startReload();
        else if (c.firePressed) { this.game.audio.play('empty'); this.game.hud.notify('OUT OF SHELLS', 'red'); }
      }
    }
    if (this.state === 'idle' && this.mag === 0 && this.ammo.shells > 0 && this.cool <= 0.0) this.startReload();
  }
  fire(double) {
    const g = this.game, { o, f, r, u } = this.sys.aim();
    const pellets = double ? 20 : 10, spread = (double ? 8.5 : 5.2) * DEG;
    const agg = new Map();
    const muzzle = this.sys.muzzleWorld(new THREE.Vector3());
    let wallFx = 0;
    for (let i = 0; i < pellets; i++) {
      spreadDir(_d, f, r, u, spread);
      const res = g.combat.hitscan(o, _d, 80, { fat: 0.06 });
      let end;
      if (res.hits.length) {
        const h = res.hits[0];
        const fall = h.t < 9 ? 1 : Math.max(0.25, 1 - (h.t - 9) / 28);
        const dmg = 9.5 * fall * (h.part === 'head' ? 1.3 : h.mult);
        let a = agg.get(h.target); if (!a) { a = { dmg: 0, point: h.point, part: h.part, n: 0 }; agg.set(h.target, a); }
        a.dmg += dmg; a.n++;
        end = h.point;
      } else {
        end = res.wall.point;
        if (res.wall.hit) {
          if (wallFx++ < 6) g.fx.impactWall(res.wall.point, res.wall.normal);
          if (res.wall.box && res.wall.box.breakable) res.wall.box.breakable.damage(10, res.wall.point);
        }
      }
      if (i % 2 === 0) g.fx.tracer(muzzle, end, 0xffb060, 0.012, 0.06);
    }
    let anyKill = false;
    for (const [tg, a] of agg) {
      const res = g.combat.damage(tg, a.dmg, { dir: f.clone(), point: a.point, part: a.part, knockback: a.dmg * 0.11, weapon: 'hellbreaker', stagger: true });
      g.fx.bloodSpray(a.point, f, a.dmg / 25);
      g.audio.play('hitFlesh', { pos: a.point, throttle: 0.01 });
      if (res && res.killed) anyKill = true;
    }
    if (anyKill && agg.size) g.hitstop(0.045);
    this.mag -= double ? 2 : 1;
    this.cool = double ? 1.2 : 0.8;
    this.pumpT = this.cool * 0.75; this.pumpDur = this.pumpT;
    g.audio.play(double ? 'shotgunDouble' : 'shotgun', { important: true });
    this.flash(double ? 1.5 : 1);
    this.sys.kick(double ? 0.16 : 0.11, double ? 0.2 : 0.13, rand(-0.05, 0.05));
    this.player.addRecoil(double ? 0.075 : 0.045);
    g.addTrauma(double ? 0.32 : 0.18);
    if (double) g.impact({ power: 0.35, frames: 0, sound: false, wave: false });
    if (double && !this.player.body.grounded) { this.player.vel.addScaledVector(f, -6); } // rocket-jump-ish kick
  }
  hudInfo() { return { name: this.name, mag: this.mag, magSize: this.magSize, reserve: this.ammo.shells, unit: 'SHELLS' }; }
}

// ---------------- SOULREAVER ----------------
const SW_IDLE = { p: [0.36, -0.42, -0.64], r: [-0.55, 0.12, 0.32] };
const SWINGS = [
  { from: { p: [0.62, -0.2, -0.52], r: [-1.42, -1.35, 0.4] }, to: { p: [-0.52, -0.32, -0.62], r: [-1.5, 1.45, -0.5] }, windup: 0.07, active: 0.13, total: 0.34, dmg: 46, range: 3.3, arc: 135, pitch: 1 },
  { from: { p: [-0.56, -0.2, -0.52], r: [-1.42, 1.3, -0.4] }, to: { p: [0.56, -0.34, -0.62], r: [-1.52, -1.45, 0.6] }, windup: 0.07, active: 0.13, total: 0.34, dmg: 46, range: 3.3, arc: 135, pitch: 1.12 },
  { from: { p: [0.14, 0.12, -0.42], r: [0.45, 0.05, 0.0] }, to: { p: [0.04, -0.62, -0.78], r: [-2.4, 0.05, 0.0] }, windup: 0.11, active: 0.15, total: 0.5, dmg: 85, range: 3.6, arc: 100, pitch: 0.82 },
];
const HEAVY = { from: { p: [0.1, 0.22, -0.32], r: [0.75, 0.0, 0.1] }, to: { p: [0.03, -0.66, -0.82], r: [-2.5, 0.0, 0.0] }, windup: 0.38, active: 0.14, total: 0.95, dmg: 125, range: 3.9, arc: 110, pitch: 0.65 };
const WAVE = { from: { p: [0.65, -0.1, -0.45], r: [-1.5, -1.5, 0.2] }, to: { p: [-0.6, -0.3, -0.6], r: [-1.5, 1.6, -0.2] }, windup: 0.12, active: 0.14, total: 0.55, pitch: 0.7 };

class Soulreaver extends Weapon {
  constructor(sys) {
    super(sys, { id: 'soulreaver', name: 'SOULREAVER', slot: 2, ammoKey: null, desc: 'Infernal greatsword. Steals life. Slashes reflect projectiles. [RMB] Cleave / Soul Wave when charged.' });
    this.model = buildSoulreaver(sys.game.materials);
    this.base = { p: [0, 0, 0], r: [0, 0, 0] };
    this.combo = 0; this.comboT = 0; this.swing = null; this.t = 0; this.soul = 0; this.hitDone = false;
    this.pose = { p: new THREE.Vector3(...SW_IDLE.p), r: new THREE.Vector3(...SW_IDLE.r) };
    this.applyPose();
  }
  applyPose() { const s = this.model.sword; s.position.copy(this.pose.p); s.rotation.set(this.pose.r.x, this.pose.r.y, this.pose.r.z); }
  setPose(a, b, t) {
    this.pose.p.set(lerp(a.p[0], b.p[0], t), lerp(a.p[1], b.p[1], t), lerp(a.p[2], b.p[2], t));
    this.pose.r.set(lerp(a.r[0], b.r[0], t), lerp(a.r[1], b.r[1], t), lerp(a.r[2], b.r[2], t));
  }
  startSwing(def, kind) {
    this.swing = def; this.kind = kind; this.t = 0; this.hitDone = false; this.state = 'swing';
    const g = this.game;
    g.audio.play(kind === 'heavy' ? 'swordHeavy' : 'swordSwing', { pitch: def.pitch });
    // lunge assist toward target in front
    if (kind !== 'wave') {
      const tg = this.sys.targetInFront(7.5, 0.93);
      if (tg && tg.dist > 2.2) { const p = this.player; const k = Math.min(17, (tg.dist - 1.8) * 6); p.vel.x = tg.dir.x * k; p.vel.z = tg.dir.z * k; }
    }
  }
  canHolster() { return this.state !== 'swing'; }
  update(dt, c, ready) {
    this.cool -= dt; this.comboT -= dt;
    if (this.comboT <= 0) this.combo = 0;
    if (this.state === 'swing') {
      const s = this.swing; this.t += dt;
      const t = this.t;
      if (t < s.windup) this.setPose(SW_IDLE, s.from, easeInOut(t / s.windup));
      else if (t < s.windup + s.active) {
        this.setPose(s.from, s.to, easeOut((t - s.windup) / s.active));
        if (!this.hitDone && t >= s.windup + s.active * 0.45) { this.hitDone = true; this.doHit(s); }
      } else this.setPose(s.to, SW_IDLE, easeInOut((t - s.windup - s.active) / (s.total - s.windup - s.active)));
      if (t >= s.total) { this.state = 'idle'; this.setPose(SW_IDLE, SW_IDLE, 0); }
    } else {
      // idle breathing
      const b = Math.sin(this.game.time * 1.6) * 0.01;
      this.pose.p.set(SW_IDLE.p[0], SW_IDLE.p[1] + b, SW_IDLE.p[2]); this.pose.r.set(...SW_IDLE.r);
    }
    this.applyPose();
    // rune glow follows soul charge
    const full = this.soul >= 100;
    this.model.runeMat.emissiveIntensity = 1.2 + (this.soul / 100) * 3 + (full ? Math.sin(this.game.time * 10) * 1.2 : 0);
    if (!ready) return;
    const canChain = this.state === 'idle' || (this.state === 'swing' && this.t > this.swing.windup + this.swing.active + 0.04 && this.kind === 'slash');
    if (c.fire && canChain && this.cool <= 0) {
      const def = SWINGS[this.combo % 3];
      this.startSwing(def, 'slash');
      this.combo = (this.combo + 1) % 3; this.comboT = 0.75; this.cool = 0.12;
    } else if (c.altPressed && this.state === 'idle' && this.cool <= 0) {
      if (this.soul >= 100) { this.startSwing(WAVE, 'wave'); this.cool = 0.6; }
      else { this.startSwing(HEAVY, 'heavy'); this.cool = 1.0; }
    }
  }
  doHit(s) {
    const g = this.game, p = this.player;
    const { o, f } = this.sys.aim();
    const flat = _f.set(f.x, 0, f.z).normalize();
    if (this.kind === 'wave') {
      this.soul = 0;
      const dir = new THREE.Vector3(f.x, clamp(f.y, -0.25, 0.25), f.z).normalize();
      g.projectiles.spawn({ type: 'soulwave', owner: 'player', pos: o.clone().addScaledVector(dir, 0.8).add(new THREE.Vector3(0, -0.3, 0)), vel: dir.multiplyScalar(36), radius: 2.0, damage: 170, pierce: true, life: 1.3, knockback: 8, stagger: true, weapon: 'soulwave' });
      g.audio.play('soulWave', { important: true });
      g.addTrauma(0.25);
      this.sys.kick(0.05, 0.05, 0);
      g.hud.notify('SOUL WAVE', 'red');
      return;
    }
    const dmg = s.dmg * p.mods.melee;
    const hits = g.combat.meleeArc(o, flat, s.range, s.arc * DEG, dmg, { weapon: 'soulreaver', knockback: this.kind === 'heavy' ? 10 : 4, stagger: true, meterMult: 1.5 });
    const reflected = g.projectiles.reflectInArc(o, f, 3.8);
    if (reflected) g.audio.play('hitArmor');
    if (hits.length) {
      let heal = 0;
      for (const h of hits) {
        heal += Math.min(7, h.res.dealt * 0.1);
        g.fx.bloodSpray(h.point, h.dir, 1.6);
        g.fx.soulOrb(h.point, this.sys.muzzleWorld(new THREE.Vector3()));
        if (!h.target.isBoss || true) this.soul = Math.min(100, this.soul + (h.target.isBoss ? 9 : 15));
      }
      if (p.heal(heal)) g.hud.notify(`+${Math.round(heal)} SOUL SIPHON`, 'red', true);
      g.audio.play('swordHit', { important: true });
      g.hitstop(this.kind === 'heavy' ? 0.09 : 0.05);
      if (this.kind === 'heavy') g.impact({ power: 0.45, frames: 0, pos: hits[0].point });
      g.addTrauma(this.kind === 'heavy' ? 0.35 : 0.14);
      if (this.soul >= 100) g.hud.notify('SOULREAVER SATED — [RMB] SOUL WAVE', 'gold');
    }
    if (this.kind === 'heavy') {
      const pt = o.clone().addScaledVector(flat, 2.6); pt.y = p.pos.y;
      g.fx.ring(pt.x, pt.y + 0.1, pt.z, 3.5, 0.4, 0xff4010); g.fx.dust(pt, null, 8);
      g.fx.sparks(pt, new THREE.Vector3(0, 1, 0), 18, [1, 0.6, 0.2], 7);
      g.addTrauma(0.25);
    }
  }
  hudInfo() { return { name: this.name, mag: null, reserve: null, unit: '', special: { label: 'SOUL', value: this.soul / 100, full: this.soul >= 100 } }; }
}

// ---------------- JUDGEMENT ----------------
class Judgement extends Weapon {
  constructor(sys) {
    super(sys, { id: 'judgement', name: 'JUDGEMENT', slot: 3, ammoKey: 'slugs', magSize: 6, desc: 'Hand cannon. Pierces. Devastating headshots. [RMB] Aim.' });
    this.mag = 6; this.model = buildJudgement(sys.game.materials);
    this.base = { p: [0.22, -0.25, -0.46], r: [0, 0.02, 0] };
    this.bloom = 0; this.reloadT = 0; this.drumAngle = 0; this.drumTarget = 0; this.flashScale = 0.55; this.flashColor = 0xffb050;
  }
  onHolster() { super.onHolster(); this.player.zoom = 0; this.player.sensMult = 1; }
  startReload() { if (this.mag >= this.magSize || this.ammo.slugs <= 0) return; this.state = 'reload'; this.reloadT = 1.45; this.game.audio.play('revolverReload'); }
  update(dt, c, ready) {
    this.cool -= dt; this.tickFlash(dt);
    this.bloom = Math.max(0, this.bloom - dt * 3);
    const p = this.player;
    const wantZoom = ready && c.alt && this.state !== 'reload' ? 1 : 0;
    p.zoom = damp(p.zoom, wantZoom, 14, dt);
    p.sensMult = lerp(1, 0.5, p.zoom);
    this.offset.p.x = lerp(0, -0.22, p.zoom); this.offset.p.y = lerp(0, 0.1, p.zoom);
    if (this.state === 'reload') {
      this.reloadT -= dt;
      const k = Math.sin(clamp(1 - this.reloadT / 1.45, 0, 1) * Math.PI);
      this.offset.r.z = k * 0.9; this.offset.r.x = k * 0.4; this.drumTarget += dt * 12;
      if (this.reloadT <= 0) { const need = this.magSize - this.mag, take = Math.min(need, this.ammo.slugs); this.mag += take; this.ammo.slugs -= take; this.state = 'idle'; }
    } else { this.offset.r.z = damp(this.offset.r.z, 0, 12, dt); this.offset.r.x = damp(this.offset.r.x, 0, 12, dt); }
    this.drumAngle = damp(this.drumAngle, this.drumTarget, 18, dt);
    this.model.drum.rotation.z = this.drumAngle;
    if (!ready) return;
    if (c.reload && this.state === 'idle') this.startReload();
    if (this.state === 'idle' && this.cool <= 0 && c.firePressed) {
      if (this.mag > 0) this.fire();
      else if (this.ammo.slugs > 0) this.startReload();
      else { this.game.audio.play('empty'); this.game.hud.notify('OUT OF SLUGS', 'red'); }
    }
    if (this.state === 'idle' && this.mag === 0 && this.ammo.slugs > 0 && this.cool <= 0) this.startReload();
  }
  fire() {
    const g = this.game, { o, f, r, u } = this.sys.aim();
    const spread = this.player.zoom > 0.8 ? 0 : (0.35 + this.bloom) * DEG;
    spreadDir(_d, f, r, u, spread);
    const res = g.combat.hitscan(o, _d, 220, { fat: 0.03 });
    const muzzle = this.sys.muzzleWorld(new THREE.Vector3());
    let end = res.wall.point, pierced = 0, crit = false, killed = false;
    for (const h of res.hits) {
      if (pierced >= 3) { end = h.point; break; }
      const head = h.part === 'head';
      const dmg = 118 * (head ? 2.2 : h.mult) * (pierced === 0 ? 1 : 0.7);
      const rr = g.combat.damage(h.target, dmg, { dir: _d.clone(), point: h.point, part: h.part, knockback: 6, weapon: 'judgement', stagger: true, heavy: true });
      g.fx.bloodSpray(h.point, _d, 2.2);
      g.fx.bloodSpray(h.point.clone().addScaledVector(_d, 0.5), _d, 1.5);
      if (head) crit = true;
      if (rr && rr.killed) killed = true;
      pierced++;
      if (pierced >= 3) end = h.point;
    }
    if (res.wall.hit && pierced < 3) {
      g.fx.impactWall(res.wall.point, res.wall.normal, [1, 0.85, 0.5]);
      g.fx.sparks(res.wall.point, res.wall.normal, 10, [1, 0.8, 0.4], 9);
      g.fx.dust(res.wall.point, res.wall.normal, 5);
      if (res.wall.box && res.wall.box.breakable) res.wall.box.breakable.damage(60, res.wall.point);
    }
    g.fx.tracer(muzzle, end, 0xffd080, 0.03, 0.12);
    if (crit) { g.audio.play('crit', { ui: true }); g.hitstop(0.07); }
    else if (killed) g.hitstop(0.04);
    this.mag--; this.cool = 0.52; this.bloom = Math.min(2.5, this.bloom + 1.3); this.drumTarget += Math.PI / 3;
    g.audio.play('cannon', { important: true });
    this.flash(1.2);
    this.sys.kick(0.14, 0.32, rand(-0.08, 0.08));
    this.player.addRecoil(0.06);
    g.addTrauma(0.22);
    g.impact({ power: 0.22, frames: 0, sound: false, wave: false, shake: 0.3 });
  }
  hudInfo() { return { name: this.name, mag: this.mag, magSize: this.magSize, reserve: this.ammo.slugs, unit: 'SLUGS' }; }
}

// ---------------- ABYSSAL ----------------
class Abyssal extends Weapon {
  constructor(sys) {
    super(sys, { id: 'abyssal', name: 'ABYSSAL', slot: 4, ammoKey: 'cells', magSize: 0, desc: 'Infernal energy projector. [LMB] Bolts. [RMB] Hold to charge a blast. [R] Vent heat.' });
    this.model = buildAbyssal(sys.game.materials);
    this.base = { p: [0.24, -0.25, -0.5], r: [0, 0.03, 0] };
    this.heat = 0; this.overheat = false; this.ventT = 0; this.sinceFire = 0; this.charge = 0; this.charging = false; this.hum = null; this.spin = 0;
    this.flashScale = 0.3; this.flashColor = 0xff7020;
  }
  onHolster() { super.onHolster(); this.stopCharge(); }
  stopCharge() { this.charging = false; this.charge = 0; if (this.hum) { this.hum.stop(); this.hum = null; } }
  canHolster() { return true; }
  update(dt, c, ready) {
    const g = this.game;
    this.cool -= dt; this.tickFlash(dt); this.sinceFire += dt;
    if (this.ventT > 0) {
      this.ventT -= dt; this.heat = Math.max(0, this.heat - dt * (this.overheat ? 60 : 130));
      g.fx.smoke.emit({ ...this.sys.muzzleWorld(_m), vx: rand(-0.5, 0.5), vy: 1.5, vz: rand(-0.5, 0.5), life: 0.6, size: 0.15, size1: 0.6, color: [0.5, 0.45, 0.45], alpha: 0.4, alpha1: 0 });
      if (this.ventT <= 0) { this.overheat = false; this.heat = 0; }
    } else if (this.sinceFire > 0.25 && !this.charging) this.heat = Math.max(0, this.heat - dt * 40);
    // visuals
    const hk = this.heat / 100;
    this.model.heatMat.emissiveIntensity = 0.15 + hk * 4 + (this.overheat ? Math.sin(g.time * 30) * 1.5 + 1.5 : 0);
    this.spin += dt * (2 + this.charge * 30);
    this.model.prongs.rotation.z = this.spin;
    const pulse = 0.7 + 0.3 * Math.sin(g.time * 6) + this.charge * 1.5;
    this.model.coreMat.color.setRGB(Math.min(1, pulse * 0.85), 0.28 * pulse + this.charge * 0.4, 0.08 * pulse + this.charge * 0.3);
    this.model.core.scale.setScalar(1 + this.charge * 0.5 + (this.cool > 0 ? 0.15 : 0));
    this.offset.p.x = (rand(-1, 1) * 0.004) * this.charge; this.offset.p.y = (rand(-1, 1) * 0.004) * this.charge;
    this.offset.r.z = damp(this.offset.r.z, this.ventT > 0 ? -0.6 : 0, 10, dt);
    if (!ready) { if (this.charging) this.stopCharge(); return; }
    if (c.reload && this.heat > 15 && this.ventT <= 0) { this.ventT = 0.8; g.audio.play('vent'); this.stopCharge(); }
    if (this.ventT > 0) return;
    // charge blast
    if (c.alt && this.ammo.cells >= 20) {
      if (!this.charging) { this.charging = true; this.charge = 0; this.hum = g.audio.loop('charge', { volume: 0.22 }); }
      this.charge = Math.min(1, this.charge + dt / 0.9);
      if (this.hum) this.hum.set(this.charge);
      if (Math.random() < 0.6) { const mw = this.sys.muzzleWorld(_m); g.fx.glow.emit({ x: mw.x + rand(-0.3, 0.3), y: mw.y + rand(-0.3, 0.3), z: mw.z + rand(-0.3, 0.3), vx: 0, vy: 0, vz: 0, life: 0.2, size: 0.1, size1: 0.02, color: [1, 0.5, 0.15], alpha: 1, alpha1: 0 }); }
    } else if (this.charging) {
      if (this.charge >= 0.3) this.fireOrb(); else if (c.alt === false && this.ammo.cells < 20) { /* nothing */ }
      this.stopCharge();
    } else if (c.altPressed && this.ammo.cells < 20) { g.audio.play('empty'); g.hud.notify('INSUFFICIENT CELLS', 'red'); }
    if (c.fire && !this.charging && this.cool <= 0) {
      if (this.ammo.cells <= 0) { if (c.firePressed) { g.audio.play('empty'); g.hud.notify('OUT OF CELLS', 'red'); } }
      else this.fireBolt();
    }
  }
  aimPoint(o, f) {
    const res = this.game.combat.hitscan(o, f, 150);
    return res.hits.length ? res.hits[0].point : res.wall.point;
  }
  fireBolt() {
    const g = this.game, { o, f, r, u } = this.sys.aim();
    const muzzle = this.sys.muzzleWorld(new THREE.Vector3());
    spreadDir(_d, f, r, u, 1.1 * DEG);
    const target = this.aimPoint(o, _d);
    const dir = target.clone().sub(muzzle).normalize();
    if (target.distanceTo(o) < 2.5) dir.copy(_d);
    g.projectiles.spawn({ type: 'bolt', owner: 'player', pos: muzzle, vel: dir.multiplyScalar(85), radius: 0.12, damage: 16, life: 2, knockback: 0.8, weapon: 'abyssal' });
    this.ammo.cells--; this.cool = 0.095; this.sinceFire = 0;
    this.heat += 6.2;
    g.audio.play('abyssalShot', { throttle: 0.05 });
    this.flash(0.6);
    this.sys.kick(0.025, 0.03, rand(-0.02, 0.02));
    this.player.addRecoil(0.006);
    if (this.heat >= 100) { this.overheat = true; this.ventT = 1.8; g.audio.play('overheat'); g.hud.notify('ABYSSAL OVERHEATED', 'red'); }
  }
  fireOrb() {
    const g = this.game, { o, f } = this.sys.aim();
    const muzzle = this.sys.muzzleWorld(new THREE.Vector3());
    const target = this.aimPoint(o, f);
    const dir = target.clone().sub(muzzle).normalize();
    if (target.distanceTo(o) < 3) dir.copy(f);
    const ch = this.charge;
    g.projectiles.spawn({ type: 'orb', owner: 'player', pos: muzzle, vel: dir.multiplyScalar(34), radius: 0.32 + ch * 0.25, damage: 60 + 40 * ch, life: 3, knockback: 6, splash: { radius: 2.6 + 2.2 * ch, damage: 90 + 100 * ch, knockback: 10 }, weapon: 'abyssal', stagger: true, impactPower: ch >= 0.85 ? 0.7 : ch >= 0.5 ? 0.35 : 0 });
    this.ammo.cells -= 20; this.sinceFire = 0; this.cool = 0.5;
    this.heat += 30 * ch;
    g.audio.play('abyssalBlast', { important: true });
    this.flash(2);
    this.sys.kick(0.15, 0.2, 0);
    this.player.addRecoil(0.05);
    g.addTrauma(0.2);
    if (this.heat >= 100) { this.overheat = true; this.ventT = 1.8; g.audio.play('overheat'); }
  }
  hudInfo() { return { name: this.name, mag: null, reserve: this.ammo.cells, unit: 'CELLS', special: { label: this.overheat ? 'OVERHEAT' : 'HEAT', value: this.heat / 100, danger: this.heat > 75 || this.overheat } }; }
}

// ---------------- WEAPON SYSTEM ----------------
export const WEAPON_ORDER = ['hellbreaker', 'soulreaver', 'judgement', 'abyssal'];

export class WeaponSystem {
  constructor(game) {
    this.game = game;
    this.root = new THREE.Group();
    game.vmScene.add(this.root);
    this.weapons = { hellbreaker: new Hellbreaker(this), soulreaver: new Soulreaver(this), judgement: new Judgement(this), abyssal: new Abyssal(this) };
    for (const id of WEAPON_ORDER) { const w = this.weapons[id]; w.holder = new THREE.Group(); w.holder.add(w.model.group); w.holder.visible = false; this.root.add(w.holder); }
    this.arms = buildArms(game.materials);
    this.root.add(this.arms.group);
    this.current = null; this.pending = null; this.switchT = 0; this.switchState = 'ready'; this.lastId = null;
    this.sway = new THREE.Vector2(); this.kickP = 0; this.kickPV = 0; this.kickR = 0; this.kickRV = 0; this.kickRoll = 0;
    this.hidden = false; this.hideT = 0;
    this.vmLight = new THREE.PointLight(0xff8a30, 0, 3, 2); this.vmLight.position.set(0.2, -0.1, -0.8); game.vmScene.add(this.vmLight);
    this.meleeCool = 0; this.punchT = 0;
  }
  reset(owned, current = 'hellbreaker') {
    for (const id of WEAPON_ORDER) { const w = this.weapons[id]; w.holder.visible = false; w.state = 'idle'; w.cool = 0; }
    this.weapons.hellbreaker.mag = 8; this.weapons.judgement.mag = 6;
    this.weapons.soulreaver.soul = 0; this.weapons.abyssal.heat = 0; this.weapons.abyssal.overheat = false; this.weapons.abyssal.ventT = 0;
    this.current = null; this.pending = null; this.switchState = 'ready';
    this.equip(owned.has(current) ? current : 'hellbreaker', true);
  }
  aim() {
    const cam = this.game.camera;
    _o.copy(cam.position);
    _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
    _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    return { o: _o, f: _f, r: _r, u: _u };
  }
  muzzleWorld(out) {
    const cam = this.game.camera;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const r = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    const w = this.current;
    const side = w && w.id === 'judgement' ? 0.18 : 0.22;
    return out.copy(cam.position).addScaledVector(f, 0.75).addScaledVector(r, side * (1 - this.game.player.zoom)).addScaledVector(u, -0.18);
  }
  targetInFront(range, minDot) {
    const { o, f } = this.aim();
    let best = null;
    for (const t of this.game.targets()) {
      if (!t.alive) continue;
      const dx = t.position.x - o.x, dz = t.position.z - o.z, d = Math.hypot(dx, dz);
      if (d > range + t.radius) continue;
      const dot = (dx * f.x + dz * f.z) / (d * Math.hypot(f.x, f.z) || 1);
      if (dot < minDot) continue;
      if (!best || d < best.dist) best = { target: t, dist: d - t.radius, dir: new THREE.Vector3(dx / d, 0, dz / d) };
    }
    return best;
  }
  vmFlash(color, intensity) { this.vmLight.color.set(color); this.vmLight.intensity = intensity; }
  kick(back, up, roll) { this.kickPV += back * 30; this.kickRV += up * 30; this.kickRoll += roll; }
  equip(id, instant = false) {
    const p = this.game.player;
    if (!p.owned.has(id)) return;
    if (this.current && this.current.id === id && !this.pending) return;
    if (instant || !this.current) {
      if (this.current) { this.current.onHolster(); this.current.holder.visible = false; }
      this.current = this.weapons[id]; this.current.holder.visible = !this.hidden; this.current.onEquip();
      this.switchState = 'raise'; this.switchT = instant ? 0 : 0.16;
      this.game.hud.weaponChanged(this.current);
      return;
    }
    if (!this.current.canHolster()) { this.queued = id; return; }
    this.pending = id; this.switchState = 'lower'; this.switchT = 0.11;
    this.current.onHolster();
    this.game.audio.play('switchWeapon');
  }
  cycle(dir) {
    const owned = WEAPON_ORDER.filter((id) => this.game.player.owned.has(id));
    if (owned.length < 2) return;
    const cur = this.pending || (this.current && this.current.id);
    let i = owned.indexOf(cur); i = (i + dir + owned.length) % owned.length;
    this.equip(owned[i]);
  }
  setHidden(h) { this.hidden = h; if (this.current) this.current.holder.visible = !h; }
  update(dt) {
    const g = this.game, input = g.input, p = g.player;
    const locked = p.locked || !p.alive || g.inputBlocked;
    if (!locked) {
      if (input.hit('w1')) this.equip('hellbreaker');
      if (input.hit('w2')) this.equip('soulreaver');
      if (input.hit('w3')) this.equip('judgement');
      if (input.hit('w4')) this.equip('abyssal');
      if (input.wheel) this.cycle(input.wheel > 0 ? 1 : -1);
    }
    if (this.queued && this.current && this.current.canHolster()) { const q = this.queued; this.queued = null; this.equip(q); }
    // switching state machine
    if (this.switchState === 'lower') {
      this.switchT -= dt;
      if (this.switchT <= 0) {
        this.current.holder.visible = false;
        this.current = this.weapons[this.pending]; this.pending = null;
        this.current.holder.visible = !this.hidden; this.current.onEquip();
        this.switchState = 'raise'; this.switchT = 0.15;
        g.hud.weaponChanged(this.current);
      }
    } else if (this.switchState === 'raise') { this.switchT -= dt; if (this.switchT <= 0) this.switchState = 'ready'; }
    const c = locked ? { fire: false, firePressed: false, alt: false, altPressed: false, altReleased: false, reload: false } : {
      fire: input.mouse(0), firePressed: input.mouseHit(0), alt: input.mouse(2), altPressed: input.mouseHit(2), altReleased: input.mouseReleased(2), reload: input.hit('reload'),
    };
    const ready = this.switchState === 'ready' && !this.hidden && this.punchT <= 0;
    for (const id of WEAPON_ORDER) { const w = this.weapons[id]; if (w === this.current) w.update(dt, c, ready); else if (id === 'abyssal' && w.heat > 0 && w.ventT <= 0) w.heat = Math.max(0, w.heat - dt * 40); }
    this.updateMotion(dt);
    this.vmLight.intensity = damp(this.vmLight.intensity, 0, 30, dt);
    this.meleeCool -= dt;
    if (this.punchT > 0) this.updatePunch(dt);
  }
  updateMotion(dt) {
    const g = this.game, p = g.player, w = this.current; if (!w) return;
    const input = g.input;
    this.sway.x = damp(this.sway.x, clamp(-input.mouseDX * 0.0009, -0.06, 0.06), 8, dt);
    this.sway.y = damp(this.sway.y, clamp(input.mouseDY * 0.0009, -0.06, 0.06), 8, dt);
    this.kickPV += (-this.kickP * 260 - this.kickPV * 20) * dt; this.kickP += this.kickPV * dt;
    this.kickRV += (-this.kickR * 220 - this.kickRV * 18) * dt; this.kickR += this.kickRV * dt;
    this.kickRoll = damp(this.kickRoll, 0, 10, dt);
    let drop = 0;
    if (this.switchState === 'lower') drop = 1 - this.switchT / 0.11;
    else if (this.switchState === 'raise') drop = this.switchT / 0.16;
    const bob = p.bobAmt, ph = p.bobPhase;
    const sprint = p.sliding ? 1 : 0;
    this._sprint = damp(this._sprint || 0, sprint * (1 - p.zoom), 8, dt);
    const zk = 1 - p.zoom * 0.85;
    const air = p.body.grounded ? 0 : clamp(p.vel.y * -0.004, -0.03, 0.04);
    const h = w.holder;
    h.position.set(
      w.base.p[0] + w.offset.p.x + (Math.cos(ph) * 0.012 * bob + this.sway.x) * zk,
      w.base.p[1] + w.offset.p.y + (-Math.abs(Math.sin(ph)) * 0.014 * bob + this.sway.y) * zk - drop * 0.35 + air - this._sprint * 0.04 + p.landDip * 0.15,
      w.base.p[2] + this.kickP,
    );
    h.rotation.set(w.base.r[0] + w.offset.r.x + this.kickR + drop * -0.6 - this._sprint * 0.15, w.base.r[1] + w.offset.r.y + this.sway.x * 1.5 + this._sprint * 0.35, w.base.r[2] + w.offset.r.z + this.kickRoll + this.sway.x * 2);
  }
  // quick melee strike when no execution target is available
  punch() {
    if (this.meleeCool > 0 || this.punchT > 0) return;
    const g = this.game, p = g.player;
    this.meleeCool = 0.55; this.punchT = 0.32;
    const arm = this.arms.right; arm.visible = true;
    this.punchHit = false;
    g.audio.play('swordSwing', { pitch: 1.4 });
  }
  updatePunch(dt) {
    const g = this.game, p = g.player;
    this.punchT -= dt;
    const t = 1 - this.punchT / 0.32;
    const arm = this.arms.right;
    const k = t < 0.35 ? easeOut(t / 0.35) : 1 - easeInOut((t - 0.35) / 0.65);
    arm.position.set(0.22 - k * 0.12, -0.3 + k * 0.08, 0.15 - k * 0.75);
    arm.rotation.set(0.1, -0.15 * k, 0);
    if (this.current) this.current.holder.position.y -= k * 0.2;
    if (!this.punchHit && t >= 0.3) {
      this.punchHit = true;
      const { o, f } = this.aim();
      const flat = new THREE.Vector3(f.x, 0, f.z).normalize();
      const hits = g.combat.meleeArc(o, flat, 2.6, 80 * DEG, 32 * p.mods.melee, { weapon: 'punch', knockback: 11, stagger: true });
      if (hits.length) { g.audio.play('hitFlesh'); g.audio.play('swordHit', { volume: 0.5 }); g.hitstop(0.05); g.addTrauma(0.15); for (const h of hits) g.fx.bloodSpray(h.point, h.dir, 1); }
    }
    if (this.punchT <= 0) arm.visible = false;
  }
}
