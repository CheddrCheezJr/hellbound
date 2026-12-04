// Opening cutscene for Layer I: a seven-shot sequence with letterbox, camera moves, narration,
// the Gate reveal, the kneeling Gatekeeper, a comet impact (the player's arrival) and the title.
import * as THREE from 'three';
import { clamp, lerp, noise1, rand } from '../core/util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = {
  linear: (t) => t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  slowOut: (t) => 1 - Math.pow(1 - t, 1.6),
};
// head of the colossal chained giant kneeling beside the Gate (left side)
const GIANT_HEAD = V(-216, 136, -569);

const SHOTS = [
  { name: 'black', dur: 3.0, black: true },
  { name: 'sea', dur: 5.4, fadeIn: 1.4, ease: 'linear', shake: 0.25, embers: true,
    path: [V(40, -26, 220), V(31, -16, 135), V(25, -8, 55)], look: [V(8, 140, -660), V(0, 178, -660)], fov: [58, 50], roll: [-0.07, 0.03] },
  { name: 'warden', dur: 5.2, fadeIn: 0.25, ease: 'inOut', shake: 0.15, embers: true,
    path: [V(-168, 70, -500), V(-174, 100, -508), V(-180, 126, -514)], look: [V(-208, 96, -580), V(-214, 124, -572), V(-212, 150, -575)], fov: [50, 42], roll: [0.05, -0.02] },
  { name: 'gate', dur: 6.4, fadeIn: 0.3, ease: 'slowOut', shake: 0.12,
    path: [V(3, 1.0, -418), V(1.5, 1.4, -430), V(0, 1.9, -440)], look: [V(0, 42, -660), V(0, 72, -660)], fov: [58, 47], roll: [0.0, 0.0] },
  { name: 'sky', dur: 3.4, fadeIn: 0.2, ease: 'out', shake: 0.2, fadeOut: 0.12,
    path: [V(7, 2.2, -12), V(6, 1.9, -10)], look: [V(-10, 26, 40), V(-2, 5, 8)], fov: [66, 72], roll: [0.05, -0.02] },
  { name: 'title', dur: 3.6, black: true },
  { name: 'rise', dur: 4.2, fadeIn: 1.2, ease: 'inOut', shake: 0.08, firstPerson: true,
    path: [V(0, 0.35, 4.6), V(0, 0.9, 4.2), V(0, 1.62, 4)], look: [V(0.6, -0.4, -2), V(0, 1.2, -10), V(0, 1.62, -30)], fov: null, roll: [0.12, 0] },
];

