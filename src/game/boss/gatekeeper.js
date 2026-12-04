// THE GATEKEEPER — Warden of the First Seal. Three phases, every attack telegraphed and avoidable.
import * as THREE from 'three';
import { Enemy } from '../enemies/base.js';
import { clamp, lerp, rand, angleWrap, yawTo, TAU } from '../../core/util.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeIn = (t) => Math.pow(clamp(t, 0, 1), 2.4);
const easeInOut = (t) => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

// per-phase tuning: windup multiplier, move speed, turn rate, rest between attacks
const PH = {
  1: { wind: 0.9, speed: 5.0, turn: 2.0, rest: [1.1, 1.8], recover: 1.1 },
  2: { wind: 0.74, speed: 6.6, turn: 2.7, rest: [0.7, 1.2], recover: 0.8 },
  3: { wind: 0.62, speed: 8.0, turn: 3.4, rest: [0.45, 0.9], recover: 0.55 },
};

export class Gatekeeper extends Enemy {
  constructor(game, x, y, z, opts = {}) {
    super(game, x, y, z, { ...opts, aware: true });
    this.kind = 'gatekeeper'; this.isBoss = true;
    this.name = 'THE GATEKEEPER'; this.title = 'Warden of the First Seal';
    this.arena = opts.arena;
    this.radius = 2.2; this.height = 9.5; this.mass = 60; this.big = true; this.anchored = true;
    this.maxHp = 6200; this.staggerFrac = 0;
    this.S = 1.15;
    this.phase = 1; this.mode = 'dormant'; this.modeT = 0;
    this.untargetable = true; this.barVisible = false; this.solid = true;
    this.posture = 0; this.lastMoves = []; this.moveCool = {};
    this.addT = 20; this.ventT = 6; this.lavaActive = false; this.stepAcc = 0;
    this.build();
    this.defineSpheres();
    this.init();
    this.model.scale.setScalar(this.S);
    this.attackCool = 2.5;
    this.pose = { kneel: 1, torsoX: -0.5, torsoY: 0, headX: 0.6, armR: { x: 0.3, y: 0, z: 0.2 }, armL: { x: 0.2, y: 0, z: -0.2 }, foreR: { x: -0.4, y: 0 }, foreL: { x: -0.6, y: 0 }, legLift: 0, crouch: 0 };
    this.tPose = JSON.parse(JSON.stringify(this.pose));
    this.applyPose(1);
  }

