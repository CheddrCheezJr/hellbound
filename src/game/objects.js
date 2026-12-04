// Interactive level objects: blood seals (encounter locks), breakable walls, lore tablets, triggers.
import * as THREE from 'three';
import { Box } from '../world/physics.js';
import { rand } from '../core/util.js';

const SEAL_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const SEAL_FRAG = `uniform sampler2D map; uniform float uTime, uAlpha; varying vec2 vUv;
void main(){ vec2 uv = vUv * vec2(3.0, 2.0); uv.y += uTime * 0.15; float r = texture2D(map, uv).r;
  float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
  float base = 0.18 + 0.12 * sin(vUv.y * 30.0 - uTime * 4.0);
  float a = (base + r * 0.9) * uAlpha * (0.6 + 0.4 * edge);
  gl_FragColor = vec4(vec3(1.0, 0.2, 0.05) * (0.6 + r * 1.6), a); }`;

export class Seal {
  constructor(game, x0, y0, z0, x1, y1, z1) {
    this.game = game; this.closed = false; this.t = 0;
    // collision extends far above the visible seal so momentum jumps can't clear it
    this.box = new Box(x0, y0, z0, x1, y1 + 40, z1, { active: false, nav: true });
    game.physics.addDynamic(this.box);
    const w = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)), h = y1 - y0;
    this.mat = new THREE.ShaderMaterial({ vertexShader: SEAL_VERT, fragmentShader: SEAL_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { map: { value: game.materials.runeGlow.map }, uTime: { value: 0 }, uAlpha: { value: 0 } } });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.mat);
    this.mesh.position.set((x0 + x1) / 2, y0 + h / 2, (z0 + z1) / 2);
    if (Math.abs(x1 - x0) < Math.abs(z1 - z0)) this.mesh.rotation.y = Math.PI / 2;
    this.mesh.visible = false;
    game.scene.add(this.mesh);
    this.light = game.lights.add(this.mesh.position.x, y0 + 2, this.mesh.position.z, 0xff2010, 0, 12, 0.3);
    this.center = this.mesh.position.clone();
  }
  close(silent = false) {
    if (this.closed) return; this.closed = true; this.box.active = true; this.mesh.visible = true;
    this.light.intensity = 30;
    if (!silent) { this.game.audio.play('sealClose', { pos: this.center }); this.game.fx.spawnPortal(new THREE.Vector3(this.center.x, this.box.minY, this.center.z)); }
    this.updateNav();
  }
  open(silent = false) {
    if (!this.closed) return; this.closed = false; this.box.active = false;
    this.light.intensity = 0;
    if (!silent) this.game.audio.play('sealOpen', { pos: this.center });
    else { this.mesh.visible = false; this.mat.uniforms.uAlpha.value = 0; }
    this.updateNav();
  }
  updateNav() { const b = this.box; this.game.nav && this.game.nav.rebuildRect(b.minX, b.minZ, b.maxX, b.maxZ); }
  update(dt) {
    this.t += dt; const u = this.mat.uniforms; u.uTime.value = this.t;
    const target = this.closed ? 1 : 0;
    u.uAlpha.value += (target - u.uAlpha.value) * Math.min(1, dt * 4);
    if (!this.closed && u.uAlpha.value < 0.01) this.mesh.visible = false;
    if (this.closed && Math.random() < 0.3) this.game.fx.glow.emit({ x: this.center.x + rand(-1, 1) * (this.box.maxX - this.box.minX) / 2, y: this.box.minY + rand(0, 4), z: this.center.z + rand(-1, 1) * (this.box.maxZ - this.box.minZ) / 2, vx: 0, vy: rand(0.5, 2), vz: 0, life: 1, size: 0.1, size1: 0.02, color: [1, 0.3, 0.1], alpha: 1, alpha1: 0 });
  }
}

// A cracked wall that hides a secret. Damage it enough to bring it down.
export class BreakableWall {
  constructor(game, x0, y0, z0, x1, y1, z1, opts = {}) {
    this.game = game; this.hp = opts.hp || 80; this.broken = false; this.id = opts.id; this.onBreak = opts.onBreak;
    this.box = game.physics.add(new Box(x0, y0, z0, x1, y1, z1, { breakable: this, nav: true }));
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    // world-scaled UVs
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(x1 - x0, z1 - z0) / 5, uv.getY(i) * (y1 - y0) / 5);
    this.mesh = new THREE.Mesh(g, game.materials.cracked);
    this.mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    game.scene.add(this.mesh);
    this.glowLight = game.lights.add(this.mesh.position.x, y0 + 1.5, this.mesh.position.z, 0xff3010, 6, 5, 0.4);
  }
  damage(amount, point) {
    if (this.broken) return;
    this.hp -= amount;
    this.game.fx.dust(point || this.mesh.position, null, 3);
    this.game.audio.play('hitStone', { pos: this.mesh.position, throttle: 0.05 });
    if (this.hp <= 0) this.break();
  }
  break(silent = false) {
    if (this.broken) return;
    this.broken = true; this.box.active = false;
    this.game.scene.remove(this.mesh);
    this.game.lights.remove(this.glowLight);
    this.game.nav && this.game.nav.rebuildRect(this.box.minX, this.box.minZ, this.box.maxX, this.box.maxZ);
    if (this.id) this.game.level.broken.add(this.id);
    if (!silent) {
      const p = this.mesh.position;
      this.game.fx.debris(p, 18, this.game.materials.stoneDark, 0.45, 6);
      this.game.fx.dust(p, null, 14, [0.25, 0.22, 0.2]);
      this.game.audio.play('stoneBreak', { pos: p });
      this.game.addTrauma(0.3);
      if (this.onBreak) this.onBreak();
    }
  }
}

export class Interactable {
  constructor(game, x, y, z, opts) {
    this.game = game; this.position = new THREE.Vector3(x, y, z); this.radius = opts.radius || 2.6;
    this.prompt = opts.prompt || '[E] READ'; this.onUse = opts.onUse; this.title = opts.title; this.text = opts.text; this.id = opts.id;
  }
}
