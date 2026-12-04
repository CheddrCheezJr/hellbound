// Projectiles for player and enemies (fireballs, acid, energy bolts, orbs, soul waves, meteors...).
import * as THREE from 'three';
import { segPointDist2, segSegDist2, rand } from '../core/util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q0 = new THREE.Vector3(), _q1 = new THREE.Vector3();
const _ray = {};

export class Projectiles {
  constructor(game) {
    this.game = game; this.list = [];
    const glowMat = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.geo = { sphere: new THREE.SphereGeometry(1, 12, 8), bolt: new THREE.CylinderGeometry(0.35, 0.35, 1, 6).rotateX(Math.PI / 2) };
    this.mats = {
      fire: glowMat(0xff7a20), fireCore: new THREE.MeshBasicMaterial({ color: 0xffe0a0 }),
      acid: glowMat(0xc8a020), bolt: glowMat(0xff9040), orb: glowMat(0xff5010), soul: glowMat(0xff2a10), hook: null,
    };
    // soul wave crescent
    const cres = new THREE.RingGeometry(1.4, 2.2, 32, 1, Math.PI * 0.15, Math.PI * 0.7); cres.rotateX(-Math.PI / 2); cres.rotateY(Math.PI);
    this.geo.crescent = cres;
    this.mats.crescent = new THREE.MeshBasicMaterial({ color: 0xff3a14, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  }
  clear() { for (const p of this.list) this.game.scene.remove(p.mesh); this.list = []; }
  spawn(o) {
    const p = {
      pos: o.pos.clone(), prev: o.pos.clone(), vel: o.vel.clone(), radius: o.radius || 0.3, damage: o.damage || 10,
      owner: o.owner || 'enemy', life: o.life || 5, type: o.type || 'fire', gravity: o.gravity || 0,
      splash: o.splash || null, reflectable: o.reflectable !== false && o.owner !== 'player', pierce: o.pierce || false,
      hitSet: new Set(), homing: o.homing || null, homingRate: o.homingRate || 0, onHitPlayer: o.onHitPlayer || null,
      onImpact: o.onImpact || null, trail: o.trail || o.type, dead: false, age: 0, knockback: o.knockback || 0,
      lowHeight: o.lowHeight || null, ignoreWalls: !!o.ignoreWalls, stagger: o.stagger, meterMult: o.meterMult, weapon: o.weapon, impactPower: o.impactPower || 0,
    };
    p.mesh = this.makeMesh(p.type, p.radius);
    p.mesh.position.copy(p.pos);
    this.game.scene.add(p.mesh);
    this.list.push(p);
    return p;
  }
  makeMesh(type, r) {
    const g = new THREE.Group();
    if (type === 'fire' || type === 'meteor' || type === 'firewave') {
      const core = new THREE.Mesh(this.geo.sphere, this.mats.fireCore); core.scale.setScalar(r * 0.55); g.add(core);
      const halo = new THREE.Mesh(this.geo.sphere, this.mats.fire); halo.scale.setScalar(r * 1.15); g.add(halo);
    } else if (type === 'acid') {
      const core = new THREE.Mesh(this.geo.sphere, this.mats.acid); core.scale.setScalar(r); g.add(core);
    } else if (type === 'bolt' || type === 'wrathsoul') {
      const core = new THREE.Mesh(this.geo.bolt, this.mats.fireCore); core.scale.set(r * 0.6, r * 0.6, r * 5); g.add(core);
      const halo = new THREE.Mesh(this.geo.bolt, type === 'wrathsoul' ? this.mats.soul : this.mats.bolt); halo.scale.set(r * 1.6, r * 1.6, r * 7); g.add(halo);
    } else if (type === 'orb') {
      const core = new THREE.Mesh(this.geo.sphere, this.mats.fireCore); core.scale.setScalar(r * 0.6); g.add(core);
      const halo = new THREE.Mesh(this.geo.sphere, this.mats.orb); halo.scale.setScalar(r * 1.3); g.add(halo);
    } else if (type === 'soulwave') {
      const m = new THREE.Mesh(this.geo.crescent, this.mats.crescent); m.scale.setScalar(r / 2.2); g.add(m);
    } else if (type === 'hook') {
      const mat = this.game.materials.iron;
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 1.4), mat); g.add(shaft);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.9, 4).rotateX(-Math.PI / 2), mat); tip.position.z = -1.0; g.add(tip);
      const glow = new THREE.Mesh(this.geo.sphere, this.mats.fire); glow.scale.setScalar(0.6); glow.position.z = -0.8; g.add(glow);
    }
    return g;
  }
  remove(p) { p.dead = true; this.game.scene.remove(p.mesh); }

  update(dt) {
    const g = this.game, phys = g.physics, fx = g.fx, player = g.player;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (p.dead) { this.list.splice(i, 1); continue; }
      p.age += dt; p.life -= dt;
      if (p.life <= 0) { this.impact(p, null, null); this.list.splice(i, 1); continue; }
      if (p.homing && p.homing.alive !== false) {
        const tp = p.homing.aimPoint ? p.homing.aimPoint() : p.homing.position;
        _a.subVectors(tp, p.pos).normalize().multiplyScalar(p.vel.length());
        p.vel.lerp(_a, Math.min(1, p.homingRate * dt));
      }
      p.vel.y -= p.gravity * dt;
      p.prev.copy(p.pos);
      p.pos.addScaledVector(p.vel, dt);
      if (p.lowHeight !== null) { // ground-hugging fire wave
        const gy = phys.groundAt(p.pos.x, p.pos.z, p.pos.y + 1.5);
        if (gy > -100) p.pos.y = gy + p.lowHeight;
      }
      p.mesh.position.copy(p.pos);
      if (p.type === 'bolt' || p.type === 'wrathsoul' || p.type === 'hook' || p.type === 'soulwave') { _b.copy(p.pos).add(p.vel); p.mesh.lookAt(_b); }
      // trails
      if (p.type === 'fire' || p.type === 'meteor' || p.type === 'firewave') {
        fx.glow.emit({ x: p.pos.x + rand(-0.1, 0.1), y: p.pos.y + rand(-0.1, 0.1), z: p.pos.z + rand(-0.1, 0.1), vx: rand(-0.5, 0.5), vy: rand(0, 1), vz: rand(-0.5, 0.5), life: 0.35, size: p.radius * 2.2, size1: 0.05, color: [1, 0.5, 0.12], color1: [0.5, 0.05, 0], alpha: 0.8, alpha1: 0 });
        if (p.type === 'meteor') fx.smoke.emit({ x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: 0, vy: 0.5, vz: 0, life: 1.2, size: 0.8, size1: 2.5, color: [0.1, 0.06, 0.05], alpha: 0.5, alpha1: 0 });
      } else if (p.type === 'acid') {
        fx.glow.emit({ x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: 0, vy: -0.5, vz: 0, life: 0.3, size: 0.3, size1: 0.05, color: [0.8, 0.6, 0.1], alpha: 0.8, alpha1: 0 });
      } else if (p.type === 'bolt' || p.type === 'wrathsoul') {
        fx.glow.emit({ x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: 0, vy: 0, vz: 0, life: 0.12, size: p.radius * 3, size1: 0.02, color: p.type === 'wrathsoul' ? [1, 0.2, 0.08] : [1, 0.55, 0.2], alpha: 0.9, alpha1: 0 });
      } else if (p.type === 'orb') {
        for (let k = 0; k < 2; k++) fx.glow.emit({ x: p.pos.x + rand(-0.3, 0.3), y: p.pos.y + rand(-0.3, 0.3), z: p.pos.z + rand(-0.3, 0.3), vx: rand(-1, 1), vy: rand(-1, 1), vz: rand(-1, 1), life: 0.3, size: 0.4, size1: 0.05, color: [1, 0.4, 0.1], alpha: 1, alpha1: 0 });
      } else if (p.type === 'soulwave') {
        fx.glow.emit({ x: p.pos.x + rand(-1.5, 1.5), y: p.pos.y + rand(-0.2, 0.2), z: p.pos.z + rand(-1.5, 1.5), vx: 0, vy: rand(0, 1), vz: 0, life: 0.4, size: 0.3, size1: 0.02, color: [1, 0.25, 0.08], alpha: 1, alpha1: 0 });
      }
      // wall collision
      const seg = p.pos.distanceTo(p.prev);
      if (seg > 0 && !p.ignoreWalls) {
        _a.subVectors(p.pos, p.prev).divideScalar(seg);
        const t = phys.raycast(p.prev.x, p.prev.y, p.prev.z, _a.x, _a.y, _a.z, seg + p.radius * 0.5, _ray);
        if (t < Infinity) {
          if (_ray.box && _ray.box.breakable && p.owner === 'player') _ray.box.breakable.damage(p.damage * 2, p.pos);
          p.pos.set(_ray.x, _ray.y, _ray.z);
          this.impact(p, null, new THREE.Vector3(_ray.nx, _ray.ny, _ray.nz));
          this.list.splice(i, 1); continue;
        }
      }
      if (p.owner === 'player') {
        let hitAny = false;
        for (const tg of g.targets()) {
          if (!tg.alive || p.hitSet.has(tg)) continue;
          for (const s of tg.hitSpheres) {
            const rr = s.r + p.radius;
            if (segPointDist2(p.prev.x, p.prev.y, p.prev.z, p.pos.x, p.pos.y, p.pos.z, s.x, s.y, s.z) <= rr * rr) {
              p.hitSet.add(tg);
              const dir = p.vel.clone().normalize();
              const mult = s.mult || 1;
              g.combat.damage(tg, p.damage * mult, { dir, point: new THREE.Vector3(s.x, s.y, s.z).addScaledVector(dir, -s.r * 0.7), part: s.part, weapon: p.weapon || p.type, knockback: p.knockback, stagger: p.stagger, meterMult: p.meterMult });
              fx.bloodSpray(new THREE.Vector3(s.x, s.y, s.z), dir, p.type === 'soulwave' ? 2 : 0.5);
              hitAny = true;
              break;
            }
          }
          if (hitAny && !p.pierce) break;
          hitAny = hitAny && !p.pierce;
        }
        if (hitAny && !p.pierce) { this.impact(p, null, null); this.list.splice(i, 1); continue; }
      } else if (player.alive) {
        _q0.set(player.pos.x, player.pos.y + 0.35, player.pos.z); _q1.set(player.pos.x, player.pos.y + 1.55, player.pos.z);
        const rr = 0.42 + p.radius;
        if (segSegDist2(p.prev, p.pos, _q0, _q1) <= rr * rr) {
          if (p.onHitPlayer) p.onHitPlayer(p);
          else player.takeDamage(p.damage, p.prev, { knockback: p.knockback, type: p.type });
          this.impact(p, null, null, true);
          this.list.splice(i, 1); continue;
        }
      }
    }
  }
  // reflect enemy projectiles in an arc in front of the player (sword parry)
  reflectInArc(origin, forward, range, speedMult = 1.6) {
    let n = 0;
    for (const p of this.list) {
      if (p.owner !== 'enemy' || !p.reflectable || p.dead) continue;
      _a.subVectors(p.pos, origin);
      const d = _a.length();
      if (d > range) continue;
      _a.divideScalar(d || 1);
      if (_a.dot(forward) < 0.2) continue;
      p.owner = 'player';
      p.vel.copy(forward).multiplyScalar(p.vel.length() * speedMult + 10);
      p.damage *= 3; p.life = 4; p.reflectable = false;
      n++;
      this.game.fx.sparks(p.pos, forward, 14, [1, 0.8, 0.4], 9);
    }
    return n;
  }
  impact(p, target, normal, hitPlayer = false) {
    const g = this.game, fx = g.fx;
    this.remove(p);
    if (p.onImpact) p.onImpact(p);
    if (p.type === 'fire' || p.type === 'firewave') {
      fx.explosion(p.pos, p.splash ? p.splash.radius * 0.7 : 0.9, [1, 0.5, 0.12], { noRing: true });
      g.audio.play('fireImpact', { pos: p.pos, volume: 0.7 });
    } else if (p.type === 'meteor') {
      fx.explosion(p.pos, 2.4, [1, 0.45, 0.1], { groundY: p.pos.y });
      g.audio.play('explosion', { pos: p.pos, volume: 0.8 });
      g.addTrauma(0.25, p.pos);
    } else if (p.type === 'acid') {
      fx.sparks(p.pos, normal, 10, [0.9, 0.7, 0.2], 5); fx.dust(p.pos, normal, 3, [0.3, 0.25, 0.1]);
      g.audio.play('hitStone', { pos: p.pos, volume: 0.5 });
    } else if (p.type === 'bolt') {
      fx.sparks(p.pos, normal, 8, [1, 0.6, 0.25], 6);
      fx.glow.emit({ x: p.pos.x, y: p.pos.y, z: p.pos.z, life: 0.1, size: 0.8, size1: 0.2, color: [1, 0.5, 0.2], alpha: 1, alpha1: 0 });
    } else if (p.type === 'orb') {
      fx.explosion(p.pos, 3.2, [1, 0.45, 0.12]);
      g.audio.play('abyssalBlast', { pos: p.pos });
      g.addTrauma(0.3, p.pos);
      if (p.impactPower) g.impact({ power: p.impactPower, frames: p.impactPower >= 0.6 ? 1 : 0, pos: p.pos });
    } else if (p.type === 'wrathsoul') {
      fx.explosion(p.pos, 1.6, [1, 0.25, 0.08], { noRing: true });
    } else if (p.type === 'soulwave') {
      fx.sparks(p.pos, normal, 20, [1, 0.3, 0.1], 8);
    }
    if (p.splash) {
      g.combat.radial(p.pos, p.splash.radius, p.splash.damage, {
        source: p.owner === 'player' ? 'player' : 'enemy', hurtPlayer: p.owner !== 'player' && !hitPlayer,
        playerDamage: p.splash.playerDamage, knockback: p.splash.knockback || 4, weapon: p.weapon || p.type, meterMult: p.meterMult, stagger: p.stagger,
      });
    }
  }
}
