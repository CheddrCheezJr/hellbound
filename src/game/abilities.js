// Glory-kill executions, quick melee and the WRATH special attack (execution meter).
import * as THREE from 'three';
import { clamp, lerp, yawTo, angleWrap, rand } from '../core/util.js';

const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

export class Abilities {
  constructor(game) { this.game = game; this.exec = null; this.wrath = null; this.target = null; }
  reset() { this.exec = null; this.wrath = null; const w = this.game.weapons; w.arms.left.visible = false; w.arms.right.visible = false; w.setHidden(false); }
  findTarget() {
    const g = this.game, p = g.player;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
    let best = null, bestD = Infinity;
    for (const e of g.enemies) {
      if (!e.canExecute()) continue;
      const dx = e.position.x - p.pos.x, dz = e.position.z - p.pos.z, d = Math.hypot(dx, dz) - e.radius;
      if (d > 4.2 || Math.abs(e.position.y - p.pos.y) > 2.6) continue;
      const dot = (dx * fx + dz * fz) / (Math.hypot(dx, dz) || 1);
      if (dot < 0.25 && d > 1.4) continue;
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }
  update(dt, realDt) {
    const g = this.game, p = g.player, input = g.input;
    if (this.exec) { this.updateExec(dt); return; }
    if (this.wrath) this.updateWrath(realDt);
    if (!p.alive || p.locked || g.inputBlocked) { this.target = null; return; }
    this.target = this.findTarget();
    const bossFin = g.boss && g.boss.canFinish && g.boss.canFinish();
    if (input.hit('execute')) {
      if (bossFin) g.boss.startFinisher();
      else if (this.target) this.startExec(this.target);
      else g.weapons.punch();
    }
    if (input.hit('wrath')) {
      if (p.meter >= 100 && !this.wrath) this.startWrath();
      else if (!this.wrath) { g.hud.notify('WRATH NOT READY', 'dim', true); }
    }
  }
  promptText() {
    const g = this.game;
    if (g.boss && g.boss.canFinish && g.boss.canFinish()) return '[F] EXECUTE THE GATEKEEPER';
    if (this.target) return '[F] EXECUTE';
    return null;
  }
  startExec(e) {
    const g = this.game, p = g.player;
    const variant = g.weapons.current && g.weapons.current.id === 'soulreaver' ? 'impale' : e.kind === 'brute' ? 'heart' : Math.random() < 0.5 ? 'skull' : 'rend';
    const dx = p.pos.x - e.position.x, dz = p.pos.z - e.position.z, d = Math.hypot(dx, dz) || 1;
    const stand = e.radius + (e.kind === 'brute' ? 1.1 : 0.85);
    const end = new THREE.Vector3(e.position.x + (dx / d) * stand, p.pos.y, e.position.z + (dz / d) * stand);
    const gy = g.physics.groundAt(end.x, end.z, Math.max(p.pos.y, e.position.y) + 1);
    if (gy > -100 && Math.abs(gy - p.pos.y) < 2.5) end.y = gy;
    e.state = 'executed'; e.atk = null;
    const chestY = e.position.y + e.height * (e.kind === 'gargoyle' ? 0.5 : 0.62);
    this.exec = { e, t: 0, dur: variant === 'heart' ? 1.45 : 0.95, hitAt: variant === 'heart' ? 0.62 : 0.45, variant, start: p.pos.clone(), end, yaw0: p.yaw, pitch0: p.pitch,
      yaw1: yawTo(e.position.x - end.x, e.position.z - end.z), pitch1: Math.atan2(chestY - (end.y + 1.62), stand), done: false };
    this.exec.yaw1 = p.yaw + angleWrap(this.exec.yaw1 - p.yaw);
    p.locked = true; p.invuln = 99; p.vel.set(0, 0, 0);
    g.weapons.setHidden(true);
    if (variant === 'impale') { const sw = g.weapons.weapons.soulreaver; sw.holder.visible = true; }
    g.audio.play('swordSwing', { pitch: 0.7 });
    g.slowmo(0.6, 0.5);
  }
  updateExec(dt) {
    const g = this.game, p = g.player, x = this.exec, e = x.e, arms = g.weapons.arms;
    x.t += dt;
    const t = x.t;
    const lk = easeOut(t / 0.2);
    p.pos.lerpVectors(x.start, x.end, lk);
    p.yaw = lerp(x.yaw0, x.yaw1, lk); p.pitch = lerp(x.pitch0, x.pitch1, lk);
    const L = arms.left, R = arms.right;
    const v = x.variant;
    if (v === 'impale') {
      const sw = g.weapons.weapons.soulreaver; const s = sw.model.sword;
      const k = t < x.hitAt ? easeInOut((t - 0.1) / (x.hitAt - 0.1)) : 1 - easeInOut((t - x.hitAt - 0.15) / 0.25);
      sw.holder.position.set(0, 0, 0); sw.holder.rotation.set(0, 0, 0);
      s.position.set(lerp(0.4, 0.05, k), lerp(-0.45, -0.15, k), lerp(-0.2, -1.0, k)); s.rotation.set(-Math.PI / 2 + 0.1, 0, lerp(0.6, 0, k));
    } else {
      L.visible = true; R.visible = true;
      if (v === 'skull' || v === 'heart') {
        const gk = easeOut((t - 0.12) / 0.2), pk = t < x.hitAt ? easeInOut((t - 0.25) / (x.hitAt - 0.25)) : 1;
        L.position.set(lerp(-0.5, -0.12, gk), lerp(-0.6, -0.05, gk), lerp(0.2, -0.65, gk)); L.rotation.set(0.2, 0.3, 0);
        const back = t < 0.3 ? easeOut((t - 0.1) / 0.2) : 0;
        R.position.set(lerp(0.45, 0.06, pk), lerp(-0.5, v === 'heart' ? -0.15 : 0.02, pk) - back * 0.1, lerp(0.3, -0.9, pk) + back * 0.3); R.rotation.set(0.1, -0.2 * pk, 0);
        if (v === 'heart' && t > x.hitAt) {
          // the left hand lets go; the right pulls the heart back and holds it up
          const rk = easeInOut((t - x.hitAt) / 0.3);
          L.position.y = lerp(-0.05, -0.7, rk); L.position.z = lerp(-0.65, -0.3, rk);
          R.position.set(lerp(0.06, 0.08, rk), lerp(-0.15, -0.21, rk), lerp(-0.9, -0.52, rk)); R.rotation.set(lerp(0.1, 0.5, rk), lerp(0, -0.1, rk), 0.1 * rk);
        }
      } else if (v === 'rend') {
        const gk = easeOut((t - 0.12) / 0.22);
        const tear = t > x.hitAt - 0.05 ? easeOut((t - x.hitAt + 0.05) / 0.15) : 0;
        L.position.set(lerp(-0.5, -0.1, gk) - tear * 0.45, lerp(-0.6, -0.05, gk) + tear * 0.1, lerp(0.2, -0.7, gk)); L.rotation.set(0, 0.4 * tear, 0.4 * tear);
        R.position.set(lerp(0.5, 0.1, gk) + tear * 0.45, lerp(-0.6, -0.05, gk) + tear * 0.1, lerp(0.2, -0.7, gk)); R.rotation.set(0, -0.4 * tear, -0.4 * tear);
      }
    }
    if (!x.done) {
      e.model.rotation.z = Math.sin(t * 40) * 0.05;
      if (t >= x.hitAt) {
        x.done = true;
        const dir = new THREE.Vector3(e.position.x - p.pos.x, 0.2, e.position.z - p.pos.z).normalize();
        e.state = 'idle';
        e.die({ execute: true, dir, heavy: true, variant: x.variant });
        g.audio.play('gloryKill', { important: true });
        g.impact({ power: e.kind === 'brute' ? 1 : 0.8, pos: e.aimPoint(), force: true, hold: e.kind === 'brute' ? 0.06 : 0 });
        g.fx.bloodSpray(e.aimPoint(), dir.clone().negate(), 2.5);
        g.post.u.uDamage.value = Math.max(g.post.u.uDamage.value, 0.25);
        const heal = 15 + p.mods.gloryHeal;
        p.heal(heal);
        p.addMeter(18);
        g.stats.executions++;
        g.hud.notify(`EXECUTION  +${heal} VITALITY`, 'red');
        for (let i = 0; i < 3; i++) g.spawnPickup('orb', e.position.x + rand(-0.4, 0.4), e.position.y + 1.2, e.position.z + rand(-0.4, 0.4));
        if (Math.random() < 0.6) g.dropAmmo(e.position, 1);
      }
    }
    if (t >= x.dur) {
      L.visible = false; R.visible = false;
      g.weapons.setHidden(false);
      p.locked = false; p.invuln = 0.6;
      this.exec = null;
    }
  }
  startWrath() {
    const g = this.game, p = g.player;
    p.meter = 0; p.invuln = 1.2;
    this.wrath = { t: 0, fired: false };
    g.audio.play('wrathCharge', { important: true });
    g.slowmo(0.25, 0.45);
    g.hud.notify('INFERNAL WRATH', 'gold');
  }
  updateWrath(dt) {
    const g = this.game, p = g.player, w = this.wrath;
    w.t += dt;
    g.post.u.uWrath.value = Math.max(g.post.u.uWrath.value, w.t < 0.4 ? w.t / 0.4 : Math.max(0, 1 - (w.t - 0.4) / 1.2));
    if (!w.fired && w.t >= 0.4) {
      w.fired = true;
      const c = new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z);
      g.audio.play('wrath', { important: true });
      g.fx.explosion(c, 4.5, [1, 0.35, 0.08], { groundY: p.pos.y });
      for (let i = 0; i < 3; i++) setTimeout(() => g.fx.ring(c.x, p.pos.y + 0.15, c.z, 14 + i * 3, 0.6 + i * 0.15, 0xff3010), i * 90);
      g.impact({ power: 1, frames: 3, force: true, hold: 0.08, waveScale: 1.6 });
      g.lights.flash(c, 0xff4010, 200, 40, 0.6);
      g.post.u.uFlash.value = 0.5;
      g.combat.radial(c, 14, 380, { knockback: 16, stagger: true, noLOS: true, meterMult: 0, weapon: 'wrath', minFrac: 0.6 });
      // homing souls
      const targets = g.targets().filter((t) => t.alive && t.position.distanceTo(p.pos) < 45);
      for (let i = 0; i < 8; i++) {
        const tg = targets.length ? targets[i % targets.length] : null;
        const a = (i / 8) * Math.PI * 2;
        const vel = new THREE.Vector3(Math.cos(a) * 10, 9, Math.sin(a) * 10);
        g.projectiles.spawn({ type: 'wrathsoul', owner: 'player', pos: c.clone(), vel, radius: 0.25, damage: tg && tg.isBoss ? 70 : 90, life: 4, homing: tg, homingRate: 5, knockback: 4, weapon: 'wrath', meterMult: 0 });
      }
    }
    if (w.t > 2) this.wrath = null;
  }
}
