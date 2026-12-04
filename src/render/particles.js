// CPU-simulated point-sprite particle systems (additive glow + alpha blended).
import * as THREE from 'three';

const VERT = `
attribute float size; attribute float alpha; attribute vec3 pcolor;
varying vec3 vColor; varying float vAlpha;
uniform float uScale; uniform float uFogDensity;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = -mv.z;
  gl_PointSize = clamp(size * uScale / max(d, 0.1), 0.0, uScale * 0.09);
  float fog = 1.0 - exp(-uFogDensity * uFogDensity * d * d);
  vColor = pcolor; vAlpha = alpha * (1.0 - fog * 0.85) * smoothstep(0.35, 1.4, d);
}`;
const FRAG = `
uniform sampler2D map; varying vec3 vColor; varying float vAlpha;
void main(){
  vec4 t = texture2D(map, gl_PointCoord);
  if (t.a * vAlpha < 0.004) discard;
  gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
}`;

export class ParticleSystem {
  constructor(max, texture, blending = THREE.AdditiveBlending) {
    this.max = max;
    this.n = 0; this.next = 0;
    const f = (k) => new Float32Array(max * k);
    this.p = f(3); this.v = f(3); this.life = f(1); this.maxLife = f(1);
    this.s0 = f(1); this.s1 = f(1); this.c0 = f(3); this.c1 = f(3); this.a0 = f(1); this.a1 = f(1);
    this.grav = f(1); this.drag = f(1); this.floorY = f(1);
    this.geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(f(3), 3); this.aPos.setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(f(3), 3); this.aCol.setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(f(1), 1); this.aSize.setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.BufferAttribute(f(1), 1); this.aAlpha.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', this.aPos); this.geo.setAttribute('pcolor', this.aCol);
    this.geo.setAttribute('size', this.aSize); this.geo.setAttribute('alpha', this.aAlpha);
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending,
      uniforms: { map: { value: texture }, uScale: { value: 600 }, uFogDensity: { value: 0.012 } },
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.alive = 0;
  }
  // o: {x,y,z, vx,vy,vz, life, size, size1, color:[r,g,b], color1, alpha, alpha1, gravity, drag, floor}
  emit(o) {
    if (ParticleSystem.density < 1 && Math.random() > ParticleSystem.density) return;
    const i = this.next; this.next = (this.next + 1) % this.max;
    const i3 = i * 3;
    this.p[i3] = o.x; this.p[i3 + 1] = o.y; this.p[i3 + 2] = o.z;
    this.v[i3] = o.vx || 0; this.v[i3 + 1] = o.vy || 0; this.v[i3 + 2] = o.vz || 0;
    this.life[i] = o.life; this.maxLife[i] = o.life;
    this.s0[i] = o.size; this.s1[i] = o.size1 ?? o.size;
    const c = o.color || [1, 1, 1], c1 = o.color1 || c;
    this.c0[i3] = c[0]; this.c0[i3 + 1] = c[1]; this.c0[i3 + 2] = c[2];
    this.c1[i3] = c1[0]; this.c1[i3 + 1] = c1[1]; this.c1[i3 + 2] = c1[2];
    this.a0[i] = o.alpha ?? 1; this.a1[i] = o.alpha1 ?? 0;
    this.grav[i] = o.gravity || 0; this.drag[i] = o.drag || 0; this.floorY[i] = o.floor ?? -1e9;
  }
  update(dt) {
    const P = this.aPos.array, C = this.aCol.array, S = this.aSize.array, A = this.aAlpha.array;
    let alive = 0;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { if (A[i] !== 0) { A[i] = 0; S[i] = 0; } continue; }
      alive++;
      this.life[i] -= dt;
      const i3 = i * 3;
      const t = 1 - Math.max(this.life[i], 0) / this.maxLife[i];
      const dr = Math.exp(-this.drag[i] * dt);
      this.v[i3] *= dr; this.v[i3 + 1] = this.v[i3 + 1] * dr - this.grav[i] * dt; this.v[i3 + 2] *= dr;
      this.p[i3] += this.v[i3] * dt; this.p[i3 + 1] += this.v[i3 + 1] * dt; this.p[i3 + 2] += this.v[i3 + 2] * dt;
      if (this.p[i3 + 1] < this.floorY[i]) { this.p[i3 + 1] = this.floorY[i]; this.v[i3 + 1] *= -0.25; this.v[i3] *= 0.5; this.v[i3 + 2] *= 0.5; }
      P[i3] = this.p[i3]; P[i3 + 1] = this.p[i3 + 1]; P[i3 + 2] = this.p[i3 + 2];
      C[i3] = this.c0[i3] + (this.c1[i3] - this.c0[i3]) * t;
      C[i3 + 1] = this.c0[i3 + 1] + (this.c1[i3 + 1] - this.c0[i3 + 1]) * t;
      C[i3 + 2] = this.c0[i3 + 2] + (this.c1[i3 + 2] - this.c0[i3 + 2]) * t;
      S[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;
      const fadeIn = Math.min(1, t * 12);
      A[i] = (this.a0[i] + (this.a1[i] - this.a0[i]) * t) * fadeIn;
      if (this.life[i] <= 0) { A[i] = 0; S[i] = 0; }
    }
    this.alive = alive;
    this.aPos.needsUpdate = true; this.aCol.needsUpdate = true; this.aSize.needsUpdate = true; this.aAlpha.needsUpdate = true;
  }
  clear() { this.life.fill(0); }
}
ParticleSystem.density = 1; // set from graphics settings
