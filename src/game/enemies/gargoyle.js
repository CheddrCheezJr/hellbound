// GARGOYLE — winged stone-hide flyer. Circles overhead, spits burning bile, telegraphs a screaming dive.
import * as THREE from 'three';
import { Enemy } from './base.js';
import { rand, clamp, yawTo, TAU } from '../../core/util.js';

const _ray = {};
export class Gargoyle extends Enemy {
  constructor(game, x, y, z, opts) {
    super(game, x, y, z, opts);
    this.kind = 'gargoyle'; this.name = 'Gargoyle';
    this.flying = true; this.radius = 0.55; this.height = 1.1; this.speed = 12.5; this.maxHp = 85; this.staggerFrac = 0.3; this.painThreshold = 30;
    this.orbitA = rand(0, TAU); this.orbitR = rand(10, 14); this.alt = rand(5, 7.5);
    this.flap = rand(0, 6);
    this.build();
    this.sphere(0, 0.55, 0, 0.55, 'body'); this.sphere(0, 0.75, -0.55, 0.24, 'head', 1.5);
    this.init();
    this.attackCool = rand(1.5, 3);
  }
  build() {
    const M = this.game.materials;
    const hide = this.mat(M.hide), stone = this.mat(M.statue), memb = this.mat(M.hide);
    memb.side = THREE.DoubleSide; memb.color = new THREE.Color(0x6a3a30);
    const m = this.model;
    const body = this.bodyJ = this.joint(m, 0, 0.55, 0);
    this.part(body, new THREE.BoxGeometry(0.5, 0.42, 0.85), stone, 0, 0, 0);
    this.part(body, new THREE.BoxGeometry(0.42, 0.3, 0.5), hide, 0, -0.18, 0.05);
    for (let i = 0; i < 4; i++) this.part(body, new THREE.ConeGeometry(0.04, 0.18, 4), M.bone, 0, 0.25, -0.3 + i * 0.2, -0.3, 0, 0, false);
    const head = this.headJ = this.joint(body, 0, 0.18, -0.48);
    this.part(head, new THREE.BoxGeometry(0.28, 0.24, 0.32), stone, 0, 0, -0.08);
    this.mouth = this.part(head, new THREE.BoxGeometry(0.18, 0.06, 0.12), new THREE.MeshBasicMaterial({ color: 0xff8a20 }), 0, -0.1, -0.2, 0, 0, 0, false);
    const eg = new THREE.SphereGeometry(0.03, 6, 4);
    this.part(head, eg, M.eyeGlow, -0.07, 0.05, -0.25, 0, 0, 0, false); this.part(head, eg, M.eyeGlow, 0.07, 0.05, -0.25, 0, 0, 0, false);
    this.part(head, new THREE.ConeGeometry(0.04, 0.3, 4), M.bone, -0.1, 0.17, 0.05, -0.8, 0, 0.3, false);
    this.part(head, new THREE.ConeGeometry(0.04, 0.3, 4), M.bone, 0.1, 0.17, 0.05, -0.8, 0, -0.3, false);
    // tail
    let prev = body;
    for (let i = 0; i < 4; i++) { const j = this.joint(prev, 0, 0, i === 0 ? 0.45 : 0.25); this.part(j, new THREE.BoxGeometry(0.12 - i * 0.02, 0.1 - i * 0.015, 0.28), stone, 0, 0, 0.12); prev = j; if (i === 0) this.tail = j; }
    // legs (tucked)
    for (const sx of [-1, 1]) { const l = this.joint(body, sx * 0.18, -0.25, 0.2); this.part(l, new THREE.BoxGeometry(0.1, 0.35, 0.12), hide, 0, -0.15, 0, 0.6, 0, 0); this.part(l, new THREE.ConeGeometry(0.03, 0.12, 4), M.bone, 0, -0.35, -0.1, Math.PI, 0, 0, false); }
    // wings
    const wing = (sx) => {
      const w = this.joint(body, sx * 0.24, 0.15, -0.1);
      const span = 1.6;
      this.part(w, new THREE.BoxGeometry(span, 0.06, 0.08), stone, sx * span / 2, 0, 0);
      for (let i = 0; i < 3; i++) this.part(w, new THREE.BoxGeometry(0.04, 0.03, 0.9 - i * 0.2), stone, sx * (0.5 + i * 0.5), 0, 0.42 - i * 0.05, 0, sx * 0.25 * i, 0, false);
      const g = new THREE.BufferGeometry();
      const v = new Float32Array([0, 0, 0, sx * span, 0, 0, sx * span * 0.95, 0, 0.75, 0, 0, 0, sx * span * 0.95, 0, 0.75, sx * 0.3, 0, 0.55]);
      g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.computeVertexNormals();
      this.part(w, g, memb, 0, -0.01, 0);
      return w;
    };
    this.wingL = wing(-1); this.wingR = wing(1);
  }
  aimPoint() { return new THREE.Vector3(this.position.x, this.position.y + 0.6, this.position.z); }
  onAlert() { this.game.audio.play('gargoyleScreech', { pos: this.position, throttle: 0.4 }); }
  deathSound() { this.game.audio.play('gargoyleScreech', { pos: this.position, volume: 0.7 }); }
  onStagger() { this.forceGravity = true; }
  canPain(dmg) { return dmg >= 30 && (!this.atk || this.atk.kind !== 'dive'); }
  update(dt) {
    super.update(dt);
    if (this.alive && !this.staggered && this.forceGravity && this.state !== 'executed') this.forceGravity = false;
  }
  think(dt) {
    const p = this.player, pos = this.position, phys = this.game.physics;
    if (this.atk) {
      const a = this.atk; a.t += dt;
      if (a.kind === 'spit') {
        this.hover(dt, 0.3); this.facePlayer(8, dt);
        if (a.t >= 0.5 * Math.max(0.8, this.aggr) && !a.done) {
          a.done = true;
          const origin = this.mouth.getWorldPosition(new THREE.Vector3());
          for (const off of [-0.06, 0.06]) {
            const tgt = new THREE.Vector3(p.pos.x + p.vel.x * 0.3, p.pos.y + 1.0, p.pos.z + p.vel.z * 0.3);
            const dir = tgt.sub(origin).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), off);
            this.game.projectiles.spawn({ type: 'acid', owner: 'enemy', pos: origin, vel: dir.multiplyScalar(30), radius: 0.24, damage: 9, life: 3 });
          }
          this.game.audio.play('gargoyleSpit', { pos: origin });
        }
        if (a.t >= 0.7) { this.atk = null; this.attackCool = rand(1.2, 2.2) * this.aggr; }
      } else if (a.kind === 'dive') {
        if (a.phase === 'windup') {
          this.vel.x *= 0.9; this.vel.z *= 0.9; this.vel.y = 1.5;
          this.facePlayer(10, dt);
          if (a.t >= 0.75 * Math.max(0.8, this.aggr)) {
            a.phase = 'dive'; a.t = 0;
            const tgt = new THREE.Vector3(p.pos.x, p.pos.y + 0.9, p.pos.z);
            a.dir = tgt.sub(pos).normalize();
          }
        } else if (a.phase === 'dive') {
          this.vel.copy(a.dir).multiplyScalar(32);
          this.facing = yawTo(a.dir.x, a.dir.z);
          if (!a.hit && this.playerNear(pos.x, pos.y + 0.5, pos.z, 1.2)) { a.hit = true; p.takeDamage(18, pos, { knockback: 9 }); }
          if (a.t >= 1.1 || this.body.hitWall || this.body.grounded) { a.phase = 'recover'; a.t = 0; if (this.body.grounded || this.body.hitWall) this.game.fx.dust(pos, null, 6); }
        } else {
          this.vel.y = 6; this.vel.x *= 0.92; this.vel.z *= 0.92;
          if (a.t >= 0.7) { this.atk = null; this.attackCool = rand(2, 3.5) * this.aggr; }
        }
      }
      return;
    }
    if (this.attackCool <= 0 && this.canSee) {
      const d = this.distToPlayer;
      if (d > 7 && d < 26 && Math.random() < 0.45) { this.atk = { kind: 'dive', phase: 'windup', t: 0, interruptible: true }; this.game.audio.play('gargoyleDive', { pos }); }
      else { this.atk = { kind: 'spit', t: 0, interruptible: true }; this.game.audio.play('gargoyleScreech', { pos, volume: 0.6 }); }
      return;
    }
    // orbit
    this.orbitA += dt * 0.5 * this.strafeDir;
    const tx = p.pos.x + Math.cos(this.orbitA) * this.orbitR, tz = p.pos.z + Math.sin(this.orbitA) * this.orbitR;
    // ground near the player's level (not a roof far above), and stay under any ceiling
    const gy = Math.max(phys.groundAt(tx, tz, p.pos.y + 4), p.pos.y);
    const ty = Math.min(gy + this.alt, phys.ceilingAt(tx, tz, gy + 0.5) - 1.6);
    const dx = tx - pos.x, dy = ty - pos.y, dz = tz - pos.z, d = Math.hypot(dx, dy, dz) || 1;
    const k = 1 - Math.exp(-2.5 * dt);
    this.vel.x += ((dx / d) * this.speed - this.vel.x) * k; this.vel.y += ((dy / d) * this.speed - this.vel.y) * k; this.vel.z += ((dz / d) * this.speed - this.vel.z) * k;
    // obstacle avoidance
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (hs > 0.1 && phys.raycast(pos.x, pos.y + 0.5, pos.z, this.vel.x / hs, 0, this.vel.z / hs, 3, _ray) < Infinity) { this.vel.y += 20 * dt; this.strafeDir *= Math.random() < 0.02 ? -1 : 1; }
    this.facePlayer(4, dt);
    if (this.body.hitWall && Math.random() < 0.05) this.strafeDir *= -1;
  }
  hover(dt, k) { this.vel.multiplyScalar(Math.exp(-3 * dt)); this.vel.y += Math.sin(this.game.time * 3) * k * dt; }
  idleThink(dt) { this.vel.multiplyScalar(Math.exp(-3 * dt)); }
  animate(dt) {
    const t = this.game.time;
    const fast = this.atk && this.atk.kind === 'dive' && this.atk.phase === 'dive';
    this.flap += dt * (fast ? 4 : this.staggered ? 3 : 9);
    const a = fast ? 0.6 : Math.sin(this.flap) * 0.7 + 0.1;
    if (this.flap % TAU < dt * 9 && !fast && this.distToPlayer < 30) this.game.audio.play('wingFlap', { pos: this.position, volume: 0.4, throttle: 0.2 });
    this.wingL.rotation.z = a; this.wingR.rotation.z = -a;
    this.wingL.rotation.y = fast ? -0.6 : 0; this.wingR.rotation.y = fast ? 0.6 : 0;
    this.bodyJ.rotation.x = fast ? -0.7 : this.atk && this.atk.kind === 'dive' ? 0.4 : -0.15;
    this.headJ.rotation.x = this.atk && this.atk.kind === 'spit' ? -0.5 : 0.1;
    this.tail.rotation.y = Math.sin(t * 3) * 0.3;
    if (this.staggered) { this.bodyJ.rotation.z = Math.sin(t * 9) * 0.3; }
    else this.bodyJ.rotation.z = 0;
    this.mouth.material.color.setHex(this.atk && this.atk.kind === 'spit' ? 0xffd040 : 0xff6010);
  }
}
