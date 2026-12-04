// PIT BRUTE — armoured giant. Ground smash with a jumpable shockwave, telegraphed charge (stuns on walls), swipe.
import * as THREE from 'three';
import { Enemy } from './base.js';
import { rand, clamp, yawTo } from '../../core/util.js';

export class Brute extends Enemy {
  constructor(game, x, y, z, opts) {
    super(game, x, y, z, opts);
    this.kind = 'brute'; this.name = 'Pit Brute';
    this.radius = 0.95; this.height = 3.2; this.speed = 5.2; this.maxHp = 480; this.staggerFrac = 0.22; this.mass = 4; this.big = true; this.painThreshold = 140;
    this.build();
    this.sphere(0, 2.1, 0, 0.95, 'body'); this.sphere(0, 1.1, 0, 0.75, 'body'); this.sphere(0, 2.95, -0.45, 0.35, 'head', 1.5);
    this.init();
    this.attackCool = rand(1, 2);
    this.stepAcc = 0;
  }
  build() {
    const M = this.game.materials;
    const hide = this.mat(M.hide), iron = this.mat(M.iron), rust = this.mat(M.rust), ember = this.mat(M.ember);
    const m = this.model;
    const hips = this.hips = this.joint(m, 0, 1.3, 0);
    this.part(hips, new THREE.BoxGeometry(0.95, 0.4, 0.6), rust, 0, 0, 0);
    const leg = (sx) => {
      const th = this.joint(hips, sx * 0.38, -0.1, 0);
      this.part(th, new THREE.BoxGeometry(0.38, 0.65, 0.4), hide, 0, -0.3, 0);
      const sh = this.joint(th, 0, -0.62, 0);
      this.part(sh, new THREE.BoxGeometry(0.34, 0.6, 0.36), iron, 0, -0.28, 0.02);
      this.part(sh, new THREE.BoxGeometry(0.42, 0.14, 0.55), iron, 0, -0.56, -0.08);
      return { th, sh };
    };
    this.legL = leg(-1); this.legR = leg(1);
    const torso = this.torso = this.joint(hips, 0, 0.15, 0);
    torso.rotation.x = -0.25;
    this.part(torso, new THREE.BoxGeometry(1.5, 1.15, 0.95), hide, 0, 0.62, 0);
    this.part(torso, new THREE.BoxGeometry(1.1, 0.5, 0.2), iron, 0, 0.75, -0.52);
    this.chest = this.part(torso, new THREE.BoxGeometry(0.5, 0.16, 0.05), ember, 0, 0.75, -0.63, 0, 0, 0, false);
    for (const sx of [-1, 1]) {
      this.part(torso, new THREE.BoxGeometry(0.6, 0.25, 0.8), iron, sx * 0.85, 1.22, 0, 0, 0, sx * -0.35);
      for (let i = 0; i < 3; i++) this.part(torso, new THREE.ConeGeometry(0.07, 0.4, 5), M.bone, sx * (0.7 + i * 0.15), 1.45, -0.2 + i * 0.2, 0, 0, sx * -0.5, false);
    }
    const head = this.head = this.joint(torso, 0, 1.25, -0.45);
    this.part(head, new THREE.BoxGeometry(0.5, 0.45, 0.48), hide, 0, 0.05, 0);
    this.part(head, new THREE.BoxGeometry(0.42, 0.14, 0.3), hide, 0, -0.2, -0.12);
    const eg = new THREE.SphereGeometry(0.05, 6, 4);
    this.eyeL = this.part(head, eg, M.eyeGlow, -0.12, 0.08, -0.25, 0, 0, 0, false); this.eyeR = this.part(head, eg, M.eyeGlow, 0.12, 0.08, -0.25, 0, 0, 0, false);
    this.part(head, new THREE.ConeGeometry(0.08, 0.6, 5), M.bone, -0.32, 0.3, -0.05, 0.3, 0, 1.0);
    this.part(head, new THREE.ConeGeometry(0.08, 0.6, 5), M.bone, 0.32, 0.3, -0.05, 0.3, 0, -1.0);
    const arm = (sx, maul) => {
      const sh = this.joint(torso, sx * 0.95, 1.0, 0);
      this.part(sh, new THREE.BoxGeometry(0.4, 0.75, 0.42), hide, 0, -0.35, 0);
      const fa = this.joint(sh, 0, -0.72, 0);
      this.part(fa, new THREE.BoxGeometry(0.42, 0.7, 0.45), iron, 0, -0.32, 0);
      if (maul) {
        this.part(fa, new THREE.BoxGeometry(0.08, 0.5, 0.08), iron, 0, -0.85, 0);
        this.part(fa, new THREE.BoxGeometry(0.8, 0.6, 0.65), rust, 0, -1.2, 0);
        for (const [x, z] of [[0.42, 0], [-0.42, 0], [0, 0.35], [0, -0.35]]) this.part(fa, new THREE.ConeGeometry(0.08, 0.3, 5), iron, x, -1.2, z, z ? Math.sign(z) * Math.PI / 2 : 0, 0, x ? -Math.sign(x) * Math.PI / 2 : 0, false);
      } else {
        this.part(fa, new THREE.BoxGeometry(0.5, 0.4, 0.5), hide, 0, -0.78, 0);
        for (let i = 0; i < 3; i++) this.part(fa, new THREE.TorusGeometry(0.26, 0.04, 4, 10), iron, 0, -0.2 - i * 0.15, 0, Math.PI / 2, 0, 0, false);
      }
      return { sh, fa };
    };
    this.armL = arm(-1, false); this.armR = arm(1, true);
  }
  aimPoint() { return new THREE.Vector3(this.position.x, this.position.y + 2.1, this.position.z); }
  damageMult(info) {
    let m = this.atk && this.atk.kind === 'stun' ? 1.5 : 1;
    if (info.dir && info.part !== 'head' && !info.explosive) {
      const fx = -Math.sin(this.facing), fz = -Math.cos(this.facing);
      const dot = -(info.dir.x * fx + info.dir.z * fz);
      if (dot > 0.4) { m *= 0.78; if (Math.random() < 0.2) this.game.audio.play('hitArmor', { pos: this.position, throttle: 0.1 }); }
      else if (dot < -0.4) m *= 1.25;
    }
    return m;
  }
  canPain(dmg, info) { return dmg >= this.painThreshold && info.heavy && (!this.atk || this.atk.kind === 'swipe'); }
  onAlert() { this.game.audio.play('bruteRoar', { pos: this.position, throttle: 0.5 }); }
  deathSound() { this.game.audio.play('bruteDeath', { pos: this.position }); }
  think(dt) {
    const p = this.player, d = this.distToPlayer, pos = this.position, g = this.game;
    if (this.atk) {
      const a = this.atk; a.t += dt;
      if (a.kind === 'smash') {
        this.stop(dt, 10);
        if (a.t < 0.6) this.facePlayer(2.5, dt);
        if (a.t >= 0.9 * Math.max(0.85, this.aggr) && !a.done) {
          a.done = true;
          const ip = this.forwardPoint(2.4); ip.y = pos.y;
          g.fx.explosion(new THREE.Vector3(ip.x, ip.y + 0.3, ip.z), 1.6, [1, 0.5, 0.15], { noRing: true });
          g.fx.debris(new THREE.Vector3(ip.x, ip.y + 0.3, ip.z), 6, g.materials.rock, 0.25, 6);
          g.audio.play('slam', { pos: ip });
          g.addTrauma(0.45, ip);
          if (ip.distanceTo(p.pos) < 16) g.impact({ power: 0.35, frames: 0, pos: ip, sound: false });
          if (this.playerNear(ip.x, ip.y + 0.5, ip.z, 3.0)) p.takeDamage(28, ip, { knockback: 10 });
          g.hazards.shockwave({ x: ip.x, y: ip.y, z: ip.z, speed: 17, maxR: 16, damage: 14, height: 0.6 });
        }
        if (a.t >= 2.0) { this.atk = null; this.attackCool = rand(1.2, 2.2) * this.aggr; }
      } else if (a.kind === 'charge') {
        if (a.phase === 'windup') {
          this.stop(dt, 10); this.facePlayer(3.5, dt);
          if (Math.random() < 0.4) g.fx.dust(this.forwardPoint(0.5), null, 1);
          if (a.t >= 0.85 * Math.max(0.85, this.aggr)) { a.phase = 'run'; a.t = 0; a.dx = p.pos.x - pos.x; a.dz = p.pos.z - pos.z; const l = Math.hypot(a.dx, a.dz) || 1; a.dx /= l; a.dz /= l; this.facing = yawTo(a.dx, a.dz); g.audio.play('bruteRoar', { pos, volume: 0.8 }); }
        } else if (a.phase === 'run') {
          this.vel.x = a.dx * 23; this.vel.z = a.dz * 23;
          this.stepAcc += dt; if (this.stepAcc > 0.2) { this.stepAcc = 0; g.audio.play('heavyStep', { pos, size: 1.1, chain: true }); g.addTrauma(0.08, pos); }
          if (!a.hit && this.playerNear(pos.x - Math.sin(this.facing) * 0.6, pos.y + 1, pos.z - Math.cos(this.facing) * 0.6, 1.5)) { a.hit = true; p.takeDamage(30, pos, { knockback: 16 }); }
          if (this.body.hitWall) {
            a.kind = 'stun'; a.t = 0; this.vel.set(0, 0, 0);
            g.audio.play('slam', { pos, size: 0.9 }); g.addTrauma(0.5, pos);
            g.fx.debris(this.forwardPoint(1.2).setY(pos.y + 2), 8, g.materials.stone, 0.3, 5);
            g.hud.notify('BRUTE STUNNED', 'gold', true);
          } else if (a.t >= 1.8) { this.atk = null; this.attackCool = rand(1, 2) * this.aggr; }
        }
      } else if (a.kind === 'stun') {
        this.stop(dt, 20);
        if (Math.random() < 0.2) g.fx.sparks(new THREE.Vector3(pos.x, pos.y + 3.2, pos.z), null, 2, [1, 0.9, 0.5], 3);
        if (a.t >= 2.2) { this.atk = null; this.attackCool = 0.8; }
      } else if (a.kind === 'swipe') {
        this.stop(dt, 10);
        if (a.t < 0.3) this.facePlayer(5, dt);
        if (a.t >= 0.45 * Math.max(0.85, this.aggr) && !a.done) {
          a.done = true; g.audio.play('axeWhoosh', { pos, volume: 0.6 });
          const dx = p.pos.x - pos.x, dz = p.pos.z - pos.z, dd = Math.hypot(dx, dz);
          const fx = -Math.sin(this.facing), fz = -Math.cos(this.facing);
          if (dd < 3.7 && (dx * fx + dz * fz) / (dd || 1) > 0.3 && Math.abs(p.pos.y - pos.y) < 2.5) p.takeDamage(20, pos, { knockback: 10 });
        }
        if (a.t >= 1.0) { this.atk = null; this.attackCool = rand(0.8, 1.6) * this.aggr; }
      }
      return;
    }
    if (this.attackCool <= 0 && this.canSee && Math.abs(p.pos.y - pos.y) < 3) {
      if (d < 3.4) { this.atk = { kind: 'swipe', t: 0 }; g.audio.play('bruteWindup', { pos, volume: 0.6 }); return; }
      if (d < 6.5) { this.atk = { kind: 'smash', t: 0, interruptible: false }; g.audio.play('bruteWindup', { pos }); return; }
      if (d > 8 && d < 32 && g.nav.lineWalkable(pos.x, pos.z, p.pos.x, p.pos.z, true)) { this.atk = { kind: 'charge', phase: 'windup', t: 0, interruptible: false }; g.audio.play('bruteSnort', { pos }); return; }
    }
    this.moveTo(p.pos.x, p.pos.z, this.speed, dt, true, 3);
    this.stepAcc += this.moveSpeed * dt;
    if (this.stepAcc > 1.6) { this.stepAcc = 0; g.audio.play('heavyStep', { pos, chain: true }); if (d < 15) g.addTrauma(0.05, pos); }
  }
  idleThink(dt) { this.stop(dt); }
  animate(dt) {
    const t = this.game.time, a = this.atk;
    this.walkPhase += this.moveSpeed * dt * 1.0;
    const w = clamp(this.moveSpeed / 4, 0, 1.5), s = Math.sin(this.walkPhase);
    let tL = s * 0.5 * w, tR = -s * 0.5 * w, aL = -s * 0.3 * w + 0.1, aR = s * 0.3 * w + 0.1, faL = -0.5, faR = -0.6, torsoX = -0.25, headX = 0;
    let eye = 1;
    if (a) {
      if (a.kind === 'smash') { const k = clamp(a.t / 0.7, 0, 1); if (!a.done) { aR = 3.0 * k; aL = 2.6 * k; faR = -0.4; torsoX = -0.25 + 0.35 * k; headX = -0.4 * k; } else { aR = 1.0; aL = 0.9; faR = 0; torsoX = -0.75; } eye = 2.5; }
      else if (a.kind === 'charge') { if (a.phase === 'windup') { torsoX = -0.6; headX = 0.3; aL = -0.3; aR = -0.3; tL = Math.sin(t * 12) * 0.4; eye = 3; } else { torsoX = -0.85; headX = 0.5; aL = -0.6; aR = -0.6; tL = Math.sin(t * 14) * 0.9; tR = -tL; } }
      else if (a.kind === 'stun') { torsoX = 0.2 + Math.sin(t * 4) * 0.1; headX = -0.6; aL = 0.1; aR = 0.1; eye = 0.2; }
      else if (a.kind === 'swipe') { const k = clamp(a.t / 0.45, 0, 1); aR = a.done ? 1.4 : 0.5; this.armR.sh.rotation.z = a.done ? 0.9 : -0.8 * k; torsoX = -0.4; }
    } else this.armR.sh.rotation.z += (0 - this.armR.sh.rotation.z) * 0.2;
    if (this.state === 'stagger') { torsoX = 0.15 + Math.sin(t * 5) * 0.15; headX = 0.5; aL = 0; aR = 0; eye = 0.4; }
    const k = 1 - Math.exp(-12 * dt);
    const L = (o, v) => { o.rotation.x += (v - o.rotation.x) * k; };
    L(this.legL.th, tL); L(this.legR.th, tR); L(this.legL.sh, -Math.max(0, s) * 0.6 * w); L(this.legR.sh, -Math.max(0, -s) * 0.6 * w);
    L(this.armL.sh, aL); L(this.armR.sh, aR); L(this.armL.fa, faL); L(this.armR.fa, faR); L(this.torso, torsoX); L(this.head, headX);
    this.hips.position.y = 1.3 + Math.abs(Math.cos(this.walkPhase)) * 0.06 * w;
    this.eyeL.scale.setScalar(eye); this.eyeR.scale.setScalar(eye);
    this.chest.material.emissiveIntensity = 2 + Math.sin(t * 4) * 0.8 + (a && a.kind === 'charge' ? 3 : 0);
  }
}
