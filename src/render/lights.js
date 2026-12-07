// Light pool: the level registers many light sources; only the nearest few get real PointLights.
import * as THREE from 'three';
import { noise1 } from '../core/util.js';

export class LightManager {
  constructor(scene, poolSize = 10, flashSize = 3) {
    this.scene = scene;
    this.sources = [];
    this.pool = [];
    for (let i = 0; i < poolSize; i++) {
      const l = new THREE.PointLight(0xff6020, 0, 20, 2);
      l.position.set(0, -1000, 0);
      scene.add(l); this.pool.push(l);
    }
    this.flashes = [];
    for (let i = 0; i < flashSize; i++) {
      const l = new THREE.PointLight(0xffa040, 0, 18, 2);
      l.position.set(0, -1000, 0);
      scene.add(l); this.flashes.push({ light: l, life: 0, max: 1, intensity: 0 });
    }
    this.assignTimer = 0;
    this.assigned = [];
    this.time = 0;
    this.gain = 3.2;
  }
  // change how many real point lights exist (shaders recompile once)
  setPoolSize(n) {
    n = Math.max(1, Math.round(n));
    while (this.pool.length > n) { const l = this.pool.pop(); this.scene.remove(l); l.dispose(); }
    while (this.pool.length < n) { const l = new THREE.PointLight(0xff6020, 0, 20, 2); l.position.set(0, -1000, 0); this.scene.add(l); this.pool.push(l); }
    const flashes = n <= 4 ? 1 : n <= 8 ? 2 : 3;
    while (this.flashes.length > flashes) { const f = this.flashes.pop(); this.scene.remove(f.light); f.light.dispose(); }
    while (this.flashes.length < flashes) { const l = new THREE.PointLight(0xffa040, 0, 18, 2); l.position.set(0, -1000, 0); this.scene.add(l); this.flashes.push({ light: l, life: 0, max: 1, intensity: 0 }); }
    this.assignTimer = 0;
  }
  add(x, y, z, color = 0xff6a2a, intensity = 30, range = 18, flicker = 0.25) {
    const s = { pos: new THREE.Vector3(x, y, z), color: new THREE.Color(color), intensity, range, flicker, seed: Math.random() * 100, enabled: true, mult: 1 };
    this.sources.push(s);
    return s;
  }
  remove(s) { const i = this.sources.indexOf(s); if (i >= 0) this.sources.splice(i, 1); }
  clearDynamic() { this.sources = this.sources.filter((s) => !s.dynamic); }
  flash(pos, color = 0xffa040, intensity = 60, range = 16, life = 0.08) {
    let best = this.flashes[0];
    for (const f of this.flashes) if (f.life <= 0) { best = f; break; } else if (f.life < best.life) best = f;
    best.light.position.copy(pos); best.light.color.set(color); best.light.distance = range;
    best.life = life; best.max = life; best.intensity = intensity * this.gain;
    best.light.intensity = best.intensity;
  }
  update(dt, camPos) {
    this.time += dt;
    this.assignTimer -= dt;
    if (this.assignTimer <= 0) {
      this.assignTimer = 0.2;
      const cand = [];
      for (const s of this.sources) {
        if (!s.enabled || s.intensity * s.mult <= 0) continue;
        const d = s.pos.distanceTo(camPos);
        if (d > 75 + s.range) continue;
        cand.push([d / Math.sqrt(s.intensity * s.mult + 1) - s.range * 0.05, s]);
      }
      cand.sort((a, b) => a[0] - b[0]);
      this.assigned = cand.slice(0, this.pool.length).map((c) => c[1]);
    }
    for (let i = 0; i < this.pool.length; i++) {
      const l = this.pool[i], s = this.assigned[i];
      if (!s || !s.enabled) { l.intensity = 0; continue; }
      l.position.copy(s.pos); l.color.copy(s.color); l.distance = s.range;
      const f = s.flicker ? 1 - s.flicker + s.flicker * 2 * noise1(this.time * 9 + s.seed) : 1;
      l.intensity = s.intensity * s.mult * f * this.gain;
    }
    for (const f of this.flashes) {
      if (f.life > 0) { f.life -= dt; f.light.intensity = f.intensity * Math.max(0, f.life / f.max); }
      else f.light.intensity = 0;
    }
  }
}
