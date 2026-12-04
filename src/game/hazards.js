// Dodgeable area hazards: expanding ground shockwaves (jump over them), fire eruptions, burning zones.
import * as THREE from 'three';
import { rand, TAU } from '../core/util.js';

const WAVE_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const WAVE_FRAG = `uniform vec3 uColor; uniform float uAlpha; varying vec2 vUv; void main(){ float a = (1.0 - vUv.y) * uAlpha; a *= 0.6 + 0.4 * sin(vUv.x * 120.0); gl_FragColor = vec4(uColor * 1.8, a); }`;

export class Hazards {
  constructor(game) {
    this.game = game; this.waves = []; this.eruptions = []; this.zones = [];
    this.waveGeo = new THREE.CylinderGeometry(1, 1, 1, 72, 1, true); this.waveGeo.translate(0, 0.5, 0);
  }
  clear() {
    for (const w of this.waves) this.game.scene.remove(w.mesh);
    for (const e of this.eruptions) if (e.tele) e.tele.remove();
    this.waves = []; this.eruptions = []; this.zones = [];
  }
  // expanding ring the player must jump over
  shockwave(o) {
    const mat = new THREE.ShaderMaterial({ vertexShader: WAVE_VERT, fragmentShader: WAVE_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: new THREE.Color(o.color || 0xff5a14) }, uAlpha: { value: 1 } } });
    const mesh = new THREE.Mesh(this.waveGeo, mat);
    const h = o.height ?? 0.6;
    mesh.position.set(o.x, o.y, o.z); mesh.scale.set(0.1, h * 1.4, 0.1);
    this.game.scene.add(mesh);
    const w = { x: o.x, y: o.y, z: o.z, r: o.r0 || 0.5, speed: o.speed || 14, maxR: o.maxR || 14, thick: o.thick || 1.1, height: h, damage: o.damage || 15, hit: false, mesh, mat, knockback: o.knockback ?? 7 };
    this.waves.push(w);
    return w;
  }
  // delayed fire column with ground telegraph
  eruption(o) {
    const e = { x: o.x, y: o.y ?? 0, z: o.z, r: o.radius || 2, delay: o.delay ?? 1, dur: o.duration ?? 0.8, damage: o.damage || 20, t: 0, tick: 0, fired: false };
    e.tele = this.game.fx.telegraph({ shape: 'circle', x: e.x, y: e.y, z: e.z, radius: e.r, duration: e.delay, color: o.color || 0xff3a0a });
    this.eruptions.push(e);
    return e;
  }
  zone(o) { const z = { x: o.x, z: o.z, r: o.radius, y: o.y ?? 0, dps: o.dps || 20, life: o.life ?? Infinity, tick: 0 }; this.zones.push(z); return z; }
  update(dt) {
    const g = this.game, p = g.player, fx = g.fx;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.r += w.speed * dt;
      w.mesh.scale.x = w.mesh.scale.z = w.r;
      const k = w.r / w.maxR;
      w.mat.uniforms.uAlpha.value = Math.max(0, 1 - k * k);
      // particles along the front
      for (let n = 0; n < 6; n++) {
        const a = rand(0, TAU);
        fx.glow.emit({ x: w.x + Math.cos(a) * w.r, y: w.y + 0.1, z: w.z + Math.sin(a) * w.r, vx: Math.cos(a) * 2, vy: rand(1, 3), vz: Math.sin(a) * 2, life: 0.35, size: 0.35, size1: 0.05, color: [1, 0.45, 0.12], alpha: 0.9, alpha1: 0 });
      }
      if (!w.hit && p.alive) {
        const d = Math.hypot(p.pos.x - w.x, p.pos.z - w.z);
        const feet = p.pos.y - w.y;
        if (Math.abs(d - w.r) < w.thick * 0.5 + 0.4 && feet < w.height && feet > -1.5) {
          w.hit = true;
          p.takeDamage(w.damage, new THREE.Vector3(w.x, w.y, w.z), { knockback: w.knockback });
        }
      }
      if (w.r >= w.maxR) { g.scene.remove(w.mesh); w.mat.dispose(); this.waves.splice(i, 1); }
    }
    for (let i = this.eruptions.length - 1; i >= 0; i--) {
      const e = this.eruptions[i];
      e.t += dt;
      if (!e.fired && e.t >= e.delay) {
        e.fired = true; e.tele.remove();
        g.audio.play('eruption', { pos: new THREE.Vector3(e.x, e.y, e.z), volume: 0.8, throttle: 0.05 });
        g.lights.flash(new THREE.Vector3(e.x, e.y + 2, e.z), 0xff6020, 60, e.r * 5, 0.4);
      }
      if (e.fired) {
        for (let n = 0; n < 7; n++) {
          const a = rand(0, TAU), rr = Math.sqrt(Math.random()) * e.r;
          fx.glow.emit({ x: e.x + Math.cos(a) * rr, y: e.y + rand(0, 1), z: e.z + Math.sin(a) * rr, vx: rand(-0.5, 0.5), vy: rand(6, 12), vz: rand(-0.5, 0.5), life: rand(0.3, 0.6), size: rand(0.6, 1.1), size1: 0.1, color: [1, 0.55, 0.15], color1: [0.6, 0.05, 0], alpha: 1, alpha1: 0, drag: 1.5 });
        }
        e.tick -= dt;
        if (e.tick <= 0 && p.alive) {
          const d = Math.hypot(p.pos.x - e.x, p.pos.z - e.z);
          if (d < e.r + 0.35 && p.pos.y < e.y + 5) { p.takeDamage(e.damage, new THREE.Vector3(e.x, e.y, e.z), { knockback: 4 }); e.tick = 0.6; }
        }
        if (e.t >= e.delay + e.dur) this.eruptions.splice(i, 1);
      }
    }
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.life -= dt; z.tick -= dt;
      if (z.tick <= 0 && p.alive) {
        const d = Math.hypot(p.pos.x - z.x, p.pos.z - z.z);
        if (d < z.r && p.pos.y < z.y + 1.5) { p.takeDamage(z.dps * 0.3, null); z.tick = 0.3; }
      }
      if (z.life <= 0) this.zones.splice(i, 1);
    }
  }
}
