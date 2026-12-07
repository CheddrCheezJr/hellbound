// Visual effects: particle presets, tracers, gibs, decals, shock rings and attack telegraphs.
import * as THREE from 'three';
import { ParticleSystem } from '../render/particles.js';
import { spriteTexture } from '../render/textures.js';
import { rand, clamp, TAU } from '../core/util.js';

const TELE_VERT = `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const TELE_FRAG = `
uniform vec3 uColor; uniform float uProgress, uTime, uOuter, uInner, uLength, uMode, uAlpha;
varying vec2 vP;
void main(){
  float t, edge;
  if (uMode < 0.5) { float r = length(vP); t = (r - uInner) / max(uOuter - uInner, 0.001); edge = smoothstep(0.92, 1.0, t) + (uInner > 0.0 ? smoothstep(0.08, 0.0, t) : 0.0); }
  else { t = vP.y / uLength; edge = smoothstep(0.96, 1.0, t) + smoothstep(0.45, 0.5, abs(vP.x) / max(uOuter, 0.001)) ; }
  float fill = step(t, uProgress);
  float stripes = 0.5 + 0.5 * sin((t * 24.0 - uTime * 6.0));
  float a = 0.18 + 0.12 * stripes + fill * 0.38 + edge * 0.6;
  a *= uAlpha * (0.85 + 0.15 * sin(uTime * 18.0));
  vec3 col = mix(uColor, vec3(1.0, 0.85, 0.5), fill * 0.35 + edge * 0.3);
  gl_FragColor = vec4(col * 1.6, a);
}`;

export class FX {
  constructor(game) {
    this.game = game;
    const scene = game.scene;
    this.glow = new ParticleSystem(3500, spriteTexture('soft'), THREE.AdditiveBlending);
    this.smoke = new ParticleSystem(1800, spriteTexture('smoke'), THREE.NormalBlending);
    this.blood = new ParticleSystem(1800, spriteTexture('soft'), THREE.NormalBlending);
    scene.add(this.smoke.points, this.blood.points, this.glow.points);
    this.tracers = [];
    const tg = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true); tg.rotateX(Math.PI / 2); tg.translate(0, 0, 0.5);
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false; m.frustumCulled = false; scene.add(m);
      this.tracers.push({ mesh: m, life: 0, max: 1 });
    }
    this.gibs = [];
    this.chunkGeo = new THREE.DodecahedronGeometry(0.14, 0);
    this.chunkMat = new THREE.MeshStandardMaterial({ color: 0x4a0808, roughness: 0.45, metalness: 0.1 });
    this.rubbleMat = null;
    // blood decals
    const bt = spriteTexture('blood');
    this.decals = [];
    const dg = new THREE.PlaneGeometry(1, 1); dg.rotateX(-Math.PI / 2);
    const dm = new THREE.MeshStandardMaterial({ color: 0x2a0202, alphaMap: bt, transparent: true, depthWrite: false, roughness: 0.25, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // all decals share one geometry and material: one instanced draw call for the whole pool
    this.decalMax = 96;
    this.decalMesh = new THREE.InstancedMesh(dg, dm, this.decalMax);
    this.decalMesh.count = 0; this.decalMesh.renderOrder = 1; this.decalMesh.frustumCulled = false;
    this.decalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.decalMesh);
    this.decalIdx = 0; this._dm = new THREE.Matrix4(); this._dq = new THREE.Quaternion(); this._ds = new THREE.Vector3(); this._dp = new THREE.Vector3(); this._dy = new THREE.Vector3(0, 1, 0);
    // shock rings
    this.rings = [];
    const rg = new THREE.RingGeometry(0.85, 1, 64, 1); rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xff6a20, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.visible = false; scene.add(m); this.rings.push({ mesh: m, life: 0 });
    }
    this.telegraphs = [];
    this.emitters = [];
    this.time = 0;
    this._v = new THREE.Vector3();
  }
  clear() {
    this.glow.clear(); this.smoke.clear(); this.blood.clear();
    for (const g of this.gibs) { this.game.scene.remove(g.mesh); }
    this.gibs = [];
    for (const t of this.telegraphs) this.game.scene.remove(t.group);
    this.telegraphs = [];
    this.decalMesh.count = 0; this.decalIdx = 0;
    for (const r of this.rings) { r.life = 0; r.mesh.visible = false; }
    for (const t of this.tracers) { t.life = 0; t.mesh.visible = false; }
  }
  setScale(height, fovRad) { const s = height / (2 * Math.tan(fovRad / 2)); this.glow.mat.uniforms.uScale.value = s; this.smoke.mat.uniforms.uScale.value = s; this.blood.mat.uniforms.uScale.value = s; }
  setFog(d) { this.glow.mat.uniforms.uFogDensity.value = d; this.smoke.mat.uniforms.uFogDensity.value = d; this.blood.mat.uniforms.uFogDensity.value = d; }

  // ---------------- particle presets ----------------
  sparks(p, n, count = 10, color = [1, 0.7, 0.3], speed = 8) {
    for (let i = 0; i < count; i++) {
      const vx = (n ? n.x : 0) * speed * 0.6 + rand(-1, 1) * speed * 0.6;
      const vy = (n ? n.y : 0) * speed * 0.6 + rand(-0.3, 1) * speed * 0.6;
      const vz = (n ? n.z : 0) * speed * 0.6 + rand(-1, 1) * speed * 0.6;
      this.glow.emit({ x: p.x, y: p.y, z: p.z, vx, vy, vz, life: rand(0.15, 0.45), size: rand(0.05, 0.11), size1: 0.01, color, color1: [0.8, 0.15, 0.02], alpha: 1, alpha1: 0, gravity: 14, drag: 2 });
    }
  }
  dust(p, n, count = 4, color = [0.3, 0.27, 0.25]) {
    for (let i = 0; i < count; i++) {
      this.smoke.emit({ x: p.x, y: p.y, z: p.z, vx: (n ? n.x : 0) * 1.5 + rand(-0.6, 0.6), vy: rand(0.2, 1.2), vz: (n ? n.z : 0) * 1.5 + rand(-0.6, 0.6), life: rand(0.6, 1.3), size: rand(0.25, 0.4), size1: rand(0.9, 1.5), color, alpha: 0.5, alpha1: 0, drag: 2.5 });
    }
  }
  impactWall(p, n, color) {
    this.sparks(p, n, 6, color || [1, 0.75, 0.4], 7);
    this.dust(p, n, 2);
    this.glow.emit({ x: p.x + n.x * 0.05, y: p.y + n.y * 0.05, z: p.z + n.z * 0.05, life: 0.08, size: 0.5, size1: 0.2, color: [1, 0.6, 0.3], alpha: 0.9, alpha1: 0 });
  }
  bloodSpray(p, dir, amount = 1) {
    const count = Math.min(40, Math.floor(8 * amount) + 3);
    const floorY = this.game.physics.groundAt(p.x, p.z, p.y + 0.2);
    for (let i = 0; i < count; i++) {
      const sp = rand(2, 7) * Math.sqrt(amount);
      const c = rand(0.25, 0.45);
      this.blood.emit({ x: p.x, y: p.y, z: p.z, vx: (dir ? dir.x : 0) * sp + rand(-2, 2), vy: (dir ? dir.y : 0) * sp + rand(0, 3), vz: (dir ? dir.z : 0) * sp + rand(-2, 2), life: rand(0.4, 1.0), size: rand(0.06, 0.16), size1: rand(0.03, 0.08), color: [c, 0.01, 0.01], color1: [c * 0.5, 0, 0], alpha: 1, alpha1: 0.6, gravity: 16, drag: 0.8, floor: floorY + 0.02 });
    }
    for (let i = 0; i < Math.min(6, count / 4); i++) {
      this.blood.emit({ x: p.x, y: p.y, z: p.z, vx: rand(-1, 1), vy: rand(-0.2, 0.8), vz: rand(-1, 1), life: rand(0.3, 0.6), size: rand(0.3, 0.55), size1: rand(0.6, 0.9), color: [0.35, 0.02, 0.02], alpha: 0.6, alpha1: 0, drag: 3 });
    }
    if (amount > 0.6 && floorY > -100 && Math.random() < 0.6) this.bloodDecal(p.x + rand(-0.6, 0.6), floorY, p.z + rand(-0.6, 0.6), rand(0.8, 1.8) * Math.min(2, amount));
  }
  bloodDecal(x, y, z, size) {
    const i = this.decalIdx; this.decalIdx = (i + 1) % this.decalMax;
    this._dp.set(x, y + 0.03 + i * 0.0003, z); this._dq.setFromAxisAngle(this._dy, rand(0, TAU)); this._ds.set(size, 1, size);
    this.decalMesh.setMatrixAt(i, this._dm.compose(this._dp, this._dq, this._ds));
    this.decalMesh.count = Math.max(this.decalMesh.count, i + 1);
    this.decalMesh.instanceMatrix.needsUpdate = true;
  }
  fire(p, intensity = 1, spread = 0.2) {
    this.glow.emit({ x: p.x + rand(-spread, spread), y: p.y, z: p.z + rand(-spread, spread), vx: rand(-0.3, 0.3), vy: rand(1.2, 2.6) * intensity, vz: rand(-0.3, 0.3), life: rand(0.35, 0.8), size: rand(0.35, 0.6) * intensity, size1: 0.05, color: [1, 0.55, 0.15], color1: [0.6, 0.06, 0.0], alpha: 0.9, alpha1: 0, drag: 0.6 });
    if (Math.random() < 0.15) this.glow.emit({ x: p.x, y: p.y + 0.3, z: p.z, vx: rand(-0.6, 0.6), vy: rand(2, 4), vz: rand(-0.6, 0.6), life: rand(0.8, 1.6), size: 0.06, size1: 0.02, color: [1, 0.6, 0.2], alpha: 1, alpha1: 0, drag: 0.4 });
    if (Math.random() < 0.1) this.smoke.emit({ x: p.x, y: p.y + 0.6 * intensity, z: p.z, vx: rand(-0.2, 0.2), vy: rand(0.8, 1.4), vz: rand(-0.2, 0.2), life: rand(1.5, 2.5), size: 0.4 * intensity, size1: 1.6 * intensity, color: [0.08, 0.06, 0.06], alpha: 0.45, alpha1: 0, drag: 0.3 });
  }
  explosion(p, radius = 3, color = [1, 0.5, 0.12], opts = {}) {
    const n = Math.floor(18 + radius * 10);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), e = rand(-0.3, 1), sp = rand(0.5, 1.4) * radius * 3;
      this.glow.emit({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * sp * (1 - Math.abs(e) * 0.5), vy: e * sp, vz: Math.sin(a) * sp * (1 - Math.abs(e) * 0.5), life: rand(0.25, 0.6), size: rand(0.6, 1.3) * radius * 0.55, size1: rand(0.1, 0.4), color, color1: [0.5, 0.05, 0.0], alpha: 1, alpha1: 0, drag: 4 });
    }
    for (let i = 0; i < n / 2; i++) {
      const a = rand(0, TAU), sp = rand(0.3, 1) * radius * 1.5;
      this.smoke.emit({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * sp, vy: rand(0.3, 2), vz: Math.sin(a) * sp, life: rand(1, 2.2), size: radius * 0.4, size1: radius * rand(1, 1.6), color: [0.09, 0.07, 0.065], alpha: 0.55, alpha1: 0, drag: 2 });
    }
    this.sparks(p, null, Math.floor(10 + radius * 4), [1, 0.75, 0.35], radius * 5);
    this.game.lights.flash(p, opts.light || 0xff7a30, 80 * radius, radius * 6, 0.25);
    if (!opts.noRing) this.ring(p.x, (opts.groundY ?? p.y) + 0.1, p.z, radius * 1.4, 0.35, 0xff6a20);
  }
  ring(x, y, z, radius, life = 0.4, color = 0xff6a20) {
    const r = this.rings.find((q) => q.life <= 0) || this.rings[0];
    r.mesh.position.set(x, y, z); r.mesh.material.color.set(color); r.life = life; r.max = life; r.radius = radius; r.mesh.visible = true;
  }
  tracer(from, to, color = 0xffc070, width = 0.02, life = 0.07) {
    const t = this.tracers.find((q) => q.life <= 0) || this.tracers[0];
    const len = from.distanceTo(to);
    t.mesh.position.copy(from); t.mesh.lookAt(to); t.mesh.scale.set(width, width, len);
    t.mesh.material.color.set(color); t.mesh.material.opacity = 1; t.mesh.visible = true;
    t.life = life; t.max = life; t.w = width;
  }
  spawnPortal(p) {
    for (let i = 0; i < 40; i++) {
      const a = rand(0, TAU), r = rand(0.4, 1.4);
      this.glow.emit({ x: p.x + Math.cos(a) * r, y: p.y + 0.05, z: p.z + Math.sin(a) * r, vx: -Math.cos(a) * 0.5, vy: rand(2, 6), vz: -Math.sin(a) * 0.5, life: rand(0.4, 1.0), size: rand(0.3, 0.6), size1: 0.05, color: [1, 0.4, 0.1], color1: [0.5, 0.0, 0.0], alpha: 1, alpha1: 0, drag: 1 });
    }
    this.ring(p.x, p.y + 0.08, p.z, 2.2, 0.8, 0xff3a10);
    this.game.lights.flash(new THREE.Vector3(p.x, p.y + 1, p.z), 0xff3a10, 50, 10, 0.6);
  }
  soulOrb(from, to) { // energy flowing to player (lifesteal)
    for (let i = 0; i < 6; i++) {
      const s = rand(0.3, 1);
      this.glow.emit({ x: from.x + rand(-0.3, 0.3), y: from.y + rand(-0.3, 0.3), z: from.z + rand(-0.3, 0.3), vx: (to.x - from.x) * s * 2, vy: (to.y - from.y) * s * 2 + 1, vz: (to.z - from.z) * s * 2, life: 0.35, size: 0.2, size1: 0.05, color: [1, 0.25, 0.1], alpha: 1, alpha1: 0, drag: 1 });
    }
  }
  debris(p, count = 10, mat = null, size = 0.25, speed = 6) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const m = mat || this.game.materials.stone;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, m);
      const s = size * rand(0.5, 1.5);
      mesh.scale.set(s * rand(0.6, 1.4), s * rand(0.6, 1.4), s * rand(0.6, 1.4));
      mesh.position.set(p.x + rand(-0.5, 0.5), p.y + rand(-0.5, 0.5), p.z + rand(-0.5, 0.5));
      mesh.castShadow = true;
      this.addGib(mesh, new THREE.Vector3(rand(-1, 1) * speed, rand(0.3, 1.2) * speed, rand(-1, 1) * speed), { bleed: false, life: rand(4, 7) });
    }
  }
  meatChunks(p, count = 6, dir = null, speed = 7) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.chunkGeo, this.chunkMat);
      mesh.scale.setScalar(rand(0.7, 1.8));
      mesh.position.set(p.x + rand(-0.3, 0.3), p.y + rand(-0.3, 0.3), p.z + rand(-0.3, 0.3));
      const v = new THREE.Vector3(rand(-1, 1) * speed + (dir ? dir.x * speed : 0), rand(0.4, 1.3) * speed, rand(-1, 1) * speed + (dir ? dir.z * speed : 0));
      this.addGib(mesh, v, { bleed: true, life: rand(5, 8) });
    }
  }
  // turn an existing object into a physics gib
  addGib(mesh, vel, opts = {}) {
    if (!mesh.parent) this.game.scene.add(mesh);
    this.gibs.push({ mesh, vel, ang: new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-8, 8)), life: opts.life || 6, max: opts.life || 6, bleed: opts.bleed !== false, rest: false, baseScale: mesh.scale.clone(), radius: opts.radius || 0.15 });
    while (this.gibs.length > (this.maxGibs || 140)) { const g = this.gibs.shift(); g.mesh.parent && g.mesh.parent.remove(g.mesh); }
  }
  // ---------------- telegraphs ----------------
  telegraph(o) {
    const group = new THREE.Group();
    group.position.set(o.x, (o.y ?? 0) + 0.06, o.z);
    group.rotation.y = o.rotY || 0;
    let geo, mode = 0, outer = o.radius || 3, inner = o.inner || 0, length = 1;
    if (o.shape === 'circle') geo = new THREE.CircleGeometry(outer, 48);
    else if (o.shape === 'ring') geo = new THREE.RingGeometry(inner, outer, 64, 1);
    else if (o.shape === 'sector') { const arc = o.arc || Math.PI / 2; geo = new THREE.RingGeometry(inner, outer, 48, 1, Math.PI / 2 - arc / 2, arc); }
    else if (o.shape === 'rect') { mode = 1; length = o.length; outer = o.width / 2; geo = new THREE.PlaneGeometry(o.width, o.length); geo.translate(0, o.length / 2 + (o.offset || 0), 0); }
    const mat = new THREE.ShaderMaterial({
      vertexShader: TELE_VERT, fragmentShader: TELE_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(o.color || 0xff2a0a) }, uProgress: { value: 0 }, uTime: { value: 0 }, uOuter: { value: outer }, uInner: { value: inner }, uLength: { value: length + (o.offset || 0) }, uMode: { value: mode }, uAlpha: { value: 1 } },
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2; mesh.renderOrder = 3;
    group.add(mesh);
    this.game.scene.add(group);
    const h = { group, mesh, mat, t: 0, duration: o.duration || 1, fade: 0, done: false, follow: o.follow || null,
      remove: () => { h.done = true; h.fade = 0.18; } };
    this.telegraphs.push(h);
    return h;
  }
  addEmitter(e) { this.emitters.push(e); return e; }

  update(dt, camPos) {
    this.time += dt;
    // ambient emitters near camera
    for (const e of this.emitters) {
      if (!e.enabled) continue;
      const d = Math.hypot(e.x - camPos.x, e.z - camPos.z);
      if (d > (e.range || 70)) continue;
      e.acc = (e.acc || 0) + dt * e.rate;
      while (e.acc >= 1) { e.acc -= 1; this.emitPreset(e); }
    }
    this.glow.update(dt); this.smoke.update(dt); this.blood.update(dt);
    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      const k = Math.max(0, t.life / t.max);
      t.mesh.material.opacity = k; t.mesh.scale.x = t.mesh.scale.y = t.w * (0.5 + k * 0.5);
      if (t.life <= 0) t.mesh.visible = false;
    }
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      const k = 1 - Math.max(0, r.life / r.max);
      r.mesh.scale.setScalar(0.2 + r.radius * k);
      r.mesh.material.opacity = (1 - k) * 0.9;
      if (r.life <= 0) r.mesh.visible = false;
    }
    const phys = this.game.physics;
    for (let i = this.gibs.length - 1; i >= 0; i--) {
      const g = this.gibs[i];
      g.life -= dt;
      if (!g.rest) {
        g.vel.y -= 22 * dt;
        const m = g.mesh;
        m.position.addScaledVector(g.vel, dt);
        m.rotation.x += g.ang.x * dt; m.rotation.y += g.ang.y * dt; m.rotation.z += g.ang.z * dt;
        const gy = phys.groundAt(m.position.x, m.position.z, m.position.y + 0.5) + g.radius * 0.6;
        if (m.position.y < gy) {
          m.position.y = gy;
          if (Math.abs(g.vel.y) > 2.5) {
            g.vel.y *= -0.3; g.vel.x *= 0.55; g.vel.z *= 0.55; g.ang.multiplyScalar(0.5);
            if (g.bleed && Math.random() < 0.35) this.bloodDecal(m.position.x, gy - g.radius * 0.6, m.position.z, rand(0.4, 0.9));
          } else { g.rest = true; }
        }
        if (g.bleed && Math.random() < 0.5) this.blood.emit({ x: m.position.x, y: m.position.y, z: m.position.z, vx: 0, vy: 0, vz: 0, life: 0.5, size: 0.08, size1: 0.02, color: [0.35, 0.01, 0.01], alpha: 1, alpha1: 0, gravity: 6 });
      }
      if (g.life < 1) { const k = Math.max(0.01, g.life); g.mesh.scale.copy(g.baseScale).multiplyScalar(k); }
      if (g.life <= 0) { g.mesh.parent && g.mesh.parent.remove(g.mesh); this.gibs.splice(i, 1); }
    }
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const h = this.telegraphs[i];
      h.t += dt;
      h.mat.uniforms.uTime.value = this.time;
      if (h.follow) { h.group.position.x = h.follow.x; h.group.position.z = h.follow.z; if (h.follow.rotY !== undefined) h.group.rotation.y = h.follow.rotY; }
      if (!h.done) h.mat.uniforms.uProgress.value = clamp(h.t / h.duration, 0, 1);
      else {
        h.fade -= dt;
        h.mat.uniforms.uAlpha.value = Math.max(0, h.fade / 0.18);
        if (h.fade <= 0) { this.game.scene.remove(h.group); h.mesh.geometry.dispose(); h.mat.dispose(); this.telegraphs.splice(i, 1); }
      }
    }
  }
  emitPreset(e) {
    if (e.type === 'fire') this.fire(e, e.intensity || 1, e.spread || 0.2);
    else if (e.type === 'embers') {
      this.glow.emit({ x: e.x + rand(-e.w, e.w), y: e.y, z: e.z + rand(-e.d, e.d), vx: rand(-0.5, 0.5), vy: rand(0.8, 2.5), vz: rand(-0.5, 0.5), life: rand(2, 4), size: rand(0.05, 0.1), size1: 0.02, color: [1, 0.5, 0.15], color1: [0.6, 0.1, 0], alpha: 1, alpha1: 0, drag: 0.2 });
    } else if (e.type === 'lavaSmoke') {
      this.smoke.emit({ x: e.x + rand(-e.w, e.w), y: e.y, z: e.z + rand(-e.d, e.d), vx: rand(-0.3, 0.3), vy: rand(0.5, 1.5), vz: rand(-0.3, 0.3), life: rand(3, 5), size: 1.5, size1: 5, color: [0.18, 0.06, 0.03], alpha: 0.25, alpha1: 0, drag: 0.1 });
      if (Math.random() < 0.4) this.glow.emit({ x: e.x + rand(-e.w, e.w), y: e.y + 0.2, z: e.z + rand(-e.d, e.d), vx: 0, vy: rand(1, 3), vz: 0, life: rand(1, 2), size: 0.08, size1: 0.02, color: [1, 0.6, 0.2], alpha: 1, alpha1: 0 });
    } else if (e.type === 'candle') {
      this.glow.emit({ x: e.x + rand(-0.01, 0.01), y: e.y, z: e.z, vx: 0, vy: 0.3, vz: 0, life: 0.3, size: 0.12, size1: 0.04, color: [1, 0.7, 0.3], alpha: 0.9, alpha1: 0 });
    } else if (e.type === 'beam') {
      this.glow.emit({ x: e.x + rand(-e.w, e.w), y: e.y + rand(0, e.h || 6), z: e.z + rand(-e.w, e.w), vx: 0, vy: rand(0.5, 2), vz: 0, life: rand(1, 2), size: rand(0.08, 0.2), size1: 0.02, color: e.color || [1, 0.3, 0.1], alpha: 0.9, alpha1: 0 });
    }
  }
}
