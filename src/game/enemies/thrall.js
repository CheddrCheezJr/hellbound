// THRALL — husk of a damned soldier. Rushes in, rears back (telegraph) and lunges with its arm-blade.
import * as THREE from 'three';
import { Enemy } from './base.js';
import { rand, clamp, damp } from '../../core/util.js';

export class Thrall extends Enemy {
  constructor(game, x, y, z, opts) {
    super(game, x, y, z, opts);
    this.kind = 'thrall'; this.name = 'Thrall';
    this.radius = 0.42; this.height = 1.85; this.speed = 8.2; this.maxHp = 75; this.staggerFrac = 0.38; this.painThreshold = 22;
    this.build();
    this.sphere(0, 1.05, 0, 0.42, 'body'); this.sphere(0, 1.62, -0.12, 0.24, 'head', 1.5); this.sphere(0, 0.45, 0, 0.3, 'body');
    this.init();
  }
  build() {
    const M = this.game.materials;
    const skin = this.mat(Math.random() < 0.5 ? M.skin : M.skinPale), iron = this.mat(M.rust), eye = M.eyeGlow, cloth = this.mat(M.fabric);
    this.eyeMat = eye;
    const m = this.model;
    const hips = this.hips = this.joint(m, 0, 0.92, 0);
    this.part(hips, new THREE.BoxGeometry(0.38, 0.2, 0.24), cloth, 0, 0, 0);
    const leg = (sx) => {
      const th = this.joint(hips, sx * 0.13, -0.05, 0);
      this.part(th, new THREE.BoxGeometry(0.14, 0.46, 0.15), skin, 0, -0.22, 0);
      const sh = this.joint(th, 0, -0.45, 0);
      this.part(sh, new THREE.BoxGeometry(0.11, 0.44, 0.12), skin, 0, -0.21, 0.01);
      this.part(sh, new THREE.BoxGeometry(0.13, 0.07, 0.24), skin, 0, -0.43, -0.05);
      return { th, sh };
    };
    this.legL = leg(-1); this.legR = leg(1);
    const torso = this.torso = this.joint(hips, 0, 0.06, 0);
    torso.rotation.x = -0.4;
    this.part(torso, new THREE.BoxGeometry(0.46, 0.56, 0.28), skin, 0, 0.3, 0);
    for (let i = 0; i < 3; i++) this.part(torso, new THREE.BoxGeometry(0.48, 0.035, 0.29), iron, 0, 0.14 + i * 0.12, 0, 0, 0, 0, false);
    for (let i = 0; i < 4; i++) this.part(torso, new THREE.ConeGeometry(0.035, 0.14, 4), M.bone, 0, 0.12 + i * 0.13, 0.16, -1.2, 0, 0, false);
    const head = this.head = this.joint(torso, 0, 0.6, -0.04);
    this.part(head, new THREE.BoxGeometry(0.25, 0.28, 0.27), skin, 0, 0.1, 0);
    this.jaw = this.part(head, new THREE.BoxGeometry(0.2, 0.07, 0.2), skin, 0, -0.06, -0.05, 0, 0, 0, false);
    const eg = new THREE.SphereGeometry(0.03, 6, 4);
    this.part(head, eg, eye, -0.06, 0.13, -0.14, 0, 0, 0, false); this.part(head, eg, eye, 0.06, 0.13, -0.14, 0, 0, 0, false);
    this.part(head, new THREE.ConeGeometry(0.03, 0.16, 4), M.bone, -0.1, 0.27, 0.0, 0.3, 0, 0.4, false);
    this.part(head, new THREE.ConeGeometry(0.03, 0.16, 4), M.bone, 0.1, 0.27, 0.0, 0.3, 0, -0.4, false);
    const arm = (sx, blade) => {
      const sh = this.joint(torso, sx * 0.3, 0.5, 0);
      this.part(sh, new THREE.BoxGeometry(0.11, 0.38, 0.11), skin, 0, -0.18, 0);
      const fa = this.joint(sh, 0, -0.36, 0);
      this.part(fa, new THREE.BoxGeometry(0.1, 0.34, 0.1), skin, 0, -0.16, 0);
      this.part(fa, new THREE.BoxGeometry(0.13, 0.08, 0.13), iron, 0, -0.06, 0, 0, 0, 0, false);
      if (blade) { this.part(fa, new THREE.BoxGeometry(0.03, 0.8, 0.13), iron, 0, -0.68, -0.02); this.part(fa, new THREE.ConeGeometry(0.07, 0.2, 4), iron, 0, -1.15, -0.02, Math.PI, 0, 0, false); }
      else for (let i = -1; i <= 1; i++) this.part(fa, new THREE.ConeGeometry(0.018, 0.16, 4), M.bone, i * 0.035, -0.4, -0.02, Math.PI, 0, 0, false);
      return { sh, fa };
    };
    this.armL = arm(-1, false); this.armR = arm(1, true);
  }
  onAlert() { this.game.audio.play('thrallAlert', { pos: this.position, throttle: 0.3 }); }
  onPain() { this.game.audio.play('thrallPain', { pos: this.position, throttle: 0.15 }); }
  deathSound() { this.game.audio.play('thrallDeath', { pos: this.position, throttle: 0.1 }); }
  idleThink(dt) { this.stop(dt); }
  think(dt) {
    const p = this.player, d = this.distToPlayer;
    if (this.atk) {
      const a = this.atk; a.t += dt;
      if (a.phase === 'windup') {
        this.stop(dt, 12); this.facePlayer(9, dt);
        if (a.t >= 0.55 * Math.max(0.8, this.aggr)) {
          a.phase = 'lunge'; a.t = 0;
          a.dx = -Math.sin(this.facing); a.dz = -Math.cos(this.facing);
          this.game.audio.play('thrallLunge', { pos: this.position });
        }
      } else if (a.phase === 'lunge') {
        this.vel.x = a.dx * 16; this.vel.z = a.dz * 16;
        if (!a.hit && this.playerNear(this.position.x + a.dx * 0.6, this.position.y + 1, this.position.z + a.dz * 0.6, 1.0)) {
          a.hit = true; p.takeDamage(14, this.position, { knockback: 6 });
        }
        if (a.t >= 0.3 || this.body.hitWall) { a.phase = 'recover'; a.t = 0; }
      } else if (a.phase === 'recover') {
        this.stop(dt, 8);
        if (a.t >= 0.55) { this.atk = null; this.attackCool = rand(0.45, 1.1) * this.aggr; }
      }
      return;
    }
    // dodge sidestep occasionally
    this.dodgeT = (this.dodgeT || 0) - dt;
    if (this.dodging > 0) { this.dodging -= dt; this.strafe(12, dt); return; }
    if (this.dodgeT <= 0) { this.dodgeT = rand(1.5, 3); if (d > 6 && d < 20 && this.canSee && Math.random() < 0.35) { this.dodging = 0.3; this.strafeDir = Math.random() < 0.5 ? -1 : 1; return; } }
    if (d < 5.2 && this.canSee && this.attackCool <= 0 && Math.abs(p.pos.y - this.position.y) < 2) {
      this.atk = { phase: 'windup', t: 0, interruptible: true };
      this.game.audio.play('thrallWindup', { pos: this.position });
      return;
    }
    if (d < 1.6) { this.stop(dt); this.facePlayer(8, dt); return; }
    this.moveTo(p.pos.x, p.pos.z, d > 12 ? 10.5 : this.speed, dt);
  }
  animate(dt) {
    const t = this.game.time;
    this.walkPhase += this.moveSpeed * dt * 1.7;
    const w = clamp(this.moveSpeed / 6, 0, 1), s = Math.sin(this.walkPhase);
    let tL = s * 0.75 * w, tR = -s * 0.75 * w;
    let aL = -s * 0.5 * w + 0.15, aR = s * 0.5 * w + 0.15, faL = -0.4, faR = -0.4, torsoX = -0.4 - w * 0.15, headX = 0.2;
    if (this.atk) {
      if (this.atk.phase === 'windup') { const k = clamp(this.atk.t / 0.4, 0, 1); aR = 2.9 * k; aL = 2.2 * k; faR = -0.6 * k; torsoX = -0.4 + 0.5 * k; headX = -0.3 * k; }
      else if (this.atk.phase === 'lunge') { aR = 0.9; aL = 1.1; faR = -0.1; torsoX = -0.9; headX = 0.3; tL = 0.9; tR = -0.6; }
      else { aR = 0.6; aL = 0.4; torsoX = -0.7; }
    } else if (this.state === 'stagger') {
      torsoX = -0.2 + Math.sin(t * 7) * 0.2; headX = 0.6 + Math.sin(t * 5) * 0.2; aL = 0.1; aR = 0.1; this.model.rotation.z = Math.sin(t * 6) * 0.12;
    } else if (this.state === 'pain') { torsoX = 0.1; headX = -0.4; }
    else if (!this.aware) { torsoX = -0.7; headX = 0.6 + Math.sin(t * 0.8) * 0.1; }
    if (this.state !== 'stagger') this.model.rotation.z = damp(this.model.rotation.z, 0, 10, dt);
    const k = 1 - Math.exp(-18 * dt);
    const L = (o, v) => { o.rotation.x += (v - o.rotation.x) * k; };
    L(this.legL.th, tL); L(this.legR.th, tR);
    L(this.legL.sh, -Math.max(0, s) * 0.9 * w); L(this.legR.sh, -Math.max(0, -s) * 0.9 * w);
    L(this.armL.sh, aL); L(this.armR.sh, aR); L(this.armL.fa, faL); L(this.armR.fa, faR);
    L(this.torso, torsoX); L(this.head, headX);
    this.hips.position.y = 0.92 + Math.abs(Math.cos(this.walkPhase)) * 0.05 * w;
    this.jaw.rotation.x = this.atk && this.atk.phase === 'windup' ? 0.5 : 0.1 + Math.sin(t * 3) * 0.05;
  }
}
