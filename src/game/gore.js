// Graphic executions: per-variant dismemberment (torn in half, skull burst, heart ripped out,
// impaled and split), blood fountains from stumps, pooled decals and blood spattered on the screen.
import * as THREE from 'three';
import { rand, clamp } from '../core/util.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class Gore {
  constructor(game) {
    this.game = game; this.fountains = []; this.timers = []; this.heart = null;
    this.fragGeo = new THREE.BoxGeometry(1, 1, 1);
    this.heartGeo = (() => {
      const g = new THREE.SphereGeometry(0.075, 12, 10);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y * 2.2)); p.setZ(i, p.getZ(i) * 0.85); }
      g.computeVertexNormals(); return g;
    })();
    this.heartMat = new THREE.MeshStandardMaterial({ color: 0xb01410, emissive: 0x500404, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.05 });
    this.vesselMat = new THREE.MeshStandardMaterial({ color: 0x5a0606, emissive: 0x500404, emissiveIntensity: 0.6, roughness: 0.3 });
  }
  get full() { return this.game.settings.get('gore') !== 'reduced'; }
  clear() { for (const f of this.fountains) if (f.mesh && f.ownMesh) this.game.scene.remove(f.mesh); this.fountains = []; this.timers = []; this.dropHeart(); }
  after(t, fn) { this.timers.push({ t, fn }); }

  // ---------------------------------------------------------------- blood fountain from a stump
  fountain(follow, offset, dir, dur = 1.4, rate = 70) {
    this.fountains.push({ follow, offset: offset ? offset.clone() : new THREE.Vector3(), dir: dir.clone().normalize(), t: 0, dur, rate, acc: 0 });
  }
  update(dt) {
    const fx = this.game.fx;
    for (let i = this.timers.length - 1; i >= 0; i--) { const tm = this.timers[i]; tm.t -= dt; if (tm.t <= 0) { this.timers.splice(i, 1); tm.fn(); } }
    for (let i = this.fountains.length - 1; i >= 0; i--) {
      const f = this.fountains[i];
      f.t += dt;
      const k = 1 - f.t / f.dur;
      if (k <= 0 || (f.follow.isObject3D && !f.follow.parent)) { this.fountains.splice(i, 1); continue; }
      const p = f.follow.isObject3D ? f.follow.localToWorld(_v.copy(f.offset)) : _v.copy(f.follow).add(f.offset);
      // pulse like a heartbeat
      const pulse = 0.55 + 0.45 * Math.max(0, Math.sin(f.t * 11));
      f.acc += dt * f.rate * k * pulse;
      while (f.acc >= 1) {
        f.acc -= 1;
        const s = rand(3, 7) * (0.5 + k);
        fx.blood.emit({ x: p.x, y: p.y, z: p.z, vx: f.dir.x * s + rand(-1, 1), vy: f.dir.y * s + rand(-0.5, 1.5), vz: f.dir.z * s + rand(-1, 1), life: rand(0.5, 1.0), size: rand(0.06, 0.13), size1: 0.03, color: [0.42, 0.01, 0.01], color1: [0.2, 0, 0], alpha: 1, alpha1: 0.6, gravity: 16, drag: 0.4 });
      }
      if (Math.random() < dt * 4 * k) { const gy = this.game.physics.groundAt(p.x + f.dir.x, p.z + f.dir.z, p.y + 1); if (gy > -1e8) fx.bloodDecal(p.x + f.dir.x * rand(0.5, 2), gy, p.z + f.dir.z * rand(0.5, 2), rand(0.3, 0.8)); }
    }
    if (this.heart) this.updateHeart(dt);
  }

  // ---------------------------------------------------------------- execution kills
  execute(e, info) {
    const g = this.game, fx = g.fx, full = this.full, variant = info.variant || 'rend';
    e.group.updateMatrixWorld(true);
    const center = e.aimPoint().clone();
    const dir = (info.dir || new THREE.Vector3(0, 0, -1)).clone().setY(0).normalize();
    const right = new THREE.Vector3(-dir.z, 0, dir.x);
    const headSet = new Set(); if (e.head) e.head.traverse((o) => headSet.add(o));
    for (const m of e.mats) if (m.emissive && m.userData.baseEmissive) m.emissive.copy(m.userData.baseEmissive);
    const H = e.height, base = e.position.y;
    let topL = null, topR = null, topUpper = null, torsoTop = null;
    const parts = e.gibParts.filter((m) => m.parent);
    for (const m of parts) {
      const wp = m.getWorldPosition(_w);
      const side = Math.sign((wp.x - e.position.x) * right.x + (wp.z - e.position.z) * right.z) || (Math.random() < 0.5 ? -1 : 1);
      const up = (wp.y - base) / H;
      const isHead = headSet.has(m);
      g.scene.attach(m);
      let vel, life = rand(10, 15);
      if (variant === 'rend') {
        // torn down the middle: each half flies to its own side
        vel = right.clone().multiplyScalar(side * rand(4.5, 7.5)).addScaledVector(dir, rand(0.5, 2)); vel.y = rand(2.5, 5.5) * (0.6 + up);
        if (up > 0.45) { if (side < 0 && (!topL || up > topL.up)) topL = { m, up }; if (side > 0 && (!topR || up > topR.up)) topR = { m, up }; }
      } else if (variant === 'skull') {
        if (isHead) { this.shatter(m, dir, 9); continue; }
        // the body crumples where it stands
        vel = dir.clone().multiplyScalar(rand(0.3, 1.5)).add(new THREE.Vector3(rand(-0.6, 0.6), rand(-0.5, 1.2), rand(-0.6, 0.6)));
        if (!torsoTop || up > torsoTop.up) torsoTop = { m, up };
      } else if (variant === 'heart') {
        // chest blown open, body thrown back
        const chest = Math.abs(up - 0.65) < 0.18;
        vel = dir.clone().multiplyScalar(chest ? rand(6, 10) : rand(2, 4)).add(new THREE.Vector3(rand(-1.5, 1.5), chest ? rand(3, 6) : rand(1, 3), rand(-1.5, 1.5)));
        if (up > 0.5 && (!torsoTop || up > torsoTop.up)) torsoTop = { m, up };
      } else {
        // impale: the blade tears upward and the upper half is flung over
        const upper = up > 0.5;
        vel = upper ? dir.clone().multiplyScalar(rand(3, 5.5)).setY(rand(6, 9)) : dir.clone().multiplyScalar(rand(0.3, 1.2)).setY(rand(0, 1.5));
        if (upper && (!topUpper || up < topUpper.up)) topUpper = { m, up };
        if (!upper && (!torsoTop || up > torsoTop.up)) torsoTop = { m, up };
      }
      fx.addGib(m, vel, { life, bleed: true, radius: 0.15 });
    }
    // blood, guts and bone
    const amount = full ? 1 : 0.45;
    fx.bloodSpray(center, dir.clone().setY(0.4), 8 * amount);
    fx.bloodSpray(center, right.clone().setY(0.5), 4 * amount);
    fx.bloodSpray(center, right.clone().negate().setY(0.5), 4 * amount);
    fx.bloodSpray(center, dir.clone().negate().setY(0.8).multiplyScalar(0.4), 1.5 * amount);
    fx.meatChunks(center, Math.round(18 * amount), dir, 8);
    if (full) this.bones(center, dir, variant === 'rend' ? 8 : 5, e.kind === 'brute' ? 1.5 : 1);
    // pools and spatter on the ground
    const gy = g.physics.groundAt(e.position.x, e.position.z, base + 1);
    const floorY = gy > -1e8 ? gy : base;
    fx.bloodDecal(e.position.x, floorY, e.position.z, (e.kind === 'brute' ? 4.2 : 3) * (full ? 1 : 0.7));
    for (let i = 0; i < (full ? 9 : 3); i++) { const a = rand(0, Math.PI * 2), r = rand(1, 4.5); fx.bloodDecal(e.position.x + Math.cos(a) * r + dir.x * 1.5, floorY, e.position.z + Math.sin(a) * r + dir.z * 1.5, rand(0.4, 1.3)); }
    // stump fountains
    if (full) {
      if (variant === 'rend') {
        if (topL) this.fountain(topL.m, null, right.clone().multiplyScalar(0.6).setY(1), 1.8, 90);
        if (topR) this.fountain(topR.m, null, right.clone().multiplyScalar(-0.6).setY(1), 1.8, 90);
      } else if (variant === 'skull' && torsoTop) this.fountain(torsoTop.m, null, new THREE.Vector3(dir.x * 0.3, 1, dir.z * 0.3), 2.2, 110);
      else if (variant === 'impale') { if (topUpper) this.fountain(topUpper.m, null, new THREE.Vector3(0, -1, 0), 1.6, 80); if (torsoTop) this.fountain(torsoTop.m, null, new THREE.Vector3(0, 1, 0), 2.0, 90); }
      else if (torsoTop) this.fountain(torsoTop.m, null, dir.clone().negate().setY(0.8), 1.6, 80);
    }
    // the blood reaches you
    const d = Math.hypot(g.player.pos.x - e.position.x, g.player.pos.z - e.position.z);
    if (d < 6) g.hud.bloodSplatter((variant === 'skull' || variant === 'heart' ? 1 : 0.8) * (full ? 1 : 0.4));
    g.post.u.uFlashColor.value.setRGB(0.6, 0.02, 0.02); g.post.u.uFlash.value = Math.max(g.post.u.uFlash.value, full ? 0.35 : 0.15);
    setTimeout(() => g.post.u.uFlashColor.value.setRGB(1, 0.3, 0.1), 400);
    g.audio.play('gore', { important: true, variant });
    if (variant === 'heart') this.holdHeart();
    g.scene.remove(e.group);
  }
  // burst a mesh into small fragments (skulls)
  shatter(m, dir, n) {
    const g = this.game, fx = g.fx, wp = m.getWorldPosition(new THREE.Vector3());
    const mats = [g.materials.skin, g.materials.bone, g.materials.blood];
    for (let i = 0; i < n; i++) {
      const f = new THREE.Mesh(this.fragGeo, mats[i % 3]);
      const s = rand(0.04, 0.11); f.scale.set(s, s * rand(0.6, 1.4), s);
      f.position.copy(wp).add(new THREE.Vector3(rand(-0.1, 0.1), rand(-0.1, 0.1), rand(-0.1, 0.1)));
      g.scene.add(f);
      const v = dir.clone().multiplyScalar(rand(4, 9)).add(new THREE.Vector3(rand(-4, 4), rand(2, 7), rand(-4, 4)));
      fx.addGib(f, v, { life: rand(6, 10), bleed: Math.random() < 0.5, radius: 0.05 });
    }
    g.scene.remove(m);
    fx.bloodSpray(wp, dir, 5);
    for (let i = 0; i < 40; i++) fx.blood.emit({ x: wp.x, y: wp.y, z: wp.z, vx: rand(-5, 5) + dir.x * 4, vy: rand(-1, 6), vz: rand(-5, 5) + dir.z * 4, life: rand(0.4, 0.9), size: rand(0.07, 0.16), size1: 0.03, color: [0.45, 0.01, 0.01], alpha: 1, alpha1: 0.4, gravity: 16 });
  }
  bones(c, dir, n, s = 1) {
    const g = this.game;
    for (let i = 0; i < n; i++) {
      const b = new THREE.Mesh(this.fragGeo, g.materials.bone);
      b.scale.set(0.035 * s, rand(0.18, 0.4) * s, 0.035 * s);
      b.position.copy(c).add(new THREE.Vector3(rand(-0.2, 0.2), rand(-0.3, 0.3), rand(-0.2, 0.2)));
      b.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      g.scene.add(b);
      g.fx.addGib(b, dir.clone().multiplyScalar(rand(2, 6)).add(new THREE.Vector3(rand(-3, 3), rand(3, 7), rand(-3, 3))), { life: rand(8, 12), bleed: true, radius: 0.04 });
    }
  }
  // ---------------------------------------------------------------- the heart, held and crushed
  holdHeart() {
    // anchored in view just above the fist so the forearm never hides it
    const arm = this.game.weapons.root;
    const h = new THREE.Group();
    h.add(new THREE.Mesh(this.heartGeo, this.heartMat));
    for (const [x, z, r] of [[-0.025, 0.01, 0.3], [0.03, -0.01, -0.4], [0.0, 0.03, 0.1]]) { const v = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.07, 6), this.vesselMat); v.position.set(x, 0.075, z); v.rotation.set(0, 0, r); h.add(v); }
    h.position.set(0.075, -0.115, -0.6); h.rotation.set(0.5, 0, 0.3); h.scale.setScalar(0.8); h.visible = false;
    arm.add(h);
    this.heart = { mesh: h, arm, t: 0, crushAt: 0.62 };
  }
  updateHeart(dt) {
    const H = this.heart, g = this.game;
    H.t += dt;
    H.mesh.visible = H.t > 0.12; // appears as the fist draws back
    const beat = 0.8 * (1 + Math.max(0, Math.sin(H.t * 14)) * 0.14);
    if (!H.crushed) H.mesh.scale.setScalar(beat);
    if (H.t >= H.crushAt && !H.crushed) {
      H.crushed = true;
      H.mesh.scale.set(1.2, 0.28, 1.1);
      g.audio.play('gore', { important: true, variant: 'crush' });
      g.hud.bloodSplatter(this.full ? 1.2 : 0.4);
      g.addTrauma(0.25);
      this.after(0.12, () => this.dropHeart());
    }
  }
  dropHeart() { if (this.heart) { this.heart.arm.remove(this.heart.mesh); this.heart = null; } }
}