export class GateIntro {
  constructor(game) {
    this.game = game; this.t = 0; this.idx = -1; this.shotT = 0; this.done = false;
    this.fired = new Set(); this.meteor = null; this.startedAt = performance.now();
    this.curves = SHOTS.map((s) => s.path ? { p: s.path.length > 2 ? new THREE.CatmullRomCurve3(s.path) : null, l: s.look.length > 2 ? new THREE.CatmullRomCurve3(s.look) : null } : null);
    this.total = SHOTS.reduce((a, s) => a + s.dur, 0);
    this._p = V(0, 0, 0); this._l = V(0, 0, 0);
    const g = game;
    g.hud.cinematicBars(true, true); g.hud.skipHint(true); g.hud.fade(1, 0);
    g.music.setState('silence');
    g.weapons.root.visible = false;
  }
  get boss() { return this.game.boss; }
  at(id, time, fn) { if (this.shotT >= time && !this.fired.has(this.idx + ':' + id)) { this.fired.add(this.idx + ':' + id); fn(); } }
  update(dt) {
    const g = this.game, hud = g.hud;
    this.t += dt; this.dt = dt;
    // which shot are we in?
    let acc = 0, idx = SHOTS.length - 1;
    for (let i = 0; i < SHOTS.length; i++) { if (this.t < acc + SHOTS[i].dur) { idx = i; break; } acc += SHOTS[i].dur; }
    if (idx !== this.idx) { this.idx = idx; this.onCut(SHOTS[idx]); }
    const shot = SHOTS[idx];
    this.shotT = this.t - acc;
    const k = clamp(this.shotT / shot.dur, 0, 1);
    // fades
    if (shot.black) hud.fade(1);
    else {
      let f = 0;
      if (shot.fadeIn) f = Math.max(f, 1 - clamp(this.shotT / shot.fadeIn, 0, 1));
      if (shot.fadeOut) f = Math.max(f, clamp((this.shotT - (shot.dur - shot.fadeOut)) / shot.fadeOut, 0, 1));
      hud.fade(f);
    }
    if (!shot.black) this.camera(shot, k);
    this.events(shot);
    if (this.meteor) this.updateMeteor(dt);
    return this.t >= this.total;
  }
  camera(shot, k) {
    const g = this.game, cam = g.camera, c = this.curves[this.idx];
    const e = ease[shot.ease || 'inOut'](k);
    if (c.p) c.p.getPoint(e, this._p); else this._p.lerpVectors(shot.path[0], shot.path[1], e);
    if (c.l) c.l.getPoint(e, this._l); else this._l.lerpVectors(shot.look[0], shot.look[1], e);
    // handheld drift + impact shake
    const t = this.t, s = (shot.shake || 0) + g.trauma * g.trauma * 1.2;
    this._p.x += (noise1(t * 1.3) - 0.5) * s * 0.6; this._p.y += (noise1(t * 1.1 + 20) - 0.5) * s * 0.4;
    cam.position.copy(this._p);
    cam.up.set(0, 1, 0);
    cam.lookAt(this._l);
    const roll = lerp(shot.roll[0], shot.roll[1], e) + (noise1(t * 0.9 + 50) - 0.5) * s * 0.05;
    cam.rotateZ(roll);
    const fov = shot.fov ? lerp(shot.fov[0], shot.fov[1], e) : g.vFov(g.settings.get('fov'));
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    // drifting embers in front of the lens for depth
    if (shot.embers && Math.random() < 0.9) {
      const fwd = this._l.clone().sub(this._p).normalize();
      const q = this._p.clone().addScaledVector(fwd, rand(3, 14)).add(V(rand(-6, 6), rand(-2, 4), rand(-6, 6)));
      g.fx.glow.emit({ x: q.x, y: q.y, z: q.z, vx: rand(-1, 1), vy: rand(0.5, 2), vz: rand(-1, 1), life: rand(1.5, 3), size: rand(0.06, 0.16), size1: 0.02, color: [1, 0.5, 0.15], color1: [0.6, 0.08, 0], alpha: 1, alpha1: 0 });
    }
  }
  onCut(shot) {
    const g = this.game;
    if (shot.name !== 'black' && shot.name !== 'title' && shot.name !== 'rise') g.audio.play('dash', { volume: 0.35, ui: true });
    if (shot.name === 'rise') { g.weapons.root.visible = true; g.weapons.root.position.y = -0.6; }
  }
  events(shot) {
    const g = this.game, hud = g.hud, a = g.audio;
    switch (shot.name) {
      case 'black':
        this.at('rumble', 0.2, () => a.play('rumble', { volume: 0.9, ui: true }));
        this.at('sub1', 0.7, () => hud.subtitle('Hell was sealed behind seven gates.', 2.2));
        this.at('bell', 1.4, () => a.play('bell', { f: 73.4, volume: 0.7, ui: true, reverb: 0.9 }));
        break;
      case 'sea':
        this.at('music', 0, () => g.music.setState('menu'));
        this.at('sub2', 0.6, () => hud.subtitle('A warden was chained to each — and told to wait.', 3.8));
        this.at('roar', 2.6, () => a.play('scream', { volume: 0.5, ui: true, reverb: 0.9 }));
        break;
      case 'warden':
        this.at('sub3', 0.5, () => hud.subtitle('For nine hundred years, nothing crossed.', 3.8));
        this.at('rim', 0, () => { g.lights.flash(V(-190, 150, -540), 0xff5a24, 2600, 120, 5.6); this.statueGlow(true); });
        this.at('bell2', 0.3, () => a.play('bell', { f: 55, volume: 0.8, ui: true, reverb: 0.9 }));
        this.at('chain', 2.4, () => a.play('chainSpin', { volume: 0.25, dur: 1.4, ui: true }));
        break;
      case 'gate':
        this.at('unglow', 0, () => this.statueGlow(false));
        this.at('music', 0, () => g.music.setState('tension'));
        this.at('rumble', 0.1, () => { a.play('gateRumble', { important: true, ui: true }); g.addTrauma(0.15); });
        this.at('sub4', 0.6, () => hud.subtitle('Nothing climbed back out.', 3.4));
        this.at('eyes', 3.0, () => { this.eyeFlare = 1; a.play('bossRoar', { dur: 1.6, volume: 0.45, ui: true }); g.addTrauma(0.35); if (this.boss) g.fx.dust(this.boss.position.clone().setY(1), null, 20); });
        this.eyes(1 / 60);
        break;
      case 'sky':
        this.at('sub5', 0.15, () => hud.subtitle('Until now.', 1.6));
        this.at('meteor', 0.6, () => this.spawnMeteor());
        break;
      case 'title':
        this.at('title', 0.35, () => { hud.megaTitle('HELLBOUND', 'LAYER I — THE GATE', 3.0); a.play('titleHit', { ui: true }); g.music.stinger('phase'); });
        break;
      case 'rise':
        this.at('music', 0, () => g.music.setState('explore'));
        this.at('smoke', 0, () => { const p = V(0, 0.3, 4); for (let i = 0; i < 30; i++) g.fx.smoke.emit({ x: p.x + rand(-2, 2), y: p.y + rand(0, 1), z: p.z + rand(-2, 1), vx: rand(-0.6, 0.6), vy: rand(0.3, 1.2), vz: rand(-0.6, 0.6), life: rand(2, 4), size: rand(1, 2), size1: 4, color: [0.12, 0.08, 0.07], alpha: 0.6, alpha1: 0 }); });
        this.at('breath', 0.4, () => a.play('land', { intensity: 0.4, ui: true }));
        this.at('weapon', 2.0, () => a.play('pump', { ui: true }));
        // weapon comes up into frame
        g.weapons.root.position.y = -0.6 * (1 - ease.out(clamp((this.shotT - 1.8) / 1.4, 0, 1)));
        g.weapons.updateMotion(this.dt);
        break;
    }
  }
  // lift the colossal statues out of the dark for the giant shot (restored afterwards)
  statueGlow(on) {
    const m = this.game.materials.backdropStatue;
    if (on) { this._em = m.emissive.getHex(); this._ei = m.emissiveIntensity; m.emissive.setHex(0x3c1609); m.emissiveIntensity = 1; }
    else if (this._em !== undefined) { m.emissive.setHex(this._em); m.emissiveIntensity = this._ei; this._em = undefined; }
  }
  eyes() {
    const b = this.boss; if (!b || !b.eyes) return;
    this.eyeFlare = Math.max(0, (this.eyeFlare || 0) - this.dt * 0.5);
    const f = this.eyeFlare || 0;
    for (const e of b.eyes) e.scale.set(1 + f, 0.25 + f * 2.6, 1);
    b.coreMat.emissiveIntensity = 1.0 + f * 2.2;
    b.coreHalo.material.opacity = 0.08 + f * 0.15;
  }
  spawnMeteor() {
    const g = this.game, M = g.materials;
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(1.7, 14, 10), M.fireCore));
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(3.8, 14, 10), new THREE.MeshBasicMaterial({ color: 0xff6a20, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false })));
    g.scene.add(grp);
    this.meteor = { grp, t: 0, dur: 1.4, from: V(-36, 115, 105), to: V(0, 0.2, 4) };
    g.audio.play('meteor', { volume: 1, ui: true });
    setTimeout(() => g.audio.play('meteor', { volume: 0.8, ui: true }), 500);
  }
  updateMeteor(dt) {
    const g = this.game, m = this.meteor;
    m.t += dt;
    const k = clamp(m.t / m.dur, 0, 1), e = k * k;
    m.grp.position.lerpVectors(m.from, m.to, e);
    const p = m.grp.position;
    for (let i = 0; i < 10; i++) g.fx.glow.emit({ x: p.x + rand(-1.5, 1.5), y: p.y + rand(-1.5, 1.5), z: p.z + rand(-1.5, 1.5), vx: rand(-2, 2), vy: rand(-1, 3), vz: rand(-2, 2), life: rand(0.6, 1.4), size: rand(1.6, 3.6), size1: 0.2, color: [1, 0.6, 0.2], color1: [0.6, 0.05, 0], alpha: 1, alpha1: 0 });
    if (Math.random() < 0.7) g.fx.smoke.emit({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0.5, vz: 0, life: 2, size: 2, size1: 6, color: [0.1, 0.06, 0.05], alpha: 0.5, alpha1: 0 });
    g.lights.flash(p, 0xff7a30, 60, 40, 0.1);
    if (k >= 1 && !m.hit) {
      m.hit = true; g.scene.remove(m.grp);
      const c = m.to;
      g.impact({ power: 1, frames: 3, force: true, pos: c, hold: 0.08, waveScale: 2.2, step: 0.06 });
      g.audio.play('explosion', { size: 2.5, important: true, ui: true }); g.audio.play('slam', { size: 2, important: true, ui: true });
      g.fx.explosion(c.clone().setY(1.5), 6, [1, 0.5, 0.15], { groundY: 0 });
      g.fx.debris(c.clone().setY(1), 22, g.materials.stone, 0.45, 12);
      g.fx.dust(c.clone().setY(0.5), null, 30, [0.3, 0.26, 0.22]);
      g.fx.ring(c.x, 0.1, c.z, 14, 0.5, 0xff7a30);
      g.lights.flash(c.clone().setY(3), 0xff6a20, 300, 60, 0.9);
      g.addTrauma(1);
      this.meteor = null;
    }
  }
  // tidy up whether the cutscene finished or was skipped
  finish() {
    const g = this.game;
    if (this.meteor) { g.scene.remove(this.meteor.grp); this.meteor = null; }
    this.statueGlow(false);
    g.hud.cinematicBars(false); g.hud.skipHint(false); g.hud.fade(0, 0.4); g.hud.clearSubtitles();
    g.weapons.root.visible = true; g.weapons.root.position.y = 0;
    if (this.boss && this.boss.eyes) { for (const e of this.boss.eyes) e.scale.set(1, 0.25, 1); }
    g.camera.rotation.order = 'YXZ';
  }
}
