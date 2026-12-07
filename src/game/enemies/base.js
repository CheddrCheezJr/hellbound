// Enemy base class: perception, navigation, physics, damage/stagger/death/gibs, hit flash.
import * as THREE from 'three';
import { clamp, damp, angleWrap, yawTo, rand, dist2D } from '../../core/util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const DIFF_HP = { mortal: 0.8, damned: 1, hellbound: 1.15 };
export const DIFF_AGGR = { mortal: 1.35, damned: 1, hellbound: 0.72 };

export class Enemy {
  constructor(game, x, y, z, opts = {}) {
    this.game = game;
    this.position = new THREE.Vector3(x, y, z);
    this.vel = new THREE.Vector3();
    this.knock = new THREE.Vector3();
    this.facing = opts.facing ?? 0;
    this.radius = 0.45; this.height = 1.8; this.speed = 5; this.mass = 1;
    this.maxHp = 100; this.staggerFrac = 0.3;
    this.alive = true; this.solid = true; this.flying = false; this.big = false;
    this.state = 'idle'; this.stateT = 0;
    this.aware = !!opts.aware; this.aggroRange = opts.aggroRange || 28;
    this.hitSpheres = []; this.sphereDefs = [];
    this.gibParts = []; this.mats = [];
    this.flash = 0; this.glow = 0;
    this.path = null; this.pathIdx = 0; this.pathT = 0; this.pathGoal = new THREE.Vector3();
    this.losT = rand(0, 0.2); this.canSee = false; this.distToPlayer = 999;
    this.attackCool = rand(0.6, 1.5); this.atk = null;
    this.staggered = false; this.staggerT = 0; this.painT = 0;
    this.spawnT = opts.spawn ? 0.9 : 0;
    this.encounter = opts.encounter || null;
    this.walkPhase = rand(0, 6); this.moveSpeed = 0;
    this.group = new THREE.Group();
    this.model = new THREE.Group(); this.group.add(this.model);
    this.aggr = DIFF_AGGR[game.settings.get('difficulty')] || 1;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
  }
  init() {
    const hpMult = DIFF_HP[this.game.settings.get('difficulty')] || 1;
    this.maxHp *= hpMult; this.hp = this.maxHp;
    this.staggerHp = this.maxHp * this.staggerFrac;
    this.body = { pos: this.position, vel: this.vel, radius: this.radius, height: this.height, stepHeight: this.flying ? 0.1 : 0.65, grounded: false };
    for (const d of this.sphereDefs) this.hitSpheres.push({ x: 0, y: 0, z: 0, r: d.r, part: d.part, mult: d.mult || 1 });
    this.mergeParts();
    this.group.position.copy(this.position);
    this.group.rotation.y = this.facing;
    this.game.scene.add(this.group);
    const cast = this.game.actorShadows !== false;
    this.group.traverse((o) => { if (o.isMesh) { o.castShadow = cast; } });
    if (this.spawnT > 0) { this.state = 'spawn'; this.game.fx.spawnPortal(this.position); this.game.audio.play('spawn', { pos: this.position, volume: 0.8 }); }
    this.updateSpheres();
  }
  // material cloning so hit flash is per-enemy
  mat(base) { const m = base.clone(); m.userData.baseEmissive = m.emissive ? m.emissive.clone() : null; m.userData.baseEI = m.emissiveIntensity ?? 1; this.mats.push(m); return m; }
  part(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, gib = true) {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    parent.add(m); if (gib) this.gibParts.push(m); return m;
  }
  // Merge static parts that share a joint and a material into one mesh (far fewer draw calls).
  // Parts the code references directly (eyes, cores, armour plates...) are left alone.
  mergeParts() {
    const skip = new Set(['gibParts', 'mats', 'hitSpheres', 'sphereDefs', 'group', 'model']);
    const keep = new Set();
    for (const [k, v] of Object.entries(this)) {
      if (skip.has(k) || !v) continue;
      if (v.isMesh) keep.add(v);
      else if (Array.isArray(v)) for (const x of v) if (x && x.isMesh) keep.add(x);
    }
    const gibSet = new Set(this.gibParts), groups = new Map();
    this.model.traverse((o) => {
      if (!o.isMesh || keep.has(o) || !o.parent) return;
      const key = o.parent.uuid + '|' + o.material.uuid + '|' + gibSet.has(o) + '|' + o.renderOrder;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    });
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const parent = list[0].parent;
      let geos = list.map((m) => { m.updateMatrix(); const g = m.geometry.clone(); g.applyMatrix4(m.matrix); return g; });
      if (geos.some((g) => !g.index)) geos = geos.map((g) => (g.index ? g.toNonIndexed() : g));
      for (const g of geos) for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
      let merged = null;
      try { merged = mergeGeometries(geos, false); } catch { merged = null; }
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, list[0].material);
      parent.add(mesh);
      for (const m of list) parent.remove(m);
      if (gibSet.has(list[0])) { const rm = new Set(list); this.gibParts = this.gibParts.filter((m) => !rm.has(m)); this.gibParts.push(mesh); }
    }
  }
  joint(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
  sphere(ox, oy, oz, r, part = 'body', mult = 1) { this.sphereDefs.push({ ox, oy, oz, r, part, mult }); }
  get player() { return this.game.player; }
  aimPoint() { return new THREE.Vector3(this.position.x, this.position.y + this.height * 0.6, this.position.z); }
  updateSpheres() {
    const c = Math.cos(this.facing), s = Math.sin(this.facing);
    for (let i = 0; i < this.sphereDefs.length; i++) {
      const d = this.sphereDefs[i], h = this.hitSpheres[i];
      h.x = this.position.x + d.ox * c + d.oz * s; h.z = this.position.z - d.ox * s + d.oz * c; h.y = this.position.y + d.oy;
    }
  }
  awaken() {
    if (this.aware) return;
    this.aware = true; this.onAlert();
    this.game.onEnemyAlert(this);
  }
  onAlert() {}
  perceive(dt) {
    this.losT -= dt;
    const p = this.player;
    this.distToPlayer = Math.hypot(p.pos.x - this.position.x, p.pos.y - this.position.y, p.pos.z - this.position.z);
    if (this.losT <= 0) {
      this.losT = 0.2 + rand(0, 0.1);
      const ey = this.position.y + this.height * 0.85;
      this.canSee = this.distToPlayer < 90 && this.game.physics.lineOfSight(this.position.x, ey, this.position.z, p.pos.x, p.pos.y + 1.5, p.pos.z);
      if (!this.aware && ((this.canSee && this.distToPlayer < this.aggroRange) || this.distToPlayer < 7)) this.awaken();
    }
  }
  turnToward(yaw, rate, dt) {
    const d = angleWrap(yaw - this.facing);
    const step = rate * dt;
    this.facing = angleWrap(this.facing + clamp(d, -step, step));
    return Math.abs(d);
  }
  yawToPlayer() { const p = this.player.pos; return yawTo(p.x - this.position.x, p.z - this.position.z); }
  facePlayer(rate, dt) { return this.turnToward(this.yawToPlayer(), rate, dt); }
  // navigate toward target on the nav grid
  moveTo(tx, tz, speed, dt, face = true, turnRate = 8) {
    const nav = this.game.nav, p = this.position;
    let wx = tx, wz = tz;
    const direct = dist2D(p.x, p.z, tx, tz) < 2 || nav.lineWalkable(p.x, p.z, tx, tz, this.big);
    if (!direct) {
      this.pathT -= dt;
      const goalMoved = dist2D(this.pathGoal.x, this.pathGoal.z, tx, tz) > 3;
      if ((!this.path || this.pathT <= 0 || goalMoved) && this.game.pathBudget > 0) {
        this.game.pathBudget--;
        this.path = nav.findPath(p.x, p.z, tx, tz, this.big, this.big ? 4000 : 3000);
        this.pathIdx = 0; this.pathT = 0.8 + rand(0, 0.4); this.pathGoal.set(tx, 0, tz);
      }
      if (this.path && this.path.length) {
        while (this.pathIdx < this.path.length - 1 && dist2D(p.x, p.z, this.path[this.pathIdx].x, this.path[this.pathIdx].z) < 0.9) this.pathIdx++;
        const wp = this.path[Math.min(this.pathIdx, this.path.length - 1)];
        wx = wp.x; wz = wp.z;
      }
    } else this.path = null;
    const dx = wx - p.x, dz = wz - p.z, d = Math.hypot(dx, dz);
    if (d > 0.05) {
      const k = 1 - Math.exp(-10 * dt);
      this.vel.x += ((dx / d) * speed - this.vel.x) * k;
      this.vel.z += ((dz / d) * speed - this.vel.z) * k;
      if (face) this.turnToward(yawTo(dx, dz), turnRate, dt);
    }
    this.moveSpeed = Math.hypot(this.vel.x, this.vel.z);
  }
  stop(dt, k = 10) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; this.moveSpeed = Math.hypot(this.vel.x, this.vel.z); }
  // strafe around the player, keeping to walkable ground
  strafe(speed, dt, dist = null) {
    const p = this.player.pos, me = this.position;
    const dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz) || 1;
    let sx = -dz / d * this.strafeDir, sz = dx / d * this.strafeDir;
    if (dist !== null) { const err = (d - dist) / d; sx += dx / d * clamp(err * 2, -1, 1); sz += dz / d * clamp(err * 2, -1, 1); }
    const ahead = this.game.nav.lineWalkable(me.x, me.z, me.x + sx * 2.5, me.z + sz * 2.5, this.big);
    if (!ahead) { this.strafeDir *= -1; sx = -sx; sz = -sz; }
    const k = 1 - Math.exp(-6 * dt);
    this.vel.x += (sx * speed - this.vel.x) * k; this.vel.z += (sz * speed - this.vel.z) * k;
    this.moveSpeed = Math.hypot(this.vel.x, this.vel.z);
  }
  takeDamage(amount, info = {}) {
    if (!this.alive || this.state === 'executed') return null;
    let mult = this.damageMult ? this.damageMult(info) : 1;
    if (this.state === 'spawn') mult *= 0.5;
    const dmg = amount * mult;
    this.hp -= dmg;
    this.flash = 1;
    if (!this.aware) this.awaken();
    if (info.knockback && info.dir && !this.anchored) {
      const k = info.knockback / this.mass;
      this.knock.x += info.dir.x * k; this.knock.z += info.dir.z * k;
      if (!this.flying) this.knock.y = Math.min(4, this.knock.y + k * 0.15);
    }
    if (this.hp <= 0) { this.die(info); return { dealt: dmg + this.hp, killed: true }; }
    if (!this.staggered && this.hp <= this.staggerHp && info.source !== 'enemy' && this.state !== 'spawn') this.enterStagger();
    else if (!this.staggered && this.canPain(dmg, info)) { this.painT = 0.22; this.atk = null; this.state = 'pain'; this.onPain(); }
    return { dealt: dmg, killed: false };
  }
  canPain(dmg, info) { return dmg >= (this.painThreshold || 30) && (!this.atk || this.atk.interruptible !== false) && (info.heavy || Math.random() < 0.6); }
  onPain() {}
  enterStagger() {
    this.staggered = true; this.state = 'stagger'; this.staggerT = 4.0; this.atk = null;
    this.game.audio.play('staggered', { pos: this.position, volume: 0.8 });
    this.onStagger();
  }
  onStagger() {}
  canExecute() { return this.alive && this.staggered && this.state === 'stagger'; }
  die(info = {}) {
    if (!this.alive) return;
    this.alive = false;
    const g = this.game;
    g.onEnemyKilled(this, info);
    this.deathSound();
    if (info.execute && g.gore) g.gore.execute(this, info);
    else this.gib(info.dir || new THREE.Vector3(0, 0, 0), info.explosive || info.heavy || info.execute ? 1.4 : 1);
  }
  deathSound() {}
  gib(dir, force = 1) {
    const g = this.game, fx = g.fx;
    this.group.updateMatrixWorld(true);
    const center = this.aimPoint();
    for (const m of this.mats) { if (m.emissive && m.userData.baseEmissive) m.emissive.copy(m.userData.baseEmissive); }
    for (const m of this.gibParts) {
      if (!m.parent) continue;
      g.scene.attach(m);
      const away = new THREE.Vector3().subVectors(m.position, center).normalize();
      const v = away.multiplyScalar(rand(3, 7) * force).addScaledVector(dir, rand(3, 7) * force); v.y += rand(2, 6) * force;
      fx.addGib(m, v, { life: rand(5, 9), bleed: Math.random() < 0.6, radius: 0.15 });
    }
    fx.meatChunks(center, Math.floor(5 * force + 2), dir, 6 * force);
    fx.bloodSpray(center, dir, 3 * force);
    fx.bloodDecal(this.position.x, this.position.y, this.position.z, rand(1.6, 2.6) * (this.radius / 0.45) ** 0.5);
    g.audio.play('gib', { pos: center, volume: 0.9 });
    g.scene.remove(this.group);
  }
  remove() { this.alive = false; this.game.scene.remove(this.group); }
  // pull a stuck enemy back into the arena with the normal spawn effect
  relocate(x, y, z) {
    this.position.set(x, y, z); this.vel.set(0, 0, 0); this.group.position.copy(this.position);
    this.path = null; this.atk = null; this.staggered = false;
    this.spawnT = 0.9; this.state = 'spawn';
    this.game.fx.spawnPortal(this.position); this.game.audio.play('spawn', { pos: this.position, volume: 0.8 });
  }

  update(dt) {
    if (!this.alive) return;
    this.flash = Math.max(0, this.flash - dt * 7);
    if (this.state === 'spawn') {
      this.spawnT -= dt;
      const k = clamp(1 - this.spawnT / 0.9, 0, 1);
      this.model.position.y = -this.height * (1 - k);
      if (Math.random() < 0.6) this.game.fx.fire({ x: this.position.x + rand(-0.6, 0.6), y: this.position.y, z: this.position.z + rand(-0.6, 0.6) }, 1.2, 0.4);
      if (this.spawnT <= 0) { this.model.position.y = 0; this.state = 'idle'; this.awaken(); }
      this.facePlayer(4, dt);
      this.finishUpdate(dt);
      return;
    }
    this.perceive(dt);
    if (this.state === 'stagger') {
      this.staggerT -= dt; this.stop(dt);
      if (this.staggerT <= 0) { this.staggered = false; this.state = 'idle'; this.hp = Math.max(this.hp, this.staggerHp + 1); }
      if (Math.random() < 0.15) this.game.fx.sparks(this.aimPoint(), null, 1, [1, 0.6, 0.2], 2);
    } else if (this.state === 'executed') { this.stop(dt, 30); }
    else if (this.state === 'pain') { this.painT -= dt; this.stop(dt, 6); if (this.painT <= 0) this.state = 'idle'; }
    else if (this.aware) { this.attackCool -= dt; this.think(dt); }
    else this.idleThink(dt);
    this.finishUpdate(dt);
  }
  idleThink(dt) { this.stop(dt); }
  finishUpdate(dt) {
    // physics
    if (!this.flying || this.staggered || this.forceGravity) this.vel.y -= 24 * dt;
    const kx = this.knock.x, kz = this.knock.z;
    this.vel.x += kx; this.vel.z += kz; if (!this.flying) this.vel.y += this.knock.y;
    this.game.physics.moveCharacter(this.body, dt);
    this.vel.x -= kx; this.vel.z -= kz;
    const kd = Math.exp(-7 * dt); this.knock.multiplyScalar(kd);
    if (this.body.grounded && !this.flying) this.knock.y = 0;
    // fall into the abyss
    if (this.position.y < this.game.level.killY) { this.hp = 0; this.die({}); return; }
    // hazard
    if (this.body.groundBox && this.body.groundBox.hazard && !this.flying) { this.hazT = (this.hazT || 0) - dt; if (this.hazT <= 0) { this.hazT = 0.5; this.takeDamage(10, { source: 'enemy' }); } }
    this.separate();
    this.animate(dt);
    this.group.position.copy(this.position);
    this.group.rotation.y = this.facing;
    this.updateSpheres();
    // emissive flash / stagger glow
    const sg = this.staggered && this.state !== 'executed' ? 0.3 + 0.25 * Math.sin(this.game.time * 14) : 0;
    const f = Math.max(this.flash, sg);
    if (f > 0.01 || this._lastF > 0.01) {
      for (const m of this.mats) {
        if (!m.emissive) continue;
        if (this.staggered && this.state !== 'executed') m.emissive.setRGB(0.9 * f, 0.28 * f, 0.04 * f);
        else m.emissive.setRGB(f * 0.75, f * 0.5, f * 0.4);
        if (f < 0.01 && m.userData.baseEmissive) m.emissive.copy(m.userData.baseEmissive);
        m.emissiveIntensity = f > 0.01 ? 1 : m.userData.baseEI;
      }
    }
    this._lastF = f;
  }
  separate() {
    for (const o of this.game.actors()) {
      if (o === this || !o.alive || !o.solid) continue;
      const dx = this.position.x - o.position.x, dz = this.position.z - o.position.z;
      const r = this.radius + o.radius, d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-6 && Math.abs(this.position.y - o.position.y) < 2) {
        const d = Math.sqrt(d2), push = (r - d) * 0.5;
        const w = o.mass / (this.mass + o.mass);
        this.game.physics._moveAxis(this.body, 0, (dx / d) * push * w * 2);
        this.game.physics._moveAxis(this.body, 2, (dz / d) * push * w * 2);
      }
    }
  }
  // check if player is within a capsule-ish distance of point
  playerNear(x, y, z, r) {
    const p = this.player.pos;
    const dy = y < p.y ? p.y - y : y > p.y + 1.8 ? y - (p.y + 1.8) : 0;
    return Math.hypot(p.x - x, dy, p.z - z) < r + 0.4;
  }
  forwardPoint(dist, out = new THREE.Vector3()) { return out.set(this.position.x - Math.sin(this.facing) * dist, this.position.y, this.position.z - Math.cos(this.facing) * dist); }
}