  // ------------------------------------------------------------------ model
  build() {
    const M = this.game.materials;
    const iron = this.ironMat = this.mat(M.iron), rust = this.mat(M.rust), hide = this.hideMat = this.mat(M.hide);
    const bone = this.mat(M.bone), gold = this.mat(M.gold), cloth = this.mat(M.cloth);
    this.coreMat = new THREE.MeshStandardMaterial({ color: 0x300800, emissive: 0xff4a10, emissiveIntensity: 2.5, roughness: 0.6 });
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xffa040 });
    this.edgeMat = new THREE.MeshStandardMaterial({ color: 0x401008, emissive: 0xff3a0a, emissiveIntensity: 0.4, roughness: 0.4, metalness: 0.8 });
    hide.emissive = new THREE.Color(0x000000); hide.userData.baseEmissive = hide.emissive.clone();
    this.armor = [];
    const m = this.model;
    const box = (p, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, armor = false) => { const o = this.part(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z, rx, ry, rz); if (armor) this.armor.push(o); return o; };
    const cone = (p, r, h, mat, x, y, z, rx = 0, ry = 0, rz = 0, seg = 6) => this.part(p, new THREE.ConeGeometry(r, h, seg), mat, x, y, z, rx, ry, rz);
    // hips & legs
    const hips = this.hips = this.joint(m, 0, 4.2, 0);
    box(hips, 2.6, 1.0, 1.7, rust, 0, 0, 0);
    for (let i = 0; i < 5; i++) box(hips, 0.55, 1.6, 0.12, cloth, -1.1 + i * 0.55, -1.0, -0.9, 0.12, 0, (i - 2) * 0.05);
    for (let i = 0; i < 5; i++) box(hips, 0.55, 1.4, 0.12, cloth, -1.1 + i * 0.55, -0.9, 0.9, -0.12, 0, (i - 2) * 0.05);
    const leg = (sx) => {
      const th = this.joint(hips, sx * 0.95, -0.25, 0);
      box(th, 1.0, 2.1, 1.1, hide, 0, -1.0, 0);
      box(th, 1.15, 1.0, 1.25, iron, 0, -0.5, 0, 0, 0, 0, true);
      const kn = this.joint(th, 0, -2.0, 0);
      box(kn, 0.95, 2.0, 1.05, iron, 0, -0.95, 0.05, 0, 0, 0, true);
      cone(kn, 0.22, 0.8, bone, 0, 0, -0.6, -Math.PI / 2);
      box(kn, 1.15, 0.45, 1.8, iron, 0, -1.95, -0.25);
      return { th, kn };
    };
    this.legL = leg(-1); this.legR = leg(1);
    // torso
    const torso = this.torso = this.joint(hips, 0, 0.4, 0);
    box(torso, 2.5, 1.2, 1.7, hide, 0, 0.6, 0);
    box(torso, 3.5, 2.4, 2.1, iron, 0, 2.1, 0, 0, 0, 0, true);
    box(torso, 2.0, 1.2, 0.3, rust, 0, 1.0, -0.9, 0, 0, 0, true);
    this.core = this.part(torso, new THREE.IcosahedronGeometry(0.55, 1), this.coreMat, 0, 2.0, -1.12, 0, 0, 0, false);
    this.coreHalo = this.part(torso, new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff3a10, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }), 0, 2.0, -1.15, 0, 0, 0, false);
    for (let i = 0; i < 4; i++) box(torso, 0.18, 0.12, 0.25, bone, -0.8 - i * 0.05, 1.4 + i * 0.32, -1.08, 0, 0, 0.5);
    for (let i = 0; i < 4; i++) box(torso, 0.18, 0.12, 0.25, bone, 0.8 + i * 0.05, 1.4 + i * 0.32, -1.08, 0, 0, -0.5);
    for (const sx of [-1, 1]) {
      box(torso, 1.6, 0.8, 1.9, iron, sx * 2.0, 3.25, 0, 0, 0, sx * -0.3, true);
      box(torso, 1.3, 0.5, 1.6, rust, sx * 2.25, 2.75, 0, 0, 0, sx * -0.5, true);
      for (let i = 0; i < 3; i++) cone(torso, 0.17, 1.1, bone, sx * (1.6 + i * 0.4), 3.85, -0.4 + i * 0.4, 0, 0, sx * -0.4);
    }
    // hanging chains on the chest
    for (let i = 0; i < 7; i++) box(torso, 0.1, 0.18, 0.1, iron, -1.2 + i * 0.4, 3.0 - Math.sin(i / 6 * Math.PI) * 1.2, -1.12);
    // head
    const head = this.head = this.joint(torso, 0, 3.4, -0.35);
    box(head, 1.1, 1.3, 1.2, iron, 0, 0.45, 0);
    box(head, 0.9, 0.45, 0.3, rust, 0, 0.0, -0.6);
    this.eyes = [];
    for (const sx of [-1, 1]) {
      this.eyes.push(this.part(head, new THREE.BoxGeometry(0.3, 0.08, 0.05), this.eyeMat, sx * 0.24, 0.55, -0.62, 0, 0, sx * -0.2, false));
      // great curved horns
      const h0 = this.joint(head, sx * 0.5, 0.9, 0.1); h0.rotation.set(-0.3, 0, sx * -1.0);
      this.part(h0, new THREE.CylinderGeometry(0.15, 0.24, 1.2, 6), bone, 0, 0.5, 0);
      const h1 = this.joint(h0, 0, 1.05, 0); h1.rotation.set(-0.5, 0, sx * 0.7);
      this.part(h1, new THREE.CylinderGeometry(0.09, 0.15, 1.1, 6), bone, 0, 0.5, 0);
      const h2 = this.joint(h1, 0, 1.0, 0); h2.rotation.set(-0.6, 0, sx * 0.4);
      cone(h2, 0.09, 0.9, bone, 0, 0.4, 0);
      (this.horns || (this.horns = [])).push(h0);
    }
    for (let i = 0; i < 5; i++) cone(head, 0.07, 0.5 + (i === 2 ? 0.3 : 0), gold, -0.4 + i * 0.2, 1.25, -0.4, -0.2);
    // arms
    const arm = (sx) => {
      const sh = this.joint(torso, sx * 2.05, 2.55, 0); sh.rotation.order = 'YXZ';
      box(sh, 0.9, 2.1, 0.95, hide, 0, -1.0, 0);
      const el = this.joint(sh, 0, -2.0, 0);
      box(el, 0.95, 1.9, 1.0, iron, 0, -0.9, 0, 0, 0, 0, true);
      cone(el, 0.15, 0.7, bone, sx * 0.5, -0.6, 0, 0, 0, sx * -Math.PI / 2);
      const hand = this.joint(el, 0, -1.9, 0);
      box(hand, 0.75, 0.6, 0.8, hide, 0, -0.15, 0);
      return { sh, el, hand };
    };
    this.armR = arm(1); this.armL = arm(-1);
    // the axe — haft continues the right forearm, double-bitted head near the end
    const axe = this.axe = this.joint(this.armR.hand, 0, -0.1, 0);
    this.part(axe, new THREE.CylinderGeometry(0.13, 0.15, 7.2, 8), M.wood, 0, -2.6, 0, 0, 0, 0, false);
    for (let i = 0; i < 4; i++) this.part(axe, new THREE.CylinderGeometry(0.18, 0.18, 0.18, 8), iron, 0, -0.6 - i * 1.5, 0, 0, 0, 0, false);
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, -0.7); bladeShape.lineTo(1.0, -1.25); bladeShape.quadraticCurveTo(2.15, 0, 1.0, 1.25); bladeShape.lineTo(0, 0.7); bladeShape.lineTo(0, -0.7);
    const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 });
    bladeGeo.translate(0, 0, -0.08);
    for (const s of [1, -1]) {
      const b = this.part(axe, bladeGeo, iron, 0, -5.4, 0, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2, 0, false);
      b.scale.set(s > 0 ? 1.15 : 0.85, 1, 1);
      const e = this.part(axe, new THREE.BoxGeometry(0.06, 2.1, 0.05), this.edgeMat, 0, -5.4, s * 2.0 * (s > 0 ? 1.0 : 0.78), 0, 0, 0, false);
      e.scale.y = s > 0 ? 1.1 : 0.85;
    }
    cone(axe, 0.2, 1.2, iron, 0, -6.6, 0, Math.PI);
    this.axeTip = this.joint(axe, 0, -5.4, -1.8);
    this.axeMid = this.joint(axe, 0, -3.5, 0);
    // left hand chain
    this.chainLinks = [];
    for (let i = 0; i < 6; i++) this.chainLinks.push(this.part(this.armL.hand, new THREE.TorusGeometry(0.16, 0.05, 4, 8), iron, 0, -0.5 - i * 0.28, 0, 0, i % 2 ? Math.PI / 2 : 0, 0, false));
    this.hookMesh = this.part(this.armL.hand, new THREE.ConeGeometry(0.35, 0.9, 4), iron, 0, -2.4, 0, Math.PI, 0, 0, false);
    // chain line used during the hook throw
    this.chainLine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 5).translate(0, 0.5, 0).rotateX(Math.PI / 2), M.iron);
    this.chainLine.visible = false; this.chainLine.frustumCulled = false;
    this.game.scene.add(this.chainLine);
    // flames attached in phase 3
    this.flamePoints = [this.head, this.armR.sh, this.armL.sh, this.axeTip, this.torso];
  }
  defineSpheres() {
    const S = (anchor, ox, oy, oz, r, part = 'body', mult = 1) => this.sphereDefs.push({ anchor, ox, oy, oz, r, part, mult });
    S(this.legL.kn, 0, -1.0, 0, 0.8, 'leg', 0.85); S(this.legR.kn, 0, -1.0, 0, 0.8, 'leg', 0.85);
    S(this.legL.th, 0, -1.0, 0, 0.85, 'leg', 0.85); S(this.legR.th, 0, -1.0, 0, 0.85, 'leg', 0.85);
    S(this.hips, 0, 0, 0, 1.35);
    S(this.torso, 0, 1.0, 0, 1.4); S(this.torso, 0, 2.4, 0, 1.75);
    S(this.torso, 0, 2.0, -1.1, 0.6, 'core', 1.0);
    S(this.head, 0, 0.45, 0, 0.8, 'head', 1.6);
    S(this.armR.sh, 0, -1.0, 0, 0.62); S(this.armR.el, 0, -1.0, 0, 0.62);
    S(this.armL.sh, 0, -1.0, 0, 0.62); S(this.armL.el, 0, -1.0, 0, 0.62);
  }
  updateSpheres() {
    if (!this.hitSpheres.length) return;
    this.group.updateMatrixWorld(true);
    for (let i = 0; i < this.sphereDefs.length; i++) {
      const d = this.sphereDefs[i], h = this.hitSpheres[i];
      _v.set(d.ox, d.oy, d.oz).applyMatrix4(d.anchor.matrixWorld);
      h.x = _v.x; h.y = _v.y; h.z = _v.z; h.r = d.r * this.S;
    }
  }
  aimPoint() { this.torso.updateMatrixWorld(true); return _w.set(0, 2.0, 0).applyMatrix4(this.torso.matrixWorld).clone(); }
  corePos(out = new THREE.Vector3()) { this.core.updateMatrixWorld(true); return this.core.getWorldPosition(out); }
  get P() { return PH[this.phase]; }
  get W() { return this.P.wind * Math.max(0.8, this.aggr); }

  // ------------------------------------------------------------------ damage
  takeDamage(amount, info = {}) {
    if (!this.alive || this.untargetable) return null;
    if (this.mode === 'transition' || this.mode === 'downed' || this.mode === 'finisher' || this.mode === 'intro') {
      this.flash = 0.4; if (info.point) this.game.fx.sparks(info.point, null, 4, [1, 0.8, 0.4], 4);
      return { dealt: 0, killed: false };
    }
    let mult = 1;
    if (info.part === 'core') mult = this.mode === 'stagger' ? 2.0 : 1.3;
    if (this.mode === 'stagger') mult *= 1.4;
    else if (this.atk && this.atk.vulnerable) mult *= 1.25;
    const dmg = amount * mult;
    const floor = this.phase === 1 ? this.maxHp * 0.66 : this.phase === 2 ? this.maxHp * 0.33 : 0;
    const before = this.hp;
    this.hp = Math.max(floor, this.hp - dmg);
    const dealt = before - this.hp;
    this.flash = Math.min(1, this.flash + 0.5);
    if (info.part === 'core' && info.point) this.game.fx.sparks(info.point, null, 6, [1, 0.5, 0.15], 6);
    if (this.mode !== 'stagger') this.posture += dealt;
    if (this.hp <= floor + 0.01) {
      if (this.phase < 3) this.startTransition(this.phase + 1);
      else this.startDowned();
    } else if (this.mode === 'fight' && this.posture > this.maxHp * 0.13 && (!this.atk || !this.atk.committed)) this.startStagger();
    return { dealt, killed: false };
  }
  canExecute() { return false; }
  canFinish() { return this.alive && this.mode === 'downed' && this.game.player.pos.distanceTo(this.position) < 11 + this.radius; }

  // ------------------------------------------------------------------ flow
  startIntro() {
    if (this.mode !== 'dormant') return;
    this.mode = 'intro'; this.modeT = 0;
    this.game.onBossIntro(this);
  }
  beginFight() {
    this.mode = 'fight'; this.untargetable = false; this.barVisible = true; this.attackCool = 1.2;
    this.game.onBossPhase(this, 1);
  }
  startTransition(n) {
    this.clearAttack();
    this.mode = 'transition'; this.modeT = 0; this.nextPhase = n; this.posture = 0;
    this.game.audio.play('bossRoar', { pos: this.position, dur: n === 3 ? 3.4 : 2.6, important: true, ref: 30 });
    if (n === 3) this.game.audio.play('transform', { important: true });
    this.game.hud.notify(n === 2 ? 'THE GATEKEEPER RAGES' : 'THE GATEKEEPER UNCHAINS ITS FLAME', 'red', false);
  }
  startStagger() {
    this.clearAttack();
    this.mode = 'stagger'; this.modeT = 0; this.posture = 0;
    this.game.audio.play('staggered', { pos: this.position, volume: 1, important: true });
    this.game.audio.play('bossRoar', { pos: this.position, dur: 1.2, volume: 0.6 });
    this.game.hud.notify('THE GATEKEEPER FALTERS — STRIKE THE CORE', 'gold', true);
    this.game.impact({ power: 0.85, pos: this.corePos(new THREE.Vector3()), force: true });
  }
  startDowned() {
    this.clearAttack();
    this.mode = 'downed'; this.modeT = 0; this.hp = 0.0001;
    this.game.audio.play('bossRoar', { pos: this.position, dur: 2.0, important: true });
    this.game.hud.notify('THE GATEKEEPER KNEELS — [F] EXECUTE', 'gold', false);
    this.game.addTrauma(0.6);
    this.game.slowmo(0.4, 0.6);
    this.game.onBossDowned(this);
  }
  clearAttack() {
    if (this.atk) { for (const t of this.atk.teles || []) t.remove(); }
    this.atk = null; this.chainLine.visible = false; this.hookMesh.visible = true;
  }

  // ------------------------------------------------------------------ update
  update(dt) {
    if (!this.alive) return;
    const g = this.game;
    this.flash = Math.max(0, this.flash - dt * 6);
    this.modeT += dt;
    const p = g.player;
    this.distToPlayer = Math.hypot(p.pos.x - this.position.x, p.pos.z - this.position.z);
    const tp = this.tPose;
    switch (this.mode) {
      case 'dormant': this.setRestPose(true); this.stop(dt); break;
      case 'intro': this.updateIntro(dt); break;
      case 'fight': this.updateFight(dt); break;
      case 'stagger': {
        this.stop(dt, 20);
        this.kneelPose(0.75);
        const dur = this.phase === 1 ? 3.2 : this.phase === 2 ? 2.7 : 2.2;
        if (Math.random() < 0.3) g.fx.sparks(this.corePos(_v), null, 2, [1, 0.6, 0.2], 4);
        if (this.modeT > dur) { this.mode = 'fight'; this.attackCool = 0.4; g.audio.play('bossRoar', { pos: this.position, dur: 1.0, volume: 0.7 }); }
        break;
      }
      case 'transition': this.updateTransition(dt); break;
      case 'downed': {
        this.stop(dt, 20); this.kneelPose(1);
        tp.headX = 0.5 + Math.sin(g.time * 2) * 0.05;
        if (Math.random() < 0.5) g.fx.fire(this.corePos(_v), 1.2, 0.5);
        break;
      }
      case 'finisher': this.updateFinisher(dt); break;
    }
    // environmental systems during the fight
    if (this.mode === 'fight' || this.mode === 'stagger') this.updateArena(dt);
    if (this.lavaActive) this.updateLava(dt);
    this.finish(dt);
  }
  finish(dt) {
    const g = this.game;
    if (!this.leaping) {
      this.vel.y -= 30 * dt;
      g.physics.moveCharacter(this.body, dt);
      // keep inside the arena
      const a = this.arena;
      if (a) {
        const dx = this.position.x - a.cx, dz = this.position.z - a.cz, d = Math.hypot(dx, dz), max = a.r - this.radius - 1;
        if (d > max) { this.position.x = a.cx + dx / d * max; this.position.z = a.cz + dz / d * max; }
        if (this.position.y < a.y - 2) this.position.y = a.y;
      }
    }
    this.animate(dt);
    this.group.position.copy(this.position);
    this.group.rotation.y = this.facing;
    this.updateSpheres();
    const f = this.flash * 0.35;
    const stag = this.mode === 'stagger' ? 0.5 + 0.5 * Math.sin(g.time * 12) : 0;
    for (const m of this.mats) {
      if (!m.emissive) continue;
      if (m === this.hideMat && this.phase === 3) continue;
      m.emissive.setRGB(f + stag * 0.4, f * 0.75 + stag * 0.15, f * 0.6);
      m.emissiveIntensity = 1;
    }
    const coreGlow = this.mode === 'stagger' ? 4 + Math.sin(g.time * 14) * 1.5 : this.mode === 'downed' ? 5 : (this.atk && this.atk.vulnerable ? 3.4 : 1.6 + this.phase * 0.4);
    this.coreMat.emissiveIntensity += (coreGlow - this.coreMat.emissiveIntensity) * Math.min(1, dt * 8);
    this.coreHalo.material.opacity = 0.08 + this.coreMat.emissiveIntensity * 0.03;
  }

  // ------------------------------------------------------------------ intro cinematic
  updateIntro(dt) {
    const g = this.game, t = this.modeT, tp = this.tPose;
    this.facing = angleWrap(this.facing + angleWrap(this.yawToPlayer() - this.facing) * Math.min(1, dt * 1.5));
    if (t < 1.4) { this.kneelPose(1); tp.headX = 0.7; if (Math.random() < 0.4) g.fx.dust(_v.set(this.position.x + rand(-3, 3), this.position.y + 0.2, this.position.z + rand(-3, 3)), null, 2); }
    else if (t < 3.2) {
      if (!this._introA) { this._introA = true; g.audio.play('axeRaise', { pos: this.position, ref: 20 }); g.addTrauma(0.3); }
      const k = easeInOut((t - 1.4) / 1.8);
      this.kneelPose(1 - k); tp.headX = lerp(0.7, -0.3, k);
      tp.armR.x = lerp(0.3, 0.6, k);
    } else if (t < 5.6) {
      if (!this._introB) { this._introB = true; g.audio.play('bossRoar', { pos: this.position, dur: 2.8, important: true, ref: 40 }); g.addTrauma(0.7); g.lights.flash(this.corePos(_v), 0xff3010, 120, 40, 1.2); g.post.u.uFlash.value = 0.25; }
      this.setRestPose(false);
      tp.headX = -0.55; tp.torsoX = 0.25; tp.armR.x = 1.2; tp.armR.z = 0.9; tp.armL.x = 1.0; tp.armL.z = -0.9; tp.foreR.x = -0.6; tp.foreL.x = -0.8;
      if (Math.random() < 0.7) g.fx.sparks(this.corePos(_v), null, 2, [1, 0.5, 0.2], 6);
      g.trauma = Math.max(g.trauma, 0.35);
    } else { this.setRestPose(false); if (t > 6.0) { g.endBossIntro(this); this.beginFight(); } }
    this.stop(dt);
  }

  // ------------------------------------------------------------------ fight loop
  updateFight(dt) {
    const g = this.game, p = g.player, P = this.P;
    for (const k in this.moveCool) this.moveCool[k] -= dt;
    if (this.atk) { this.updateAttack(dt); return; }
    this.setRestPose(false);
    this.attackCool -= dt;
    const d = this.distToPlayer;
    const yawErr = Math.abs(angleWrap(this.yawToPlayer() - this.facing));
    if (this.attackCool <= 0 && p.alive) { if (this.chooseAttack(d, yawErr)) return; }
    // approach / circle
    const want = this.phase === 1 ? 6 : 7;
    if (d > want) this.moveTo(p.pos.x, p.pos.z, P.speed, dt, true, P.turn);
    else { this.stop(dt, 6); this.facePlayer(P.turn, dt); }
    this.stepAcc += this.moveSpeed * dt;
    if (this.stepAcc > 3.2) { this.stepAcc = 0; this.footstep(); }
  }
  footstep() { const g = this.game; g.audio.play('bossStep', { pos: this.position, ref: 14 }); if (this.distToPlayer < 30) g.addTrauma(0.08 + (this.phase - 1) * 0.03); g.fx.dust(_v.set(this.position.x, this.position.y + 0.2, this.position.z), null, 4); }
  pick(list) {
    let total = 0; for (const o of list) total += o.w; let r = Math.random() * total;
    for (const o of list) { r -= o.w; if (r <= 0) return o.k; } return list[list.length - 1].k;
  }
  chooseAttack(d, yawErr) {
    const ph = this.phase, options = [];
    const ok = (k) => !(this.moveCool[k] > 0) && !(this.lastMoves.length >= 2 && this.lastMoves[0] === k && this.lastMoves[1] === k);
    const behind = yawErr > 1.9;
    if (d < 7.5 && ok('stomp') && (behind || Math.random() < 0.6)) options.push({ k: 'stomp', w: behind ? 6 : 2 });
    if (!behind) {
      if (d < 11.5 && d > 2 && ok('sweep')) options.push({ k: ph === 3 ? 'fireSweep' : 'sweep', w: 3 });
      if (d < 14 && ok('slam')) options.push({ k: 'slam', w: ph === 1 ? 3 : 2 });
      if (ph >= 2 && d < 11 && ok('combo')) options.push({ k: 'combo', w: 2.5 });
      if (ph >= 2 && d > 8 && d < 38 && ok('hook')) options.push({ k: 'hook', w: 2 });
      if (ph >= 2 && d > 12 && ok('fissure')) options.push({ k: 'fissure', w: ph === 3 ? 2.5 : 1.5 });
    }
    if (((ph >= 2 && d > 12) || (ph === 1 && d > 19)) && ok('leap')) options.push({ k: ph === 3 && Math.random() < 0.5 ? 'tripleLeap' : 'leap', w: 3 });
    if (ph === 3 && ok('rain') && d > 5) options.push({ k: 'rain', w: 1.6 });
    if (!options.length) return false;
    const k = this.pick(options);
    this.startAttack(k);
    return true;
  }
  startAttack(k) {
    const base = k === 'fireSweep' ? 'sweep' : k === 'tripleLeap' ? 'leap' : k;
    this.lastMoves.unshift(base); this.lastMoves.length = Math.min(this.lastMoves.length, 3);
    const cd = { stomp: 4, sweep: 2.5, slam: 3, combo: 7, hook: 9, fissure: 8, leap: 7, rain: 18 };
    this.moveCool[base] = (cd[base] || 3) * (this.phase === 3 ? 0.8 : 1);
    this.atk = { kind: k, t: 0, step: 0, teles: [], committed: true };
    this.stop(0.1, 0);
    this['begin_' + (k === 'fireSweep' ? 'sweep' : k === 'tripleLeap' ? 'leap' : k)](this.atk);
  }
  endAttack(extraRest = 0) {
    const P = this.P;
    for (const t of this.atk.teles) t.remove();
    this.atk = null;
    this.attackCool = rand(P.rest[0], P.rest[1]) * this.aggr + extraRest;
  }
  updateAttack(dt) {
    const a = this.atk;
    a.t += dt;
    this['tick_' + (a.kind === 'fireSweep' ? 'sweep' : a.kind === 'tripleLeap' ? 'leap' : a.kind)](a, dt);
  }
  forward(out = _v) { return out.set(-Math.sin(this.facing), 0, -Math.cos(this.facing)); }
  playerFeet() { return this.game.player.pos.y - (this.arena ? this.arena.y : this.position.y); }
  hitPlayer(dmg, from, kb) { this.game.player.takeDamage(dmg, from, { knockback: kb }); }

  // ---- SWEEP: wide horizontal cleave across the front. Dash out, get inside, or jump the low blade.
  begin_sweep(a) {
    a.dir = Math.random() < 0.5 ? 1 : -1; // 1 = right-to-left
    a.wind = 1.05 * this.W; a.swing = 0.32; a.r0 = 2.6; a.r1 = 11.5; a.arc = 2.9;
    a.tele = this.game.fx.telegraph({ shape: 'sector', x: this.position.x, y: this.position.y, z: this.position.z, rotY: this.facing, inner: a.r0, outer: a.r1, arc: a.arc, duration: a.wind, color: 0xff3a0a });
    a.teles.push(a.tele);
    this.game.audio.play('axeScrape', { pos: this.position, dur: a.wind, ref: 16 });
  }
  tick_sweep(a, dt) {
    const g = this.game, tp = this.tPose;
    this.stop(dt, 12);
    if (a.t < a.wind * 0.55) this.facePlayer(this.P.turn * 0.8, dt);
    a.tele.group.position.set(this.position.x, this.position.y + 0.06, this.position.z); a.tele.group.rotation.y = this.facing;
    const k = (a.t - a.wind) / a.swing;
    this.setRestPose(false);
    tp.armR.x = 1.05; tp.foreR.y = Math.PI / 2 * a.dir; tp.foreR.x = -0.15;
    if (a.t < a.wind) { const w = easeOut(a.t / (a.wind * 0.7)); tp.armR.y = -1.5 * a.dir * w; tp.torsoY = -0.5 * a.dir * w; tp.armR.z = 0.5 * w; tp.crouch = 0.3 * w; }
    else if (k <= 1) {
      if (!a.whoosh) { a.whoosh = true; g.audio.play('axeWhoosh', { pos: this.position, volume: 1.2, ref: 18 }); a.tele.remove(); a.prevAng = -a.arc / 2 * a.dir; }
      const e = easeInOut(k);
      tp.armR.y = lerp(-1.5, 1.5, e) * a.dir; tp.torsoY = lerp(-0.5, 0.5, e) * a.dir; tp.armR.z = 0.3; tp.crouch = 0.3;
      // analytic blade sweep through the telegraphed sector
      const ang = lerp(-a.arc / 2, a.arc / 2, e) * a.dir;
      if (!a.hit) {
        const p = g.player.pos, dx = p.x - this.position.x, dz = p.z - this.position.z, d = Math.hypot(dx, dz);
        const rel = angleWrap(yawTo(dx, dz) - this.facing);
        const lo = Math.min(a.prevAng, ang) - 0.08, hi = Math.max(a.prevAng, ang) + 0.08;
        if (d > a.r0 - 0.4 && d < a.r1 + 0.4 && rel >= lo && rel <= hi && this.playerFeet() < 1.35) {
          a.hit = true; this.hitPlayer(26, this.position, 15);
          g.fx.sparks(_v.set(p.x, p.y + 1, p.z), null, 10, [1, 0.5, 0.2], 6);
        }
      }
      // sparks where the blade scrapes the floor
      const bx = this.position.x - Math.sin(this.facing + ang) * 8.5, bz = this.position.z - Math.cos(this.facing + ang) * 8.5;
      g.fx.sparks(_v.set(bx, this.position.y + 0.3, bz), null, 3, [1, 0.6, 0.25], 6);
      if (a.kind === 'fireSweep' && !a.waves && k > 0.15) {
        a.waves = true;
        for (let i = 0; i < 7; i++) {
          const aa = this.facing + lerp(-a.arc / 2, a.arc / 2, i / 6);
          const dir = new THREE.Vector3(-Math.sin(aa), 0, -Math.cos(aa));
          g.projectiles.spawn({ type: 'firewave', owner: 'enemy', pos: new THREE.Vector3(this.position.x + dir.x * 4, this.position.y + 0.4, this.position.z + dir.z * 4), vel: dir.multiplyScalar(15), radius: 0.75, damage: 16, life: 1.7, lowHeight: 0.35, ignoreWalls: true, reflectable: false, knockback: 6 });
        }
      }
      a.prevAng = ang;
    } else {
      tp.armR.y = 1.5 * a.dir; tp.torsoY = 0.5 * a.dir;
      if (a.t > a.wind + a.swing + 0.6 * this.P.recover) {
        if (this.phase >= 2 && !a.back && a.kind !== 'fireSweep' && Math.random() < 0.35) { a.back = true; a.dir *= -1; a.t = a.wind * 0.5; a.hit = false; a.whoosh = false; a.tele = g.fx.telegraph({ shape: 'sector', x: this.position.x, y: this.position.y, z: this.position.z, rotY: this.facing, inner: a.r0, outer: a.r1, arc: a.arc, duration: a.wind * 0.5, color: 0xff3a0a }); a.teles.push(a.tele); g.audio.play('axeScrape', { pos: this.position, dur: 0.5 }); return; }
        this.endAttack();
      }
    }
  }

  // ---- SLAM: overhead axe strike along a line + jumpable shockwave. Axe sticks: punish window.
  begin_slam(a) {
    a.wind = 1.3 * this.W; a.len = 13; a.width = 3.4;
    a.tele = this.game.fx.telegraph({ shape: 'rect', x: this.position.x, y: this.position.y, z: this.position.z, rotY: this.facing, width: a.width, length: a.len, offset: 1.5, duration: a.wind, color: 0xff2a0a });
    a.teles.push(a.tele);
    this.game.audio.play('axeRaise', { pos: this.position, ref: 16 });
  }
  slamImpactPoint(dist = 8.5) { return this.forwardPoint(dist, new THREE.Vector3()); }
  tick_slam(a, dt) {
    const g = this.game, tp = this.tPose;
    this.stop(dt, 12);
    if (a.t < a.wind * 0.6) this.facePlayer(this.P.turn, dt);
    a.tele.group.position.set(this.position.x, this.position.y + 0.06, this.position.z); a.tele.group.rotation.y = this.facing;
    this.setRestPose(false);
    const strike = 0.16;
    if (a.t < a.wind) {
      const w = easeOut(a.t / (a.wind * 0.75));
      tp.armR.x = lerp(0.3, 3.35, w); tp.armL.x = lerp(0.2, 3.0, w); tp.armL.z = -0.3; tp.armR.z = 0.15;
      tp.torsoX = lerp(0, 0.3, w); tp.headX = -0.3 * w; tp.foreR.x = -0.2;
    } else if (a.t < a.wind + strike) {
      const k = easeIn((a.t - a.wind) / strike);
      tp.armR.x = lerp(3.35, 0.95, k); tp.armL.x = lerp(3.0, 0.9, k); tp.torsoX = lerp(0.3, -0.55, k); tp.crouch = 0.5 * k;
    } else {
      tp.armR.x = 0.95; tp.armL.x = 0.9; tp.torsoX = -0.55; tp.crouch = 0.5; tp.headX = 0.2;
      if (!a.done) {
        a.done = true; a.tele.remove();
        const ip = this.slamImpactPoint(8.5); ip.y = this.position.y;
        g.audio.play('slam', { pos: ip, size: 1.6, important: true }); g.addTrauma(0.6, ip); this.quake(ip, 0.6);
        g.fx.explosion(_v.set(ip.x, ip.y + 0.4, ip.z), 2.4, [1, 0.45, 0.12], { noRing: true });
        g.fx.debris(_v.set(ip.x, ip.y + 0.5, ip.z), 12, g.materials.rock, 0.35, 8);
        g.fx.ring(ip.x, ip.y + 0.1, ip.z, 6, 0.4);
        g.lights.flash(_v.set(ip.x, ip.y + 2, ip.z), 0xff5a1a, 80, 25, 0.35);
        // rect hit test
        const p = g.player.pos, dx = p.x - this.position.x, dz = p.z - this.position.z;
        const fx = -Math.sin(this.facing), fz = -Math.cos(this.facing);
        const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
        if (along > 1.2 && along < 1.5 + a.len + 0.4 && side < a.width / 2 + 0.4 && this.playerFeet() < 3) this.hitPlayer(40, ip, 14);
        g.hazards.shockwave({ x: ip.x, y: ip.y, z: ip.z, speed: 18 + this.phase * 2, maxR: 18 + this.phase * 3, damage: 16, height: 0.65 });
        if (this.phase >= 2) this.fissureLine(ip, this.facing, this.phase === 3 ? 10 : 6, 0.35);
        a.vulnerable = true; a.committed = false;
      }
      if (Math.random() < 0.3) g.fx.sparks(this.slamImpactPoint(8.5).setY(this.position.y + 0.4), null, 2, [1, 0.6, 0.2], 3);
      if (a.t > a.wind + strike + this.P.recover * 1.25) this.endAttack(0.2);
    }
  }
  // line of eruptions marching away from a point
  fissureLine(from, yaw, n, delay0 = 0.4, spacing = 2.5) {
    const g = this.game, dx = -Math.sin(yaw), dz = -Math.cos(yaw);
    for (let i = 0; i < n; i++) {
      const x = from.x + dx * (2 + i * spacing), z = from.z + dz * (2 + i * spacing);
      if (!this.insideArena(x, z, 1)) break;
      g.hazards.eruption({ x, y: this.arena ? this.arena.y : from.y, z, radius: 1.6, delay: delay0 + i * 0.09, duration: 0.55, damage: 18 });
    }
  }
  quake(pos, power) { const d = pos.distanceTo(this.game.player.pos); if (d < 24) this.game.impact({ power: power * (1 - d / 30), frames: 0, pos, sound: false }); }
  insideArena(x, z, margin = 0) { const a = this.arena; if (!a) return true; return Math.hypot(x - a.cx, z - a.cz) < a.r - margin; }

  // ---- STOMP: punishes standing close / behind. Circle + shockwave.
  begin_stomp(a) {
    a.wind = 0.95 * this.W; a.r = 6.8;
    a.tele = this.game.fx.telegraph({ shape: 'circle', x: this.position.x, y: this.position.y, z: this.position.z, radius: a.r, duration: a.wind, color: 0xff3a0a });
    a.teles.push(a.tele);
    this.game.audio.play('bruteWindup', { pos: this.position, volume: 1.2, ref: 14 });
  }
  tick_stomp(a, dt) {
    const g = this.game, tp = this.tPose;
    this.stop(dt, 12);
    this.setRestPose(false);
    if (a.t < a.wind) { const w = easeOut(a.t / (a.wind * 0.8)); tp.legLift = w; tp.torsoX = 0.15 * w; tp.armL.z = -0.6 * w; tp.armR.z = 0.6 * w; }
    else {
      tp.legLift = 0; tp.crouch = 0.35;
      if (!a.done) {
        a.done = true; a.tele.remove();
        const c = this.position;
        g.audio.play('slam', { pos: c, size: 1.8, important: true }); g.audio.play('bossStep', { pos: c });
        g.addTrauma(0.65, c); this.quake(c, 0.55);
        g.fx.explosion(_v.set(c.x, c.y + 0.3, c.z), 3.2, [1, 0.45, 0.12], { noRing: true });
        g.fx.dust(_v.set(c.x, c.y + 0.3, c.z), null, 20, [0.3, 0.25, 0.22]);
        g.fx.ring(c.x, c.y + 0.1, c.z, a.r + 1, 0.45);
        const p = g.player.pos;
        if (Math.hypot(p.x - c.x, p.z - c.z) < a.r + 0.4 && this.playerFeet() < 2.2) this.hitPlayer(24, c, 20);
        g.hazards.shockwave({ x: c.x, y: c.y, z: c.z, speed: 19, maxR: 20 + this.phase * 2, damage: 15, height: 0.6, r0: 2 });
        if (this.phase === 3) setTimeout(() => this.alive && g.hazards.shockwave({ x: c.x, y: c.y, z: c.z, speed: 15, maxR: 22, damage: 15, height: 0.6, r0: 2 }), 550);
      }
      if (a.t > a.wind + 0.6 * this.P.recover + 0.3) this.endAttack();
    }
  }

  // ---- COMBO (P2+): sweep, backhand, slam — each telegraphed in sequence.
  begin_combo(a) { a.stage = 0; a.sub = null; this.nextComboStage(a); }
  nextComboStage(a) {
    const seq = ['sweepR', 'sweepL', 'slam'];
    if (a.stage >= seq.length) return this.endAttack(0.4);
    a.st = seq[a.stage]; a.stT = 0; a.hit = false; a.done = false;
    const W = this.W;
    if (a.st === 'slam') { a.sw = 0.85 * W; a.tele = this.game.fx.telegraph({ shape: 'rect', x: this.position.x, y: this.position.y, z: this.position.z, rotY: this.facing, width: 3.4, length: 13, offset: 1.5, duration: a.sw }); this.game.audio.play('axeRaise', { pos: this.position }); }
    else { a.sw = (a.stage === 0 ? 0.75 : 0.5) * W; a.dir = a.st === 'sweepR' ? 1 : -1; a.tele = this.game.fx.telegraph({ shape: 'sector', x: this.position.x, y: this.position.y, z: this.position.z, rotY: this.facing, inner: 2.6, outer: 11, arc: 2.7, duration: a.sw }); this.game.audio.play('axeScrape', { pos: this.position, dur: a.sw }); }
    a.teles.push(a.tele);
  }
  tick_combo(a, dt) {
    const g = this.game, tp = this.tPose;
    a.stT += dt;
    this.setRestPose(false);
    a.tele.group.position.set(this.position.x, this.position.y + 0.06, this.position.z); a.tele.group.rotation.y = this.facing;
    if (a.stT < a.sw * 0.5) this.facePlayer(this.P.turn, dt);
    // small step forward each stage
    if (a.stT < a.sw) this.vel.x = this.vel.z = 0; else if (a.stT < a.sw + 0.2) { const f = this.forward(); this.vel.x = f.x * 4; this.vel.z = f.z * 4; } else this.stop(dt, 12);
    if (a.st === 'slam') {
      if (a.stT < a.sw) { const w = easeOut(a.stT / (a.sw * 0.8)); tp.armR.x = lerp(1, 3.35, w); tp.armL.x = lerp(0.5, 3.0, w); tp.torsoX = 0.3 * w; }
      else if (a.stT < a.sw + 0.15) { const k = easeIn((a.stT - a.sw) / 0.15); tp.armR.x = lerp(3.35, 0.95, k); tp.armL.x = lerp(3.0, 0.9, k); tp.torsoX = lerp(0.3, -0.55, k); tp.crouch = 0.5 * k; }
      else {
        tp.armR.x = 0.95; tp.armL.x = 0.9; tp.torsoX = -0.55; tp.crouch = 0.5;
        if (!a.done) {
          a.done = true; a.tele.remove();
          const ip = this.slamImpactPoint(8.5); ip.y = this.position.y;
          g.audio.play('slam', { pos: ip, size: 1.6, important: true }); g.addTrauma(0.55, ip); this.quake(ip, 0.55);
          g.fx.explosion(_v.set(ip.x, ip.y + 0.4, ip.z), 2.4, [1, 0.45, 0.12], { noRing: true });
          g.fx.debris(_v.set(ip.x, ip.y + 0.5, ip.z), 10, g.materials.rock, 0.35, 8);
          const p = g.player.pos, dx = p.x - this.position.x, dz = p.z - this.position.z;
          const fx = -Math.sin(this.facing), fz = -Math.cos(this.facing);
          const along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx);
          if (along > 1.2 && along < 15 && side < 2.1 && this.playerFeet() < 3) this.hitPlayer(36, ip, 14);
          g.hazards.shockwave({ x: ip.x, y: ip.y, z: ip.z, speed: 16, maxR: 20, damage: 16, height: 0.65 });
          a.vulnerable = true; a.committed = false;
        }
        if (a.stT > a.sw + 0.15 + this.P.recover * 1.2) { a.stage++; this.nextComboStage(a); }
      }
    } else {
      tp.armR.x = 1.05; tp.foreR.y = Math.PI / 2 * a.dir; tp.crouch = 0.3;
      const k = (a.stT - a.sw) / 0.28;
      if (a.stT < a.sw) { const w = easeOut(a.stT / (a.sw * 0.7)); tp.armR.y = -1.5 * a.dir * w; tp.torsoY = -0.5 * a.dir * w; }
      else if (k <= 1) {
        if (!a.done) { a.done = true; a.tele.remove(); g.audio.play('axeWhoosh', { pos: this.position, volume: 1.2 }); a.prevAng = -1.35 * a.dir; }
        const e = easeInOut(k); tp.armR.y = lerp(-1.5, 1.5, e) * a.dir; tp.torsoY = lerp(-0.5, 0.5, e) * a.dir;
        const ang = lerp(-1.35, 1.35, e) * a.dir;
        if (!a.hit) {
          const p = g.player.pos, dx = p.x - this.position.x, dz = p.z - this.position.z, d = Math.hypot(dx, dz);
          const rel = angleWrap(yawTo(dx, dz) - this.facing);
          if (d > 2.2 && d < 11.4 && rel >= Math.min(a.prevAng, ang) - 0.08 && rel <= Math.max(a.prevAng, ang) + 0.08 && this.playerFeet() < 1.35) { a.hit = true; this.hitPlayer(22, this.position, 14); }
        }
        a.prevAng = ang;
      } else { tp.armR.y = 1.5 * a.dir; if (a.stT > a.sw + 0.28 + 0.25) { a.stage++; this.nextComboStage(a); } }
    }
  }

  // ---- CHAIN HOOK (P2+): thrown hook; on hit, yanks the player in for a follow-up stomp.
  begin_hook(a) {
    a.wind = 0.85 * this.W;
    a.tele = this.game.fx.telegraph({ shape: 'rect', x: this.position.x, y: this.position.y, z: this.position.z, rotY: this.facing, width: 1.4, length: 34, offset: 2, duration: a.wind, color: 0xffa020 });
    a.teles.push(a.tele);
    this.game.audio.play('chainSpin', { pos: this.position, dur: a.wind });
  }
  tick_hook(a, dt) {
    const g = this.game, tp = this.tPose, p = g.player;
    this.stop(dt, 12);
    this.setRestPose(false);
    a.tele.group.position.set(this.position.x, this.position.y + 0.06, this.position.z); a.tele.group.rotation.y = this.facing;
    if (a.t < a.wind) {
      if (a.t < a.wind - 0.25) this.facePlayer(this.P.turn * 1.4, dt);
      tp.armL.x = 2.4; tp.armL.z = -0.4 + Math.sin(a.t * 18) * 0.5; tp.armL.y = Math.cos(a.t * 18) * 0.5; tp.torsoY = 0.3;
    } else if (!a.thrown) {
      a.thrown = true; a.tele.remove();
      this.hookMesh.visible = false;
      g.audio.play('chainThrow', { pos: this.position, important: true });
      this.armL.hand.updateMatrixWorld(true);
      const from = this.armL.hand.getWorldPosition(new THREE.Vector3());
      const aimDir = this.forward(new THREE.Vector3());
      const to = new THREE.Vector3(p.pos.x, p.pos.y + 1.0, p.pos.z);
      const flat = Math.hypot(to.x - from.x, to.z - from.z);
      aimDir.y = (to.y - from.y) / Math.max(flat, 1);
      aimDir.normalize();
      const speed = this.phase === 3 ? 50 : 42;
      a.proj = g.projectiles.spawn({ type: 'hook', owner: 'enemy', pos: from.clone().addScaledVector(aimDir, 1.5), vel: aimDir.multiplyScalar(speed), radius: 0.55, damage: 12, life: 1.2, reflectable: false,
        onHitPlayer: () => { a.caught = true; p.takeDamage(12, this.position, {}); g.audio.play('chainThrow', { volume: 0.8 }); g.hud.notify('HOOKED', 'red', true); } });
    } else {
      tp.armL.x = 1.5; tp.armL.z = -0.2;
      const pr = a.proj;
      this.armL.hand.updateMatrixWorld(true);
      const from = this.armL.hand.getWorldPosition(_w);
      const tip = a.caught ? _v.set(p.pos.x, p.pos.y + 1, p.pos.z) : pr && !pr.dead ? pr.pos : null;
      if (tip) {
        const L = from.distanceTo(tip);
        this.chainLine.visible = true; this.chainLine.position.copy(from); this.chainLine.lookAt(tip); this.chainLine.scale.set(1, 1, L);
      } else this.chainLine.visible = false;
      if (a.caught && !a.pulled) {
        a.pulled = true; a.pullT = 0;
      }
      if (a.pulled) {
        a.pullT += dt;
        const dx = this.position.x - p.pos.x, dz = this.position.z - p.pos.z, d = Math.hypot(dx, dz);
        if (d > 7 && a.pullT < 0.7) { p.vel.x = dx / d * 26; p.vel.z = dz / d * 26; p.vel.y = Math.max(p.vel.y, 2); }
        else if (!a.follow) { a.follow = true; this.chainLine.visible = false; this.hookMesh.visible = true; this.atk = null; this.startAttack('stomp'); return; }
      } else if (!tip && a.t > a.wind + 0.3) { this.chainLine.visible = false; this.hookMesh.visible = true; this.endAttack(0.3); }
    }
  }

  // ---- LEAP (P2+): arcs onto the player's position. P3: three in a row.
  begin_leap(a) { a.count = a.kind === 'tripleLeap' ? 3 : 1; a.n = 0; this.prepLeap(a); }
  prepLeap(a) {
    a.phaseL = 'crouch'; a.lt = 0; a.crouch = (a.n === 0 ? 0.75 : 0.45) * this.W;
    this.game.audio.play('bruteSnort', { pos: this.position, volume: 1.2 });
  }
  tick_leap(a, dt) {
    const g = this.game, tp = this.tPose, p = g.player;
    a.lt += dt;
    this.setRestPose(false);
    if (a.phaseL === 'crouch') {
      this.stop(dt, 14); this.facePlayer(this.P.turn * 1.5, dt);
      const w = easeOut(a.lt / a.crouch); tp.crouch = 1.1 * w; tp.armR.x = 3.0 * w; tp.armL.x = -0.5 * w; tp.torsoX = -0.4 * w;
      if (a.lt >= a.crouch) {
        a.phaseL = 'air'; a.lt = 0;
        a.from = this.position.clone();
        const tgt = this.validSpot(p.pos.x, p.pos.z);
        a.to = new THREE.Vector3(tgt.x, this.arena ? this.arena.y : p.pos.y, tgt.z);
        const dist = a.from.distanceTo(a.to);
        a.dur = clamp(0.7 + dist * 0.02, 0.8, 1.2) * (this.phase === 3 ? 0.88 : 1);
        a.h = 7 + dist * 0.25;
        this.facing = yawTo(a.to.x - a.from.x, a.to.z - a.from.z);
        a.tele = g.fx.telegraph({ shape: 'circle', x: a.to.x, y: a.to.y, z: a.to.z, radius: 6, duration: a.dur, color: 0xff2a0a });
        a.teles.push(a.tele);
        this.leaping = true; this.vel.set(0, 0, 0);
        g.audio.play('leap', { pos: this.position, important: true });
        g.fx.dust(_v.set(this.position.x, this.position.y + 0.3, this.position.z), null, 14);
      }
    } else if (a.phaseL === 'air') {
      const k = clamp(a.lt / a.dur, 0, 1);
      this.position.lerpVectors(a.from, a.to, k);
      this.position.y += 4 * a.h * k * (1 - k);
      tp.crouch = 0; tp.armR.x = lerp(3.3, 3.4, k); tp.armL.x = 2.6; tp.torsoX = 0.2; tp.legLift = 0.6;
      if (k >= 1) {
        this.leaping = false; a.phaseL = 'land'; a.lt = 0; a.tele.remove();
        const c = this.position;
        g.audio.play('slam', { pos: c, size: 2, important: true }); g.addTrauma(0.8, c); this.quake(c, 0.7);
        g.fx.explosion(_v.set(c.x, c.y + 0.4, c.z), 3.4, [1, 0.45, 0.12], { noRing: true });
        g.fx.debris(_v.set(c.x, c.y + 0.5, c.z), 16, g.materials.rock, 0.4, 10);
        g.fx.dust(_v.set(c.x, c.y + 0.3, c.z), null, 24, [0.3, 0.25, 0.22]);
        g.lights.flash(_v.set(c.x, c.y + 3, c.z), 0xff5a1a, 120, 30, 0.4);
        if (Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < 6.4 && this.playerFeet() < 3) this.hitPlayer(42, c, 22);
        g.hazards.shockwave({ x: c.x, y: c.y, z: c.z, speed: 21, maxR: 24, damage: 16, height: 0.65, r0: 3 });
        a.vulnerable = a.n === a.count - 1; a.committed = !a.vulnerable;
      }
    } else {
      this.stop(dt, 20);
      tp.crouch = 0.7; tp.armR.x = 0.95; tp.torsoX = -0.5;
      a.n++;
      if (a.n < a.count) { if (a.lt > 0.25) this.prepLeap(a); else a.n--; }
      else if (a.lt > this.P.recover * 1.3) this.endAttack(0.2); else a.n--;
    }
  }
  validSpot(x, z) {
    const a = this.arena, phys = this.game.physics;
    if (a) { const dx = x - a.cx, dz = z - a.cz, d = Math.hypot(dx, dz), max = (this.lavaActive ? a.lavaR - 1 : a.r - this.radius - 2); if (d > max) { x = a.cx + dx / d * max; z = a.cz + dz / d * max; } }
    const y = a ? a.y : this.position.y;
    for (let it = 0; it < 6; it++) {
      let px = 0, pz = 0, hit = false;
      phys.query(x - 3, z - 3, x + 3, z + 3, (b) => {
        if (!b.active || b.maxY < y + 0.8 || b.minY > y + 8) return;
        const cx = clamp(x, b.minX, b.maxX), cz = clamp(z, b.minZ, b.maxZ), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
        if (d < this.radius + 0.6) { hit = true; const n = d > 0.01 ? 1 / d : 1; px += (d > 0.01 ? dx * n : 1) * (this.radius + 0.7 - d); pz += (d > 0.01 ? dz * n : 0) * (this.radius + 0.7 - d); }
      });
      if (!hit) break;
      x += px; z += pz;
    }
    return { x, z };
  }

  // ---- FISSURE (P2+): eruption lines racing toward the player.
  begin_fissure(a) {
    a.wind = 0.9 * this.W;
    this.game.audio.play('ventRumble', { pos: this.position });
    this.game.audio.play('axeRaise', { pos: this.position });
  }
  tick_fissure(a, dt) {
    const g = this.game, tp = this.tPose;
    this.stop(dt, 12);
    this.setRestPose(false);
    if (a.t < a.wind) { this.facePlayer(this.P.turn * 1.3, dt); const w = easeOut(a.t / a.wind); tp.armR.x = lerp(0.3, 3.3, w); tp.torsoX = 0.25 * w; if (Math.random() < 0.5) g.fx.fire(this.forwardPoint(3, _v), 1, 0.5); }
    else if (!a.done) {
      a.done = true;
      tp.armR.x = 0.95; tp.torsoX = -0.5; tp.crouch = 0.4;
      const ip = this.slamImpactPoint(4); ip.y = this.position.y;
      g.audio.play('slam', { pos: ip, size: 1.3 }); g.addTrauma(0.4, ip);
      g.fx.explosion(_v.set(ip.x, ip.y + 0.3, ip.z), 2, [1, 0.45, 0.12], { noRing: true });
      const yaw = this.yawToPlayer();
      const lines = this.phase === 3 ? [-0.38, 0, 0.38] : [0];
      for (const o of lines) this.fissureLine(this.position, yaw + o, 14, 0.45, 2.6);
      a.vulnerable = true; a.committed = false;
    } else { tp.armR.x = 0.95; tp.torsoX = -0.5; tp.crouch = 0.4; if (a.t > a.wind + this.P.recover * 1.4) this.endAttack(0.3); }
  }

  // ---- HELLFIRE RAIN (P3): meteors on telegraphed circles around the player.
  begin_rain(a) {
    a.wind = 1.1; a.count = 22; a.spawned = 0; a.next = 0;
    this.game.audio.play('bossRoar', { pos: this.position, dur: 1.6, important: true });
    this.game.hud.notify('HELLFIRE DESCENDS', 'red', true);
  }
  tick_rain(a, dt) {
    const g = this.game, tp = this.tPose, p = g.player;
    this.stop(dt, 12);
    this.setRestPose(false);
    tp.armR.x = 3.2; tp.armL.x = 2.8; tp.armL.z = -0.5; tp.headX = -0.6; tp.torsoX = 0.3;
    if (Math.random() < 0.6) g.fx.fire(this.axeTip.getWorldPosition(_v), 2, 0.4);
    if (a.t > a.wind && a.spawned < a.count) {
      a.next -= dt;
      if (a.next <= 0) {
        a.next = 0.14;
        const direct = a.spawned % 3 === 0;
        let tx = p.pos.x + (direct ? p.vel.x * 0.4 : rand(-9, 9)), tz = p.pos.z + (direct ? p.vel.z * 0.4 : rand(-9, 9));
        if (this.arena) { const dx = tx - this.arena.cx, dz = tz - this.arena.cz, d = Math.hypot(dx, dz), m = this.arena.r - 2; if (d > m) { tx = this.arena.cx + dx / d * m; tz = this.arena.cz + dz / d * m; } }
        const ty = this.arena ? this.arena.y : p.pos.y;
        const warn = 1.1;
        const tele = g.fx.telegraph({ shape: 'circle', x: tx, y: ty, z: tz, radius: 2.8, duration: warn, color: 0xff5a10 });
        a.teles.push(tele);
        const fall = 0.55, start = new THREE.Vector3(tx + 8, ty + 38, tz - 6), target = new THREE.Vector3(tx, ty, tz);
        setTimeout(() => {
          if (!this.alive || g.state !== 'playing') { tele.remove(); return; }
          g.audio.play('meteor', { pos: target, volume: 0.7, throttle: 0.05 });
          g.projectiles.spawn({ type: 'meteor', owner: 'enemy', pos: start, vel: target.clone().sub(start).divideScalar(fall), radius: 0.9, damage: 22, life: fall + 0.4, reflectable: false,
            splash: { radius: 2.9, damage: 22, playerDamage: 22, knockback: 8 }, onImpact: () => tele.remove() });
        }, (warn - fall) * 1000);
        a.spawned++;
      }
    }
    if (a.spawned >= a.count && a.t > a.wind + a.count * 0.14 + 1.3) this.endAttack(0.5);
  }

  // ------------------------------------------------------------------ phase transitions
  updateTransition(dt) {
    const g = this.game, t = this.modeT, tp = this.tPose, n = this.nextPhase;
    this.stop(dt, 14);
    if (n === 2) {
      if (t < 1.2) { this.kneelPose(easeOut(t / 0.5) * 0.8); tp.headX = 0.6; }
      else if (t < 2.0) { this.setRestPose(false); tp.armR.x = 3.3; tp.armL.x = 3.0; tp.headX = -0.6; tp.torsoX = 0.3; }
      else if (t < 2.6) {
        tp.armR.x = 0.95; tp.armL.x = 0.9; tp.torsoX = -0.6; tp.crouch = 0.6;
        if (!this._t2) {
          this._t2 = true;
          const c = this.position;
          g.audio.play('slam', { pos: c, size: 2.2, important: true }); g.impact({ power: 1, frames: 3, force: true, pos: this.corePos(new THREE.Vector3()), hold: 0.06, waveScale: 1.5 });
          g.hazards.shockwave({ x: c.x, y: c.y, z: c.z, speed: 18, maxR: 30, damage: 14, height: 0.7, r0: 3 });
          g.lights.flash(_v.set(c.x, c.y + 4, c.z), 0xff3010, 200, 60, 0.8);
          this.phase = 2;
          if (this.arena && this.arena.onPhase) this.arena.onPhase(2, this);
          g.onBossPhase(this, 2);
          this.edgeMat.emissiveIntensity = 2.5;
          this.spawnAdds(true);
        }
      } else if (t > 3.4) { this._t2 = false; this.mode = 'fight'; this.attackCool = 0.8; }
    } else {
      // phase 3: dramatic transformation
      const flames = Math.min(1, t / 3.2);
      if (t < 3.2) {
        this.kneelPose(1 - easeInOut(t / 3.2) * 0.2);
        tp.headX = lerp(0.6, -0.8, easeInOut(t / 3.2)); tp.armR.x = lerp(0.3, 2.2, flames); tp.armL.x = lerp(0.2, 2.0, flames); tp.armR.z = 1.0 * flames; tp.armL.z = -1.0 * flames;
        g.trauma = Math.max(g.trauma, 0.25 + flames * 0.35);
        for (let i = 0; i < 3; i++) g.fx.fire(_v.set(this.position.x + rand(-2.5, 2.5), this.position.y + rand(0, 9) * this.S, this.position.z + rand(-2.5, 2.5)), 1.5, 0.6);
        this.hideMat.emissive.setRGB(flames * 1.0, flames * 0.22, flames * 0.04); this.hideMat.emissiveIntensity = 0.6 + flames * 1.2;
        if (!this._t3a && t > 2.2) { this._t3a = true; this.breakArmor(); }
        this.S = lerp(1.15, 1.3, easeInOut(t / 3.2)); this.model.scale.setScalar(this.S);
      } else if (!this._t3) {
        this._t3 = true;
        this.phase = 3;
        const c = this.position;
        g.audio.play('explosion', { pos: c, size: 2.5, important: true }); g.audio.play('bossRoar', { pos: c, dur: 2.5, important: true });
        g.impact({ power: 1, frames: 3, force: true, pos: this.corePos(new THREE.Vector3()), hold: 0.1, waveScale: 1.8 });
        g.post.u.uFlash.value = 0.6;
        g.lights.flash(_v.set(c.x, c.y + 5, c.z), 0xff5010, 300, 70, 1.2);
        g.fx.explosion(_v.set(c.x, c.y + 4, c.z), 7, [1, 0.45, 0.1], { groundY: c.y });
        // fire nova: two rings to jump
        g.hazards.shockwave({ x: c.x, y: c.y, z: c.z, speed: 16, maxR: 34, damage: 26, height: 1.0, r0: 3, color: 0xff7a20 });
        setTimeout(() => this.alive && g.hazards.shockwave({ x: c.x, y: c.y, z: c.z, speed: 16, maxR: 34, damage: 26, height: 1.0, r0: 3, color: 0xff7a20 }), 900);
        g.onBossPhase(this, 3);
        this.edgeMat.emissiveIntensity = 5; this.eyeMat.color.set(0xffe0a0);
        this.flameEmitters = this.flamePoints.map((o) => ({ o }));
        if (this.arena) {
          this.lavaWarn = g.fx.telegraph({ shape: 'ring', x: this.arena.cx, y: this.arena.y, z: this.arena.cz, inner: this.arena.lavaR, outer: this.arena.r + 2, duration: 3.5, color: 0xff6a10 });
          g.hud.notify('THE OUTER RING IGNITES — STAY WITHIN THE CIRCLE', 'red', false);
          setTimeout(() => { if (!this.alive) return; this.lavaWarn.remove(); this.lavaActive = true; if (this.arena.onPhase) this.arena.onPhase(3, this); }, 3500);
        }
      } else {
        this.setRestPose(false);
        tp.armR.x = 1.2; tp.headX = -0.2;
        if (t > 4.6) { this.mode = 'fight'; this.attackCool = 1.0; this.spawnAdds(false); }
      }
    }
  }
  breakArmor() {
    const g = this.game;
    g.audio.play('stoneBreak', { pos: this.position, important: true }); g.audio.play('explosion', { pos: this.position, size: 1.5 });
    this.group.updateMatrixWorld(true);
    const center = this.aimPoint();
    for (const m of this.armor) {
      if (!m.parent || Math.random() < 0.35) continue;
      g.scene.attach(m);
      const v = new THREE.Vector3().subVectors(m.position, center).normalize().multiplyScalar(rand(6, 12)); v.y += rand(4, 9);
      g.fx.addGib(m, v, { life: rand(6, 10), bleed: false, radius: 0.5 });
    }
  }
  // ------------------------------------------------------------------ arena systems
  spawnAdds(big) {
    const g = this.game, a = this.arena;
    if (!a || !a.spawnPoints) return;
    const pts = a.spawnPoints.slice().sort(() => Math.random() - 0.5);
    const types = big ? ['thrall', 'thrall', 'thrall', 'acolyte'] : this.phase === 3 ? ['thrall', 'thrall', 'acolyte'] : ['thrall', 'thrall'];
    types.forEach((type, i) => {
      const sp = pts[i % pts.length];
      if (this.lavaActive && Math.hypot(sp.x - a.cx, sp.z - a.cz) > a.lavaR - 1) { const k = (a.lavaR - 3) / Math.hypot(sp.x - a.cx, sp.z - a.cz); sp.x = a.cx + (sp.x - a.cx) * k; sp.z = a.cz + (sp.z - a.cz) * k; }
      setTimeout(() => { if (this.alive && g.state === 'playing') g.spawnEnemy(type, sp.x, a.y, sp.z, { spawn: true, aware: true }); }, i * 350);
    });
  }
  updateArena(dt) {
    const g = this.game, a = this.arena;
    if (!a) return;
    if (this.phase >= 2) {
      this.addT -= dt;
      const alive = g.enemies.filter((e) => e.alive).length;
      if (this.addT <= 0) { this.addT = this.phase === 3 ? 22 : 26; if (alive < 2) this.spawnAdds(false); }
      this.ventT -= dt;
      if (this.ventT <= 0 && a.vents && a.vents.length) {
        this.ventT = rand(6, 9) * (this.phase === 3 ? 0.75 : 1);
        g.audio.play('ventRumble', { pos: new THREE.Vector3(a.cx, a.y, a.cz), volume: 0.8 });
        const vs = a.vents.slice().sort(() => Math.random() - 0.5).slice(0, this.phase === 3 ? 4 : 3);
        for (const v of vs) g.hazards.eruption({ x: v.x, y: a.y, z: v.z, radius: 2.6, delay: 1.5, duration: 1.6, damage: 18 });
      }
    }
  }
  updateLava(dt) {
    const g = this.game, a = this.arena, p = g.player;
    const d = Math.hypot(p.pos.x - a.cx, p.pos.z - a.cz);
    if (d > a.lavaR && d < a.r + 3 && p.pos.y < a.y + 0.6 && p.alive) {
      this.lavaTick = (this.lavaTick || 0) - dt;
      if (this.lavaTick <= 0) { this.lavaTick = 0.25; p.takeDamage(8, null); }
      p.burning = 0.4;
      if (Math.random() < 0.6) g.fx.fire({ x: p.pos.x + rand(-0.5, 0.5), y: p.pos.y, z: p.pos.z + rand(-0.5, 0.5) }, 0.8);
    }
    for (const e of g.enemies) {
      if (!e.alive || e.flying) continue;
      const de = Math.hypot(e.position.x - a.cx, e.position.z - a.cz);
      if (de > a.lavaR && e.position.y < a.y + 0.6) { e.lavaT = (e.lavaT || 0) - dt; if (e.lavaT <= 0) { e.lavaT = 0.5; e.takeDamage(15, { source: 'enemy' }); } }
    }
  }

  // ------------------------------------------------------------------ finisher
  startFinisher() {
    if (this.mode !== 'downed') return;
    const g = this.game, p = g.player;
    this.mode = 'finisher'; this.modeT = 0;
    this.barVisible = false;
    const yaw = this.facing;
    const front = new THREE.Vector3(this.position.x - Math.sin(yaw) * 4.2, this.position.y, this.position.z - Math.cos(yaw) * 4.2);
    this.fin = { start: p.pos.clone(), front, yaw0: p.yaw, pitch0: p.pitch, done: false, exploded: false };
    p.locked = true; p.invuln = 99; p.vel.set(0, 0, 0);
    g.weapons.setHidden(true);
    const sw = g.weapons.weapons.soulreaver; sw.holder.visible = true;
    g.audio.play('finisher', { important: true });
    g.onBossFinisher(this);
    for (const e of g.enemies) if (e.alive) e.die({});
  }
  updateFinisher(dt) {
    const g = this.game, p = g.player, f = this.fin, t = this.modeT;
    this.kneelPose(1);
    p.vel.set(0, 0, 0);
    const core = this.corePos(new THREE.Vector3());
    const sw = g.weapons.weapons.soulreaver, s = sw.model.sword;
    sw.holder.position.set(0, 0, 0); sw.holder.rotation.set(0, 0, 0);
    // 0-0.55: rush in and leap to the core;  0.55-0.9: drive the blade;  0.9-2.6: rip it out, blast
    const yawTo1 = yawTo(core.x - f.front.x, core.z - f.front.z);
    if (t < 0.55) {
      const k = easeOut(t / 0.55);
      p.pos.lerpVectors(f.start, f.front, k);
      p.pos.y = lerp(f.start.y, core.y - 1.3, k) + Math.sin(k * Math.PI) * 1.2;
      p.yaw = lerp(f.yaw0, f.yaw0 + angleWrap(yawTo1 - f.yaw0), k);
      p.pitch = lerp(f.pitch0, 0.05, k);
      s.position.set(0.45, -0.35, -0.3); s.rotation.set(-0.3, 0, 0.9);
    } else if (t < 0.95) {
      const k = easeIn((t - 0.55) / 0.3);
      p.pos.copy(f.front); p.pos.y = core.y - 1.3;
      const toCore = _v.subVectors(core, p.pos).setY(0).normalize();
      p.pos.addScaledVector(toCore, k * 1.2);
      s.position.set(lerp(0.45, 0.05, k), lerp(-0.1, -0.2, k), lerp(-0.2, -1.2, k)); s.rotation.set(-Math.PI / 2 + 0.1, 0, lerp(0.9, 0, k));
      if (!f.done && t > 0.82) {
        f.done = true;
        g.impact({ power: 1, frames: 3, force: true, pos: core, hold: 0.16, step: 0.06 });
        g.audio.play('swordHit', { important: true }); g.audio.play('gloryKill', { important: true });
        g.fx.bloodSpray(core, toCore.clone().negate(), 4);
        g.fx.sparks(core, null, 40, [1, 0.7, 0.3], 12);
        g.post.u.uFlash.value = 0.4; g.slowmo(0.25, 1.0);
        this.coreMat.emissiveIntensity = 20;
      }
    } else if (t < 2.4) {
      const k = easeInOut((t - 0.95) / 0.6);
      s.position.set(0.05, lerp(-0.2, 0.1, k), lerp(-1.2, -0.7, k)); s.rotation.set(lerp(-Math.PI / 2 + 0.1, -0.6, k), 0, lerp(0, -0.6, k));
      // fall back to the ground
      const fk = easeOut((t - 0.95) / 0.8);
      const back = _v.subVectors(f.front, this.position).setY(0).normalize();
      p.pos.x = f.front.x + back.x * fk * 3; p.pos.z = f.front.z + back.z * fk * 3;
      p.pos.y = lerp(core.y - 1.3, this.arena ? this.arena.y : f.front.y, fk);
      p.pitch = lerp(0.05, 0.35, fk);
      for (let i = 0; i < 4; i++) g.fx.fire(_v.set(core.x + rand(-1, 1), core.y + rand(-1, 1), core.z + rand(-1, 1)), 2, 0.8);
      g.trauma = Math.max(g.trauma, 0.4);
      this.coreMat.emissiveIntensity = 20 + Math.sin(t * 40) * 8;
    } else if (!f.exploded) {
      f.exploded = true;
      g.audio.play('bossDeath', { important: true }); g.audio.play('explosion', { size: 3, important: true });
      g.impact({ power: 1, frames: 3, force: true, pos: core, hold: 0.12, step: 0.06, waveScale: 2 }); g.post.u.uFlash.value = 0.9;
      g.lights.flash(core, 0xff6020, 400, 90, 2.0);
      g.fx.explosion(core, 8, [1, 0.5, 0.15], { groundY: this.position.y });
      for (let i = 0; i < 4; i++) setTimeout(() => g.fx.explosion(new THREE.Vector3(core.x + rand(-3, 3), core.y + rand(-3, 4), core.z + rand(-3, 3)), 4, [1, 0.4, 0.1], { noRing: true }), 120 * i);
      this.alive = false;
      this.chainLine.visible = false;
      this.gib(this.forward(new THREE.Vector3()).negate(), 2.2);
      sw.holder.visible = false;
      g.weapons.setHidden(false);
      p.locked = false; p.invuln = 3; p.pitch = 0.1;
      g.onBossDefeated(this);
    }
  }
  gib(dir, force) {
    const g = this.game, fx = g.fx;
    this.group.updateMatrixWorld(true);
    const center = this.aimPoint();
    for (const m of this.gibParts) {
      if (!m.parent) continue;
      g.scene.attach(m);
      const v = new THREE.Vector3().subVectors(m.position, center).normalize().multiplyScalar(rand(4, 10) * force); v.y += rand(3, 8);
      fx.addGib(m, v, { life: rand(7, 12), bleed: Math.random() < 0.4, radius: 0.4 });
    }
    fx.meatChunks(center, 30, dir, 12);
    fx.bloodSpray(center, dir, 8);
    fx.bloodDecal(this.position.x, this.position.y, this.position.z, 7);
    g.scene.remove(this.group);
  }
  remove() { this.alive = false; this.game.scene.remove(this.group); this.game.scene.remove(this.chainLine); }

  // ------------------------------------------------------------------ posing
  setRestPose(dormant) {
    const tp = this.tPose;
    tp.kneel = dormant ? 1 : 0; tp.torsoX = dormant ? -0.5 : 0; tp.torsoY = 0; tp.headX = dormant ? 0.7 : 0.05;
    tp.armR.x = dormant ? 0.3 : 0.35; tp.armR.y = 0; tp.armR.z = 0.2; tp.armL.x = 0.2; tp.armL.y = 0; tp.armL.z = -0.2;
    tp.foreR.x = -0.5; tp.foreR.y = 0; tp.foreL.x = -0.6; tp.foreL.y = 0; tp.legLift = 0; tp.crouch = 0;
  }
  kneelPose(k) {
    const tp = this.tPose;
    this.setRestPose(false);
    tp.kneel = k; tp.torsoX = -0.45 * k; tp.headX = 0.6 * k; tp.armR.x = 0.6 * k + 0.35 * (1 - k); tp.armR.z = 0.35; tp.foreR.x = -0.9 * k - 0.5 * (1 - k);
  }
  applyPose(k) {
    const p = this.pose, t = this.tPose;
    const L = (a, b) => a + (b - a) * k;
    p.kneel = L(p.kneel, t.kneel); p.torsoX = L(p.torsoX, t.torsoX); p.torsoY = L(p.torsoY, t.torsoY); p.headX = L(p.headX, t.headX);
    p.legLift = L(p.legLift, t.legLift); p.crouch = L(p.crouch, t.crouch);
    for (const n of ['armR', 'armL']) { p[n].x = L(p[n].x, t[n].x); p[n].y = L(p[n].y, t[n].y); p[n].z = L(p[n].z, t[n].z); }
    for (const n of ['foreR', 'foreL']) { p[n].x = L(p[n].x, t[n].x); p[n].y = L(p[n].y, t[n].y); }
  }
  animate(dt) {
    const g = this.game, a = this.atk;
    const fast = a && (a.kind === 'slam' || a.kind === 'combo' || a.kind === 'fissure' || a.kind === 'leap' || a.kind === 'tripleLeap' || a.kind === 'stomp' || a.kind === 'sweep' || a.kind === 'fireSweep');
    this.applyPose(1 - Math.exp(-(fast ? 22 : 7) * dt));
    const p = this.pose;
    // walking cycle
    this.walkPhase += this.moveSpeed * dt * 0.55;
    const w = clamp(this.moveSpeed / 3.5, 0, 1.2) * (1 - p.kneel), s = Math.sin(this.walkPhase);
    // kneel: right knee down, left leg forward
    const drop = p.kneel * 1.9 + p.crouch * 0.8;
    this.hips.position.y = 4.2 - drop + Math.abs(Math.cos(this.walkPhase)) * 0.12 * w;
    this.legL.th.rotation.x = s * 0.45 * w + p.kneel * 1.5 + p.crouch * 0.5 + p.legLift * 1.3;
    this.legL.kn.rotation.x = -Math.max(0, s) * 0.5 * w - p.kneel * 1.5 - p.crouch * 0.9 - p.legLift * 1.2;
    this.legR.th.rotation.x = -s * 0.45 * w - p.kneel * 0.15 + p.crouch * 0.5;
    this.legR.kn.rotation.x = -Math.max(0, -s) * 0.5 * w - p.kneel * 1.6 - p.crouch * 0.9;
    this.torso.rotation.x = p.torsoX; // + leans back, - hunches forward
    this.torso.rotation.y = p.torsoY;
    this.head.rotation.x = -p.headX; // + looks down
    this.armR.sh.rotation.set(p.armR.x + s * 0.12 * w, p.armR.y, p.armR.z);
    this.armL.sh.rotation.set(p.armL.x - s * 0.15 * w, p.armL.y, p.armL.z);
    this.armR.el.rotation.set(p.foreR.x, p.foreR.y, 0);
    this.armL.el.rotation.set(p.foreL.x, p.foreL.y, 0);
    // eyes and flames
    const eyeK = this.mode === 'dormant' ? 0.2 + 0.1 * Math.sin(g.time * 2) : 1;
    for (const e of this.eyes) e.scale.set(1, eyeK * (a ? 1.6 : 1), 1);
    if (this.phase === 3 && this.mode !== 'finisher' && this.flameEmitters) {
      for (const f of this.flameEmitters) { if (Math.random() < 0.7) { f.o.getWorldPosition(_v); g.fx.fire(_v, 1.6, 0.5); } }
      this.hideMat.emissiveIntensity = 1.4 + Math.sin(g.time * 6) * 0.4;
    }
    if (this.phase >= 2 && Math.random() < 0.35) { this.axeTip.getWorldPosition(_v); g.fx.glow.emit({ x: _v.x, y: _v.y, z: _v.z, vx: rand(-0.5, 0.5), vy: rand(0.5, 2), vz: rand(-0.5, 0.5), life: 0.5, size: 0.3, size1: 0.05, color: [1, 0.45, 0.12], alpha: 1, alpha1: 0 }); }
    // heavy steps while walking
  }
}
