// First-person player controller: fast movement, sprint, jump buffer/coyote time, dash charges,
// camera feel (bob, landing dip, step smoothing, recoil, shake, roll) and damage/hazards.
import * as THREE from 'three';
import { clamp, damp, noise1, lerp } from '../core/util.js';

const DIFF = { mortal: 0.55, damned: 1.0, hellbound: 1.45 };

export class Player {
  constructor(game) {
    this.game = game;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.body = { pos: this.pos, vel: this.vel, radius: 0.4, height: 1.8, stepHeight: 0.6, grounded: false };
    this.yaw = 0; this.pitch = 0;
    this.ammo = { shells: 24, slugs: 0, cells: 0 };
    this.maxAmmo = { shells: 50, slugs: 24, cells: 300 };
    this.owned = new Set();
    this._fwd = new THREE.Vector3(); this._right = new THREE.Vector3(); this._wish = new THREE.Vector3(); this._wn = new THREE.Vector3(); this._ray = {};
    this.relicIds = [];
    this.reset({ x: 0, y: 0, z: 0, yaw: 0 });
  }
  reset(spawn, state = null) {
    this.pos.set(spawn.x, spawn.y, spawn.z); this.vel.set(0, 0, 0);
    this.yaw = spawn.yaw || 0; this.pitch = 0;
    this.maxHealth = 100; this.health = 100; this.alive = true;
    this.dashMax = 3; this.stamina = 3; this.dashCharges = 3; this.dashRecharge = 0; this.dashTime = 0; this.dashDir = new THREE.Vector3();
    this.sliding = false; this.slideDir = new THREE.Vector3(0, 0, -1); this.slideSpeed = 0; this.slideCam = 0; this.slamming = false; this.slamStartY = 0; this.slamPower = 0; this.slamBounceT = 0;
    this.wallJumps = 3; this.wallSliding = false; this.speed = 0; this.airLock = 0;
    if (this.slideLoop) { this.slideLoop.stop(); this.slideLoop = null; } if (this.windLoop) { this.windLoop.stop(); this.windLoop = null; }
    this.coyote = 0; this.jumpBuffer = 0; this.airTime = 0;
    this.viewOffset = 0; this.landDip = 0; this.bobPhase = 0; this.bobAmt = 0; this.stepAcc = 0;
    this.recoilPitch = 0; this.recoilVel = 0; this.roll = 0; this.fovKick = 0;
    this.meter = 0; this.meterFullNotified = false;
    this.invuln = 0; this.locked = false; this.hurtTime = 0;
    this.lastSafe = this.pos.clone(); this.safeTimer = 0;
    this.hazardTick = 0; this.burning = 0;
    this.damageMult = 1; this.zoom = 0; this.sensMult = 1;
    this.lowHpLoop = null;
    if (state) {
      this.health = Math.max(state.health ?? 100, 60);
      Object.assign(this.ammo, state.ammo || {});
      this.owned = new Set(state.owned || ['hellbreaker', 'soulreaver']);
    } else {
      this.ammo = { shells: 24, slugs: 0, cells: 0 };
      this.owned = new Set(['hellbreaker', 'soulreaver']);
    }
    this.applyRelics();
    this.health = Math.min(this.health, this.maxHealth);
  }
  applyRelics() {
    const r = this.game.save ? this.game.save.data.relics : [];
    this.relicIds = r;
    this.mods = { speed: r.includes('hoof') ? 1.12 : 1, dashRecharge: r.includes('hoof') ? 0.7 : 1, melee: r.includes('knuckle') ? 1.4 : 1, gloryHeal: r.includes('knuckle') ? 10 : 0, meter: r.includes('ember') ? 1.45 : 1 };
  }
  get eyeHeight() { return 1.62; }
  eye(out) { return out.set(this.pos.x, this.pos.y + this.eyeHeight + this.viewOffset, this.pos.z); }
  forward(out) { const cp = Math.cos(this.pitch); return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp); }
  addMeter(v) {
    if (!this.alive) return;
    const before = this.meter;
    this.meter = clamp(this.meter + v * this.mods.meter, 0, 100);
    if (before < 100 && this.meter >= 100 && !this.meterFullNotified) { this.meterFullNotified = true; this.game.audio.play('meterFull', { ui: true }); this.game.hud.notify('WRATH IS READY — PRESS [G]', 'gold'); }
    if (this.meter < 100) this.meterFullNotified = false;
  }
  heal(n, overcap = false) {
    const cap = overcap ? this.maxHealth * 1.5 : this.maxHealth;
    if (this.health >= cap) return false;
    this.health = Math.min(cap, this.health + n);
    this.game.hud.healPulse();
    return true;
  }
  addRecoil(pitch) { this.recoilVel += pitch * 22; }
  takeDamage(amount, fromPos, opts = {}) {
    const g = this.game;
    if (!this.alive || this.invuln > 0 || this.locked || g.godMode) return;
    const mult = DIFF[g.settings.get('difficulty')] || 1;
    const dmg = amount * mult;
    this.health -= dmg;
    g.stats.damageTaken += dmg;
    this.hurtTime = 0.4;
    g.hud.damage(dmg, fromPos ? Math.atan2(fromPos.x - this.pos.x, fromPos.z - this.pos.z) : null);
    g.post.u.uDamage.value = Math.min(1, g.post.u.uDamage.value + dmg / 40);
    g.addTrauma(Math.min(0.6, 0.15 + dmg / 60));
    if (dmg >= 24) g.impact({ power: clamp(dmg / 45, 0.5, 1), frames: dmg >= 36 ? 2 : 1, mode: 'blood', pos: fromPos ? fromPos.clone().setY(this.pos.y + 1.2) : null, invertFirst: false, punch: 0.6 });
    g.audio.play('hurt', { volume: Math.min(1, 0.4 + dmg / 30), throttle: 0.15, important: true });
    if (opts.knockback && fromPos) {
      const dx = this.pos.x - fromPos.x, dz = this.pos.z - fromPos.z, d = Math.hypot(dx, dz) || 1;
      this.vel.x += (dx / d) * opts.knockback; this.vel.z += (dz / d) * opts.knockback;
      this.vel.y = Math.max(this.vel.y, opts.knockback * 0.35);
      this.body.grounded = false;
    }
    this.roll += (Math.random() - 0.5) * 0.08;
    if (this.health <= 0) { this.health = 0; this.die(); }
  }
  die() {
    if (!this.alive) return;
    this.alive = false;
    this.game.onPlayerDeath();
  }

  // Movement model (momentum-based): always-fast running, 3-charge dash with i-frames, dash-jump,
  // momentum slide + slide-jump, ground slam + slam bounce, wall jumps (3 per airtime) and wall sliding.
  update(dt) {
    const g = this.game, input = g.input, s = g.settings, phys = g.physics;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.hurtTime > 0) this.hurtTime -= dt;
    const canAct = !this.locked && this.alive;
    // ---- look ----
    if (canAct) {
      const sens = 0.0022 * s.get('sensitivity') * this.sensMult;
      this.yaw -= input.mouseDX * sens;
      this.pitch -= input.mouseDY * sens * (s.get('invertY') ? -1 : 1);
      this.pitch = clamp(this.pitch, -1.5, 1.5);
    }
    const M = this.mods;
    const RUN = 15.5 * M.speed * (this.zoom > 0.5 ? 0.65 : 1);
    const JUMP = 10.6, GRAV = 30;
    // ---- stamina (3 dash charges, continuous regen) ----
    if (this.dashTime <= 0 && this.stamina < 3) this.stamina = Math.min(3, this.stamina + dt / (0.9 * M.dashRecharge));
    this.dashCharges = Math.floor(this.stamina + 1e-6); this.dashRecharge = this.stamina - this.dashCharges;
    const fwd = this._fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = this._right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    let mx = 0, mz = 0;
    if (canAct) {
      if (input.isDown('forward')) mz += 1; if (input.isDown('back')) mz -= 1;
      if (input.isDown('right')) mx += 1; if (input.isDown('left')) mx -= 1;
    }
    const wish = this._wish.set(0, 0, 0).addScaledVector(fwd, mz).addScaledVector(right, mx);
    const hasWish = wish.lengthSq() > 0; if (hasWish) wish.normalize();
    const grounded = this.body.grounded;
    if (grounded) { this.coyote = 0.1; this.airTime = 0; this.wallJumps = 3; } else { this.coyote -= dt; this.airTime += dt; }
    if (input.hit('jump') && canAct) this.jumpBuffer = 0.13; else this.jumpBuffer -= dt;
    const slideHeld = canAct && input.isDown('slide');
    const slidePressed = canAct && input.hit('slide');
    if (this.slamBounceT > 0) this.slamBounceT -= dt;
    if (this.airLock > 0) this.airLock -= dt;
    // ---- dash ----
    if (input.hit('dash') && canAct && this.stamina >= 1 && this.dashTime <= 0) {
      this.stamina -= 1; this.dashTime = 0.15; this.invuln = Math.max(this.invuln, 0.17);
      this.dashDir.copy(hasWish ? wish : fwd);
      this.sliding = false; this.slamming = false;
      this.fovKick = 1;
      g.audio.play('dash');
      g.hud.dashFlash();
    }
    // ---- slide start / slam start ----
    if (slidePressed && !grounded && !this.slamming && this.dashTime <= 0 && this.heightAboveGround() > 1.2) {
      this.slamming = true; this.slamStartY = this.pos.y; this.sliding = false;
      this.vel.x = 0; this.vel.z = 0; this.vel.y = -72;
      g.audio.play('slamDive');
    }
    if (slideHeld && grounded && !this.sliding && this.dashTime <= 0 && !this.slamming) {
      const hs0 = Math.hypot(this.vel.x, this.vel.z);
      this.sliding = true;
      if (hs0 > 2) this.slideDir.set(this.vel.x / hs0, 0, this.vel.z / hs0); else this.slideDir.copy(hasWish ? wish : fwd);
      this.slideSpeed = Math.max(RUN * 1.3, hs0);
      g.audio.play('slideStart');
    }
    if (this.sliding && (!slideHeld || !canAct)) this.sliding = false;
    // ---- jumping (ground / coyote, slam bounce, dash-jump, slide-jump, wall jump) ----
    if (this.jumpBuffer > 0 && canAct) {
      if (this.coyote > 0) {
        let vy = JUMP;
        if (this.slamBounceT > 0) { vy = JUMP * (1.3 + this.slamPower * 0.85); this.slamBounceT = 0; g.audio.play('wallJump', { pitch: 0.7 }); g.fx.ring(this.pos.x, this.pos.y + 0.1, this.pos.z, 3, 0.3, 0xffa040); }
        if (this.dashTime > 0 && this.stamina >= 1) {
          // dash-jump: converts the dash into a huge horizontal leap (costs an extra charge)
          this.stamina -= 1; const sp = 30;
          this.vel.x = this.dashDir.x * sp; this.vel.z = this.dashDir.z * sp; vy = JUMP * 0.8; this.dashTime = 0;
          g.audio.play('dashJump'); this.fovKick = 1.4;
        } else if (this.sliding) {
          // slide-jump keeps all of the slide's momentum
          this.vel.x = this.slideDir.x * this.slideSpeed; this.vel.z = this.slideDir.z * this.slideSpeed;
          this.sliding = false;
        }
        this.vel.y = vy; this.coyote = 0; this.jumpBuffer = 0; this.body.grounded = false;
        g.audio.play('jump', { volume: 0.6 });
      } else if (this.wallJumps > 0 && !this.slamming) {
        const n = this.wallNormal(0.55);
        if (n) {
          this.wallJumps--;
          const hs = Math.hypot(this.vel.x, this.vel.z);
          const out = Math.max(13, hs * 0.7);
          // push off the wall; input along the wall is kept, input into the wall is ignored
          const into = hasWish ? Math.min(0, wish.x * n.x + wish.z * n.z) : 0;
          const tx = hasWish ? wish.x - n.x * into : 0, tz = hasWish ? wish.z - n.z * into : 0;
          this.vel.x = n.x * out + tx * 6; this.vel.z = n.z * out + tz * 6; this.airLock = 0.28;
          this.vel.y = JUMP * 1.02; this.jumpBuffer = 0; this.dashTime = 0;
          g.audio.play('wallJump', { pitch: 1 + (3 - this.wallJumps) * 0.12 });
          g.fx.dust(new THREE.Vector3(this.pos.x - n.x * 0.4, this.pos.y + 1, this.pos.z - n.z * 0.4), n, 4);
          this.roll += (n.x * Math.cos(this.yaw) - n.z * Math.sin(this.yaw)) * 0.06;
        }
      }
    }
    // ---- horizontal movement ----
    const hsNow = Math.hypot(this.vel.x, this.vel.z);
    if (this.dashTime > 0) {
      this.dashTime -= dt;
      this.vel.x = this.dashDir.x * 42; this.vel.z = this.dashDir.z * 42;
      this.vel.y = 0;
      if (this.dashTime <= 0) { const keep = Math.max(RUN, hsNow * 0.45); this.vel.x = this.dashDir.x * keep; this.vel.z = this.dashDir.z * keep; }
    } else if (this.slamming) {
      this.vel.x = 0; this.vel.z = 0; this.vel.y = Math.min(this.vel.y, -72);
    } else if (this.sliding) {
      // light steering toward input, speed preserved
      if (hasWish) { const k = Math.min(1, dt * 1.6); this.slideDir.lerp(wish, k).normalize(); }
      this.vel.x = this.slideDir.x * this.slideSpeed; this.vel.z = this.slideDir.z * this.slideSpeed;
      if (this.body.hitWall) this.slideSpeed = Math.max(4, this.slideSpeed * 0.5);
    } else if (grounded) {
      if (hsNow > RUN + 0.5) {
        // carried momentum bleeds off quickly but not instantly
        const k = Math.max(RUN, hsNow - 45 * dt) / hsNow;
        this.vel.x *= k; this.vel.z *= k;
        if (hasWish) { this.vel.x += wish.x * 20 * dt; this.vel.z += wish.z * 20 * dt; }
      } else {
        const k = 1 - Math.exp(-(hasWish ? 18 : 14) * dt);
        this.vel.x += (wish.x * RUN - this.vel.x) * k;
        this.vel.z += (wish.z * RUN - this.vel.z) * k;
      }
    } else {
      // air: accelerate toward input up to RUN, never cut momentum above it (only gentle drag)
      if (hasWish) {
        const along = this.vel.x * wish.x + this.vel.z * wish.z;
        const add = clamp(RUN - along, 0, 60 * dt * (this.airLock > 0 ? 0.12 : 1));
        this.vel.x += wish.x * add; this.vel.z += wish.z * add;
      }
      const hs = Math.hypot(this.vel.x, this.vel.z);
      if (hs > RUN) { const k = Math.max(RUN, hs - 3 * dt) / hs; this.vel.x *= k; this.vel.z *= k; }
    }
    // ---- gravity & wall slide ----
    if (this.dashTime <= 0 && !this.slamming) this.vel.y -= GRAV * dt;
    this.wallSliding = false;
    if (!grounded && !this.slamming && this.vel.y < -4 && hasWish && this.dashTime <= 0) {
      const n = this.wallNormal(0.35);
      if (n && wish.x * -n.x + wish.z * -n.z > 0.3) { this.vel.y = Math.max(this.vel.y, -4.5); this.wallSliding = true; if (Math.random() < 0.3) g.fx.dust(new THREE.Vector3(this.pos.x - n.x * 0.4, this.pos.y + 0.6, this.pos.z - n.z * 0.4), n, 1); }
    }
    if (this.vel.y < -75) this.vel.y = -75;
    const vyBefore = this.vel.y;
    const wasGrounded = grounded;
    phys.moveCharacter(this.body, dt, true);
    this.pushOutOfActors();
    // ---- slam impact ----
    if (this.slamming && this.body.grounded) {
      this.slamming = false;
      const fall = Math.max(0, this.slamStartY - this.pos.y);
      this.slamPower = clamp(fall / 14, 0, 1);
      this.slamBounceT = 0.28;
      const c = new THREE.Vector3(this.pos.x, this.pos.y + 0.4, this.pos.z);
      const slamHits = g.combat.radial(c, 4.5 + this.slamPower * 2, 22 + this.slamPower * 38, { knockback: 9, stagger: true, weapon: 'slam', noLOS: false, minFrac: 0.5 });
      g.impact({ power: 0.35 + this.slamPower * 0.45, frames: slamHits.length && this.slamPower > 0.55 ? 1 : 0, pos: c, sound: slamHits.length > 0 });
      for (const e of g.enemies) { if (e.alive && !e.flying && e.position.distanceTo(c) < 6) e.knock.y = Math.max(e.knock.y, 5 + this.slamPower * 4); }
      g.fx.ring(c.x, this.pos.y + 0.08, c.z, 5 + this.slamPower * 3, 0.35, 0xff7a30);
      g.fx.dust(c, null, 14, [0.3, 0.26, 0.22]);
      g.fx.sparks(c, null, 16, [1, 0.6, 0.25], 9);
      g.audio.play('slam', { size: 0.8 + this.slamPower * 0.6, important: true });
      g.addTrauma(0.25 + this.slamPower * 0.3);
      this.landDip = -0.35;
    }
    // step smoothing
    if (this.body.stepped && wasGrounded) this.viewOffset -= this.body.stepped;
    this.viewOffset = damp(this.viewOffset, 0, 14, dt);
    if (Math.abs(this.viewOffset) > 0.8) this.viewOffset = Math.sign(this.viewOffset) * 0.8;
    this.slideCam = damp(this.slideCam, this.sliding ? 1 : 0, 14, dt);
    // landing
    if (!wasGrounded && this.body.grounded && vyBefore < -6) {
      const k = clamp((-vyBefore - 6) / 18, 0, 1);
      this.landDip = Math.min(this.landDip, -0.06 - 0.16 * k);
      g.audio.play('land', { intensity: 0.4 + k });
    }
    this.landDip = damp(this.landDip, 0, 9, dt);
    // footsteps + bob
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.speed = hs;
    if (this.body.grounded && hs > 1 && !this.sliding) {
      this.bobPhase += dt * Math.min(hs, 16) * 0.72;
      this.stepAcc += hs * dt;
      if (this.stepAcc > 3.4) { this.stepAcc = 0; g.audio.play('step', { pitch: 0.85 + Math.random() * 0.3, volume: 0.8, reverb: 0.05 }); }
    }
    this.bobAmt = damp(this.bobAmt, this.body.grounded && !this.sliding ? clamp(hs / 16, 0, 1) : 0, 10, dt);
    if (this.sliding && Math.random() < 0.6) g.fx.sparks(new THREE.Vector3(this.pos.x, this.pos.y + 0.05, this.pos.z), null, 1, [1, 0.6, 0.3], 3);
    this.updateMoveLoops(hs);
    // hazards
    const gb = this.body.groundBox;
    if (this.body.grounded && gb && gb.hazard > 0) {
      this.hazardTick -= dt; this.burning = 0.4;
      if (this.hazardTick <= 0) { this.hazardTick = 0.25; this.takeDamage(gb.hazard * 0.25, null); }
      if (Math.random() < 0.5) g.fx.fire({ x: this.pos.x + (Math.random() - 0.5), y: this.pos.y, z: this.pos.z + (Math.random() - 0.5) }, 0.8);
    } else if (this.burning > 0) this.burning -= dt;
    // safe position tracking
    this.safeTimer -= dt;
    if (this.body.grounded && gb && !gb.hazard && this.safeTimer <= 0) {
      this.safeTimer = 0.4;
      const p = this.pos;
      let ok = true;
      for (const [ox, oz] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) { if (phys.groundAt(p.x + ox, p.z + oz, p.y + 0.2) < p.y - 1.0) { ok = false; break; } }
      if (ok) this.lastSafe.copy(this.pos);
    }
    if (this.pos.y < g.level.killY) {
      this.pos.copy(this.lastSafe); this.vel.set(0, 0, 0); this.sliding = false; this.slamming = false;
      this.takeDamage(20, null);
      g.hud.notify('THE ABYSS REJECTS YOU', 'red');
    }
    // recoil spring
    this.recoilVel += (-this.recoilPitch * 140 - this.recoilVel * 18) * dt;
    this.recoilPitch += this.recoilVel * dt;
    this.roll = damp(this.roll, -mx * 0.014 * clamp(hs / 12, 0, 1) + (this.sliding ? 0.05 : 0), 6, dt);
    this.fovKick = damp(this.fovKick, 0, 4, dt);
    // low health loop
    const low = this.alive && this.health < 30;
    if (low && !this.lowHpLoop && g.audio.ready) this.lowHpLoop = g.audio.loop('heartbeat', { volume: 0.5, interval: 0.75 });
    if ((!low || !this.alive) && this.lowHpLoop) { this.lowHpLoop.stop(); this.lowHpLoop = null; }
  }
  heightAboveGround() { const gy = this.game.physics.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.05); return gy > -1e8 ? this.pos.y - gy : 99; }
  // nearest wall within reach: returns its horizontal normal or null
  wallNormal(reach) {
    const phys = this.game.physics, p = this.pos, r = this.body.radius;
    let best = null, bd = Infinity;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
      for (const hy of [0.5, 1.3]) {
        const t = phys.raycast(p.x, p.y + hy, p.z, dx, 0, dz, r + reach, this._ray);
        if (t < bd && this._ray.hit && Math.abs(this._ray.ny) < 0.3) { bd = t; best = this._wn.set(this._ray.nx, 0, this._ray.nz).normalize(); }
      }
    }
    return best;
  }
  updateMoveLoops(hs) {
    const a = this.game.audio; if (!a.ready) return;
    if (this.sliding && this.body.grounded) { if (!this.slideLoop) this.slideLoop = a.loop('slide', { volume: 0.25 }); }
    else if (this.slideLoop) { this.slideLoop.stop(0.05); this.slideLoop = null; }
    const windV = clamp((hs - 14) / 30, 0, 1) * 0.35 + (this.slamming ? 0.35 : 0);
    if (windV > 0.01) { if (!this.windLoop) this.windLoop = a.loop('wind', { volume: 0.0001 }); this.windLoop.volume(windV); this.windLoop.set(clamp(hs / 45, 0, 1)); }
    else if (this.windLoop) { this.windLoop.stop(0.2); this.windLoop = null; }
  }
  // keep player out of enemy bodies and the boss
  pushOutOfActors() {
    for (const t of this.game.actors()) {
      if (!t.alive || !t.solid) continue;
      const r = t.radius + this.body.radius;
      const dx = this.pos.x - t.position.x, dz = this.pos.z - t.position.z;
      const d = Math.hypot(dx, dz);
      if (d < r && d > 0.001 && this.pos.y < t.position.y + t.height && this.pos.y + 1.8 > t.position.y) {
        const push = r - d;
        const nx = dx / d, nz = dz / d;
        const save = this.vel.clone();
        this.vel.set(nx * push / 0.016, 0, nz * push / 0.016);
        const vy = save.y;
        this.game.physics._moveAxis(this.body, 0, nx * push, true);
        this.game.physics._moveAxis(this.body, 2, nz * push, true);
        this.vel.copy(save); this.vel.y = vy;
      }
    }
  }
  updateCamera(cam, dt) {
    const g = this.game;
    const t = g.time;
    const bob = Math.sin(this.bobPhase * 2) * 0.045 * this.bobAmt;
    const bobX = Math.cos(this.bobPhase) * 0.03 * this.bobAmt;
    const shake = g.trauma * g.trauma * g.settings.get('shake');
    const sx = (noise1(t * 25) - 0.5) * shake * 0.5, sy = (noise1(t * 25 + 50) - 0.5) * shake * 0.5;
    const sr = (noise1(t * 20 + 100) - 0.5) * shake * 0.12;
    cam.position.set(this.pos.x, this.pos.y + this.eyeHeight + this.viewOffset + this.landDip + bob - this.slideCam * 0.75, this.pos.z);
    cam.position.x += Math.cos(this.yaw) * bobX; cam.position.z -= Math.sin(this.yaw) * bobX;
    cam.rotation.set(this.pitch + this.recoilPitch + sy * 0.1, this.yaw + sx * 0.1, this.roll + sr, 'YXZ');
    const baseFov = g.vFov(g.settings.get('fov'));
    const speedFov = clamp((this.speed - 16) / 26, 0, 1) * 9 + (this.slamming ? 4 : 0);
    this.speedFovS = damp(this.speedFovS || 0, speedFov, 6, dt);
    const fov = lerp(baseFov, baseFov * 0.55, this.zoom) + this.fovKick * 6 + this.speedFovS - (g.camPunch || 0) * 11;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
