// Damage resolution: hitscan rays, melee arcs and radial explosions against all damageable targets.
import * as THREE from 'three';
import { clamp } from '../core/util.js';

const _ray = {};
export class Combat {
  constructor(game) { this.game = game; this._o = new THREE.Vector3(); }
  targets() { return this.game.targets(); }
  // ray-sphere returning t or -1
  static raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
    const lx = ox - cx, ly = oy - cy, lz = oz - cz;
    const b = lx * dx + ly * dy + lz * dz;
    const c = lx * lx + ly * ly + lz * lz - r * r;
    const disc = b * b - c;
    if (disc < 0) return -1;
    const s = Math.sqrt(disc);
    let t = -b - s; if (t < 0) t = -b + s;
    return t < 0 ? -1 : t;
  }
  // Cast a ray; returns { hits: [{target, t, part, mult, point}], wall: {dist, point, normal, box} }
  hitscan(o, d, range, opts = {}) {
    const phys = this.game.physics;
    const wallT = phys.raycast(o.x, o.y, o.z, d.x, d.y, d.z, range, _ray);
    const wall = { dist: wallT, hit: _ray.hit, box: _ray.box, point: new THREE.Vector3(_ray.x, _ray.y, _ray.z), normal: new THREE.Vector3(_ray.nx, _ray.ny, _ray.nz) };
    if (!_ray.hit) wall.point.set(o.x + d.x * range, o.y + d.y * range, o.z + d.z * range);
    const hits = [];
    for (const tg of this.targets()) {
      if (!tg.alive || tg.untargetable) continue;
      let best = Infinity, bestS = null;
      for (const s of tg.hitSpheres) {
        const t = Combat.raySphere(o.x, o.y, o.z, d.x, d.y, d.z, s.x, s.y, s.z, s.r + (opts.fat || 0));
        if (t >= 0 && t < best) { best = t; bestS = s; }
      }
      if (bestS && best < Math.min(wallT, range)) hits.push({ target: tg, t: best, part: bestS.part, mult: bestS.mult || 1, point: new THREE.Vector3(o.x + d.x * best, o.y + d.y * best, o.z + d.z * best) });
    }
    hits.sort((a, b) => a.t - b.t);
    return { hits, wall };
  }
  // generic damage entry point for player-inflicted damage
  damage(target, amount, info = {}) {
    if (!target.alive || amount <= 0) return null;
    const g = this.game;
    const mult = g.player.damageMult || 1;
    const res = target.takeDamage(amount * mult, info);
    if (!res) return null;
    if (info.source !== 'enemy') {
      g.player.addMeter(res.dealt * (target.isBoss ? 0.022 : 0.045) * (info.meterMult || 1));
      if (!info.silent) g.hud.hitmarker(res.killed, info.part === 'head');
      g.stats.damageDealt += res.dealt;
      if (res.killed) {
        g.player.addMeter(target.isBoss ? 0 : 6);
        // impact frames on the heaviest kills only
        const big = target.kind === 'brute' || res.dealt >= 110 || (info.part === 'head' && info.weapon === 'judgement') || info.weapon === 'soulwave' || info.weapon === 'slam';
        if (big && info.weapon !== 'wrath' && !target.isBoss) g.impact({ power: target.kind === 'brute' ? 0.9 : 0.6, pos: info.point || (target.aimPoint && target.aimPoint()) });
      }
    }
    return res;
  }
  // damage the breakable box (secret walls) if hit
  hitBreakable(box, amount, point) {
    if (box && box.breakable) box.breakable.damage(amount, point);
  }
  meleeArc(origin, forward, range, arcRad, amount, info = {}) {
    const results = [];
    const cosHalf = Math.cos(arcRad / 2);
    for (const tg of this.targets()) {
      if (!tg.alive || tg.untargetable) continue;
      let hitS = null, bestD = Infinity;
      for (const s of tg.hitSpheres) {
        const dx = s.x - origin.x, dy = s.y - origin.y, dz = s.z - origin.z;
        const dist = Math.hypot(dx, dy, dz);
        const reach = dist - s.r;
        if (reach > range) continue;
        const h = Math.hypot(dx, dz) || 1;
        const cos = (dx * forward.x + dz * forward.z) / h / Math.hypot(forward.x, forward.z);
        if (cos < cosHalf && dist > s.r + 0.5) continue;
        if (Math.abs(dy) > range + s.r) continue;
        if (reach < bestD) { bestD = reach; hitS = s; }
      }
      if (hitS) {
        if (!this.game.physics.lineOfSight(origin.x, origin.y, origin.z, hitS.x, hitS.y, hitS.z)) continue;
        const dir = new THREE.Vector3(hitS.x - origin.x, 0, hitS.z - origin.z).normalize();
        const point = new THREE.Vector3(hitS.x, hitS.y, hitS.z).addScaledVector(dir, -hitS.r * 0.8);
        const res = this.damage(tg, amount * (hitS.part === 'head' ? 1.25 : 1), { ...info, dir, point, part: hitS.part });
        if (res) results.push({ target: tg, res, point, dir });
      }
    }
    // breakables in reach
    const r = range + 0.5;
    this.game.physics.query(origin.x - r, origin.z - r, origin.x + r, origin.z + r, (b) => {
      if (!b.breakable) return;
      const cx = clamp(origin.x + forward.x * range * 0.7, b.minX, b.maxX), cz = clamp(origin.z + forward.z * range * 0.7, b.minZ, b.maxZ);
      if (Math.hypot(cx - origin.x, cz - origin.z) <= range + 0.3) b.breakable.damage(amount, new THREE.Vector3(cx, origin.y, cz));
    });
    return results;
  }
  radial(center, radius, amount, opts = {}) {
    const out = [];
    for (const tg of this.targets()) {
      if (!tg.alive || tg === opts.ignore) continue;
      let best = Infinity, bs = null;
      for (const s of tg.hitSpheres) {
        const d = Math.hypot(s.x - center.x, s.y - center.y, s.z - center.z) - s.r;
        if (d < best) { best = d; bs = s; }
      }
      if (!bs || best > radius) continue;
      if (!opts.noLOS && !this.game.physics.lineOfSight(center.x, center.y + 0.3, center.z, bs.x, bs.y, bs.z)) continue;
      const k = clamp(1 - Math.max(0, best) / radius, 0, 1);
      const mf = opts.minFrac ?? 0.35;
      const dmg = amount * (mf + (1 - mf) * k);
      const dir = new THREE.Vector3(bs.x - center.x, 0.3, bs.z - center.z).normalize();
      const res = opts.source === 'enemy' ? tg.takeDamage(dmg, { dir, point: new THREE.Vector3(bs.x, bs.y, bs.z), source: 'enemy', knockback: (opts.knockback || 0) * k })
        : this.damage(tg, dmg, { dir, point: new THREE.Vector3(bs.x, bs.y, bs.z), knockback: (opts.knockback || 0) * k, weapon: opts.weapon, explosive: true, stagger: opts.stagger, meterMult: opts.meterMult, silent: opts.silent });
      if (res) out.push({ target: tg, res });
    }
    if (opts.hurtPlayer) {
      const p = this.game.player;
      const d = Math.hypot(p.pos.x - center.x, p.pos.y + 0.9 - center.y, p.pos.z - center.z) - 0.4;
      if (d < radius && this.game.physics.lineOfSight(center.x, center.y + 0.3, center.z, p.pos.x, p.pos.y + 1.2, p.pos.z)) {
        const k = clamp(1 - Math.max(0, d) / radius, 0, 1);
        p.takeDamage(opts.playerDamage ? opts.playerDamage * (0.4 + 0.6 * k) : amount * (0.4 + 0.6 * k), center, { knockback: (opts.knockback || 6) * k });
      }
    }
    // breakables
    this.game.physics.query(center.x - radius, center.z - radius, center.x + radius, center.z + radius, (b) => {
      if (b.breakable) b.breakable.damage(amount, center.clone());
    });
    return out;
  }
}
