// PYRE ACOLYTE — robed cultist caster. Keeps distance, strafes, telegraphs and hurls fireballs.
import * as THREE from 'three';
import { Enemy } from './base.js';
import { rand, clamp } from '../../core/util.js';

export class Acolyte extends Enemy {
  constructor(game, x, y, z, opts) {
    super(game, x, y, z, opts);
    this.kind = 'acolyte'; this.name = 'Pyre Acolyte';
    this.radius = 0.48; this.height = 2.3; this.speed = 6.2; this.maxHp = 115; this.staggerFrac = 0.3; this.painThreshold = 35;
    this.castCount = 0; this.repositionT = 0;
    this.build();
    this.sphere(0, 1.2, 0, 0.5, 'body'); this.sphere(0, 1.95, -0.05, 0.25, 'head', 1.5); this.sphere(0, 0.5, 0, 0.45, 'body');
    this.init();
    this.attackCool = rand(1.2, 2.4);
  }
  build() {
    const M = this.game.materials;
    const robe = this.mat(M.fabric), trim = this.mat(M.gold), bone = this.mat(M.bone), skin = this.mat(M.skinPale);
    const m = this.model;
    this.float = this.joint(m, 0, 0, 0);
    this.part(this.float, new THREE.ConeGeometry(0.6, 1.7, 8, 1, true), robe, 0, 0.85, 0);
    this.part(this.float, new THREE.CylinderGeometry(0.62, 0.62, 0.06, 8), trim, 0, 0.05, 0, 0, 0, 0, false);
    const torso = this.torso = this.joint(this.float, 0, 1.45, 0);
    this.part(torso, new THREE.BoxGeometry(0.5, 0.55, 0.32), robe, 0, 0.15, 0);
    this.part(torso, new THREE.BoxGeometry(0.62, 0.12, 0.38), trim, 0, 0.42, 0, 0, 0, 0, false);
    this.part(torso, new THREE.BoxGeometry(0.08, 0.6, 0.02), trim, 0, 0.1, -0.17, 0, 0, 0, false);
    const head = this.head = this.joint(torso, 0, 0.55, 0);
    this.part(head, new THREE.ConeGeometry(0.24, 0.55, 6), robe, 0, 0.12, 0.03);
    this.part(head, new THREE.BoxGeometry(0.2, 0.26, 0.08), bone, 0, -0.02, -0.15);
    const eg = new THREE.SphereGeometry(0.028, 6, 4);
    this.part(head, eg, M.eyeGlow, -0.05, 0.02, -0.2, 0, 0, 0, false); this.part(head, eg, M.eyeGlow, 0.05, 0.02, -0.2, 0, 0, 0, false);
    this.part(head, new THREE.ConeGeometry(0.04, 0.38, 5), bone, -0.17, 0.22, 0.02, 0.2, 0, 0.7);
    this.part(head, new THREE.ConeGeometry(0.04, 0.38, 5), bone, 0.17, 0.22, 0.02, 0.2, 0, -0.7);
    const arm = (sx) => {
      const sh = this.joint(torso, sx * 0.3, 0.35, 0);
      this.part(sh, new THREE.CylinderGeometry(0.07, 0.13, 0.62, 6), robe, 0, -0.3, 0);
      const hand = this.joint(sh, 0, -0.62, 0);
      this.part(hand, new THREE.BoxGeometry(0.08, 0.12, 0.06), skin, 0, -0.04, 0);
      return { sh, hand };
    };
    this.armL = arm(-1); this.armR = arm(1);
    // casting orb
    this.orbMat = new THREE.MeshBasicMaterial({ color: 0xff7a20, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.orb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), this.orbMat);
    this.orb.position.set(0, 1.95, -0.55); this.orb.visible = false;
    m.add(this.orb);
  }
  aimPoint() { return new THREE.Vector3(this.position.x, this.position.y + 1.4, this.position.z); }
  onAlert() { this.game.audio.play('acolyteAlert', { pos: this.position, throttle: 0.5 }); }
  onPain() { this.orb.visible = false; }
  deathSound() { this.game.audio.play('acolyteDeath', { pos: this.position }); this.orb.visible = false; }
  onStagger() { this.orb.visible = false; }
  think(dt) {
    const p = this.player, d = this.distToPlayer;
    if (this.atk) {
      const a = this.atk; a.t += dt;
      this.stop(dt, 6); this.facePlayer(6, dt);
      const wind = 0.75 * Math.max(0.8, this.aggr);
      const k = clamp(a.t / wind, 0, 1);
      this.orb.visible = true; this.orb.scale.setScalar(0.3 + k * 1.1);
      this.orbMat.opacity = 0.6 + 0.4 * Math.sin(this.game.time * 30);
      if (Math.random() < 0.7) { const op = this.orb.getWorldPosition(new THREE.Vector3()); this.game.fx.fire(op, 0.5 + k * 0.6, 0.15); }
      if (this.canSee) a.last = p.pos.clone();
      if (a.t >= wind) {
        this.orb.visible = false;
        this.castCount++;
        const triple = this.castCount % 3 === 0;
        const origin = this.orb.getWorldPosition(new THREE.Vector3());
        const tgt = (a.last || p.pos).clone(); tgt.y += 1.1;
        const flight = origin.distanceTo(tgt) / 26;
        const lead = this.canSee ? 0.55 : 0;
        tgt.x += p.vel.x * flight * lead; tgt.z += p.vel.z * flight * lead;
        const dir = tgt.sub(origin).normalize();
        const shots = triple ? [-0.2, 0, 0.2] : [0];
        for (const off of shots) {
          const dd = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), off);
          this.game.projectiles.spawn({ type: 'fire', owner: 'enemy', pos: origin, vel: dd.multiplyScalar(26), radius: 0.34, damage: 12, life: 4, splash: { radius: 1.6, damage: 6 }, knockback: 3 });
        }
        this.game.audio.play('fireball', { pos: origin });
        this.atk = null; this.attackCool = rand(1.5, 2.5) * this.aggr;
      }
      return;
    }
    this.orb.visible = false;
    if (this.canSee && this.attackCool <= 0 && d < 40) {
      this.atk = { t: 0, interruptible: true };
      this.game.audio.play('acolyteCast', { pos: this.position });
      return;
    }
    this.repositionT -= dt;
    if (this.repositionT <= 0) { this.repositionT = rand(1.4, 3); this.strafeDir = Math.random() < 0.5 ? -1 : 1; }
    if (!this.canSee || d > 26) this.moveTo(p.pos.x, p.pos.z, this.speed, dt);
    else if (d < 9) {
      const ax = this.position.x - p.pos.x, az = this.position.z - p.pos.z, l = Math.hypot(ax, az) || 1;
      this.moveTo(this.position.x + (ax / l) * 6, this.position.z + (az / l) * 6, this.speed * 1.1, dt, false);
      this.facePlayer(6, dt);
    } else { this.strafe(this.speed * 0.8, dt, 15); this.facePlayer(6, dt); }
  }
  animate(dt) {
    const t = this.game.time;
    this.float.position.y = 0.12 + Math.sin(t * 2 + this.walkPhase) * 0.06;
    const k = 1 - Math.exp(-12 * dt);
    let aL = 0.2, aR = 0.2, tz = 0, hx = 0;
    if (this.atk) { const c = clamp(this.atk.t / 0.5, 0, 1); aL = 2.4 * c; aR = 2.4 * c; tz = 0; hx = -0.2 * c; this.armL.sh.rotation.z = -0.5 * c; this.armR.sh.rotation.z = 0.5 * c; }
    else { this.armL.sh.rotation.z = -0.1; this.armR.sh.rotation.z = 0.1; aL = 0.2 + Math.sin(t * 1.5) * 0.08; aR = 0.2 - Math.sin(t * 1.5) * 0.08; }
    if (this.state === 'stagger') { hx = 0.5 + Math.sin(t * 6) * 0.2; tz = Math.sin(t * 5) * 0.2; aL = 0; aR = 0; }
    this.armL.sh.rotation.x += (aL - this.armL.sh.rotation.x) * k;
    this.armR.sh.rotation.x += (aR - this.armR.sh.rotation.x) * k;
    this.torso.rotation.z += (tz - this.torso.rotation.z) * k;
    this.head.rotation.x += (hx - this.head.rotation.x) * k;
    this.float.rotation.x = -this.moveSpeed * 0.03;
  }
}
