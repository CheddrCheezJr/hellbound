// Prop library: braziers, statues, gibbets, cages, banners, chains, rubble, houses, arches...
import * as THREE from 'three';
import { rand, mulberry32 } from '../core/util.js';

const G = {
  cyl: (B, seg = 8) => B.g('cyl' + seg, () => new THREE.CylinderGeometry(1, 1, 1, seg)),
  cone: (B, seg = 6) => B.g('cone' + seg, () => new THREE.ConeGeometry(1, 1, seg)),
  sph: (B) => B.g('sph', () => new THREE.SphereGeometry(1, 10, 8)),
  ico: (B) => B.g('ico', () => new THREE.IcosahedronGeometry(1, 0)),
  dodec: (B) => B.g('dodec', () => new THREE.DodecahedronGeometry(1, 0)),
  torus: (B) => B.g('torus', () => new THREE.TorusGeometry(1, 0.28, 5, 10)),
  bowl: (B) => B.g('bowl', () => new THREE.CylinderGeometry(1, 0.55, 0.5, 10, 1, true)),
};

export function brazier(B, L, x, y, z, s = 1, opts = {}) {
  const M = B.M;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    B.decoT(0.08 * s, 1.3 * s, 0.08 * s, x + Math.cos(a) * 0.32 * s, y + 0.6 * s, z + Math.sin(a) * 0.32 * s, Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3, M.iron, { order: 'XYZ' });
  }
  B.geom(G.bowl(B), x, y + 1.3 * s, z, 0, 0, 0, 0.55 * s, 1 * s, 0.55 * s, M.iron);
  B.geom(G.cyl(B, 10), x, y + 1.08 * s, z, 0, 0, 0, 0.3 * s, 0.06 * s, 0.3 * s, M.iron);
  B.geom(G.dodec(B), x, y + 1.38 * s, z, 0.3, 0.2, 0, 0.36 * s, 0.18 * s, 0.36 * s, M.ember);
  if (!opts.noCollide) B.collider(x - 0.35 * s, y, z - 0.35 * s, x + 0.35 * s, y + 1.5 * s, z + 0.35 * s);
  L.lights.add(x, y + 2.1 * s, z, opts.color || 0xff6a28, (opts.intensity || 34) * s, (opts.range || 16) * s, 0.25);
  L.fx.addEmitter({ type: 'fire', x, y: y + 1.45 * s, z, rate: 26 * s, intensity: 1.1 * s, spread: 0.22 * s, enabled: true, range: 60 });
}

export function sconce(B, L, x, y, z, rotY, opts = {}) {
  const M = B.M, fx = -Math.sin(rotY), fz = -Math.cos(rotY);
  B.decoT(0.1, 0.1, 0.5, x + fx * 0.25, y, z + fz * 0.25, 0, rotY, 0, M.iron);
  B.geom(G.bowl(B), x + fx * 0.5, y + 0.12, z + fz * 0.5, 0, 0, 0, 0.18, 0.4, 0.18, M.iron);
  B.geom(G.dodec(B), x + fx * 0.5, y + 0.2, z + fz * 0.5, 0, 0, 0, 0.12, 0.08, 0.12, M.ember);
  L.lights.add(x + fx * 0.8, y + 0.6, z + fz * 0.8, 0xff6a28, opts.intensity || 18, opts.range || 11, 0.3);
  L.fx.addEmitter({ type: 'fire', x: x + fx * 0.5, y: y + 0.25, z: z + fz * 0.5, rate: 14, intensity: 0.55, spread: 0.08, enabled: true, range: 50 });
}

export function candles(B, L, x, y, z, n = 5, seed = 1, light = true) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const cx = x + (r() - 0.5) * 0.8, cz = z + (r() - 0.5) * 0.8, h = 0.1 + r() * 0.3;
    B.geom(G.cyl(B, 6), cx, y + h / 2, cz, 0, 0, 0, 0.035, h, 0.035, B.M.bone);
    B.geom(G.sph(B), cx, y + h + 0.03, cz, 0, 0, 0, 0.022, 0.04, 0.022, B.M.fireCore);
    if (i % 3 === 0) L.fx.addEmitter({ type: 'candle', x: cx, y: y + h + 0.05, z: cz, rate: 8, enabled: true, range: 30 });
  }
  if (light) L.lights.add(x, y + 0.6, z, 0xffa050, 6, 6, 0.2);
}

// hooded executioner statue holding a planted greatsword. s = scale (1 => ~7m tall)
export function hoodedStatue(B, x, y, z, s, rotY, mat = 'statue', opts = {}) {
  const M = B.mat(mat), far = !!opts.far;
  const o = { far, worldUV: true };
  const fx = -Math.sin(rotY), fz = -Math.cos(rotY), rx = Math.cos(rotY), rz = -Math.sin(rotY);
  const P = (f, r, h) => [x + fx * f * s + rx * r * s, y + h * s, z + fz * f * s + rz * r * s];
  B.geom(G.cyl(B, 8), ...P(0, 0, 0.3), 0, rotY, 0, 1.9 * s, 0.6 * s, 1.9 * s, M, o); // plinth
  B.geom(new THREE.CylinderGeometry(0.85, 1.45, 1, 8), ...P(0, 0, 2.7), 0, rotY, 0, s, 4.5 * s, s, M, o); // robe
  B.decoT(2.5 * s, 1.0 * s, 1.3 * s, ...P(0, 0, 5.2), 0, rotY, 0, M, o);
  B.geom(G.cone(B, 8), ...P(0.05, 0, 6.45), 0, rotY, 0, 0.82 * s, 1.9 * s, 0.82 * s, M, o); // hood
  B.decoT(0.7 * s, 0.75 * s, 0.4 * s, ...P(0.45, 0, 5.95), 0, rotY, 0, B.M.black, o); // face void
  if (opts.eyes) { B.decoT(0.12 * s, 0.05 * s, 0.05 * s, ...P(0.66, -0.15, 6.05), 0, rotY, 0, far ? B.M.backdropGlow : B.M.eyeGlow, o); B.decoT(0.12 * s, 0.05 * s, 0.05 * s, ...P(0.66, 0.15, 6.05), 0, rotY, 0, far ? B.M.backdropGlow : B.M.eyeGlow, o); }
  // arms down to the hilt
  B.decoT(0.45 * s, 2.1 * s, 0.5 * s, ...P(0.55, -0.85, 4.1), -0.55, rotY, 0.25, M, o);
  B.decoT(0.45 * s, 2.1 * s, 0.5 * s, ...P(0.55, 0.85, 4.1), -0.55, rotY, -0.25, M, o);
  // greatsword planted point-down
  const sw = opts.swordMat ? B.mat(opts.swordMat) : M;
  B.decoT(0.5 * s, 4.6 * s, 0.1 * s, ...P(1.35, 0, 1.25), 0, rotY, 0, sw, o);
  B.decoT(1.9 * s, 0.22 * s, 0.25 * s, ...P(1.35, 0, 3.5), 0, rotY, 0, sw, o);
  B.decoT(0.18 * s, 0.75 * s, 0.18 * s, ...P(1.35, 0, 3.95), 0, rotY, 0, sw, o);
  if (opts.collide) B.collider(x - 1.9 * s, y, z - 1.9 * s, x + 1.9 * s, y + 6 * s, z + 1.9 * s);
}

// colossal kneeling chained giant (backdrop)
export function chainedGiant(B, x, y, z, s, rotY, opts = {}) {
  const M = B.M.backdropStatue, o = { far: true, worldUV: true };
  const fx = -Math.sin(rotY), fz = -Math.cos(rotY), rx = Math.cos(rotY), rz = -Math.sin(rotY);
  const P = (f, r, h) => [x + fx * f * s + rx * r * s, y + h * s, z + fz * f * s + rz * r * s];
  B.decoT(2.2 * s, 1.2 * s, 2.6 * s, ...P(0.3, -0.7, 0.6), 0, rotY, 0, M, o); // knees
  B.decoT(2.2 * s, 1.2 * s, 2.6 * s, ...P(0.3, 0.7, 0.6), 0, rotY, 0, M, o);
  B.decoT(2.6 * s, 2.4 * s, 1.6 * s, ...P(-0.4, 0, 2.0), 0, rotY, 0, M, o); // hips
  B.decoT(3.4 * s, 3.4 * s, 2.0 * s, ...P(0.3, 0, 4.2), 0.45, rotY, 0, M, o); // torso hunched
  B.decoT(1.3 * s, 1.4 * s, 1.4 * s, ...P(1.6, 0, 5.2), 0.8, rotY, 0, M, o); // head bowed
  B.geom(G.cone(B, 5), ...P(1.4, -0.6, 6.0), -0.6, rotY, 0.5, 0.25 * s, 1.6 * s, 0.25 * s, M, o);
  B.geom(G.cone(B, 5), ...P(1.4, 0.6, 6.0), -0.6, rotY, -0.5, 0.25 * s, 1.6 * s, 0.25 * s, M, o);
  // arms stretched out & chained
  B.decoT(5.5 * s, 0.9 * s, 0.9 * s, ...P(0.6, -3.6, 5.0), 0, rotY, 0.35, M, o);
  B.decoT(5.5 * s, 0.9 * s, 0.9 * s, ...P(0.6, 3.6, 5.0), 0, rotY, -0.35, M, o);
  for (const side of [-1, 1]) for (let i = 0; i < 10; i++) {
    B.geom(G.torus(B), ...P(0.6, side * (6.3 + i * 0.7), 6.0 + i * 0.55), Math.PI / 2 * (i % 2), rotY, side * 0.6, 0.35 * s, 0.35 * s, 0.35 * s, B.M.backdropDark, o);
  }
  if (opts.eyes) B.decoT(0.8 * s, 0.12 * s, 0.1 * s, ...P(2.25, 0, 5.1), 0.8, rotY, 0, B.M.backdropGlow, o);
}

export function gibbet(B, L, x, y, z, rotY, opts = {}) {
  const M = B.M, fx = -Math.sin(rotY), fz = -Math.cos(rotY);
  B.decoT(0.25, 6, 0.25, x, y + 3, z, 0, rotY, 0, M.wood);
  B.decoT(0.2, 0.2, 2.2, x + fx * 0.9, y + 5.8, z + fz * 0.9, 0, rotY, 0, M.wood);
  B.decoT(0.12, 0.12, 1.4, x + fx * 0.45, y + 5.2, z + fz * 0.45, Math.PI / 4, rotY, 0, M.wood);
  const hx = x + fx * 1.8, hz = z + fz * 1.8;
  for (let i = 0; i < 4; i++) B.geom(G.torus(B), hx, y + 5.6 - i * 0.22, hz, Math.PI / 2 * (i % 2), rotY, 0, 0.09, 0.09, 0.09, M.iron);
  if (opts.cage !== false) cage(B, hx, y + 3.4, hz, 0.9);
  else hangingBody(B, hx, y + 4.6, hz, rotY);
  B.collider(x - 0.2, y, z - 0.2, x + 0.2, y + 6, z + 0.2);
}
export function cage(B, x, y, z, s = 1, body = true) {
  const M = B.M;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; B.decoT(0.04 * s, 1.6 * s, 0.04 * s, x + Math.cos(a) * 0.5 * s, y, z + Math.sin(a) * 0.5 * s, 0, 0, 0, M.iron); }
  B.geom(G.cyl(B, 8), x, y + 0.82 * s, z, 0, 0, 0, 0.55 * s, 0.06 * s, 0.55 * s, M.iron);
  B.geom(G.cyl(B, 8), x, y - 0.82 * s, z, 0, 0, 0, 0.55 * s, 0.06 * s, 0.55 * s, M.iron);
  if (body) { B.decoT(0.3 * s, 0.6 * s, 0.22 * s, x, y - 0.3 * s, z, 0.3, 0.5, 0.2, M.skin); B.geom(G.sph(B), x + 0.05, y + 0.05 * s, z - 0.08, 0, 0, 0, 0.12 * s, 0.14 * s, 0.12 * s, M.bone); }
}
export function hangingBody(B, x, y, z, rot) {
  const M = B.M;
  B.decoT(0.32, 0.6, 0.22, x, y, z, 0.05, rot, 0.08, M.skin);
  B.geom(G.sph(B), x, y + 0.42, z, 0.6, rot, 0, 0.13, 0.15, 0.13, M.bone);
  B.decoT(0.1, 0.62, 0.1, x - 0.1, y - 0.6, z, 0, rot, 0.05, M.skin);
  B.decoT(0.1, 0.62, 0.1, x + 0.1, y - 0.62, z, 0, rot, -0.04, M.skin);
}
export function stake(B, x, y, z, h = 4, body = true, seed = 1) {
  const M = B.M, r = mulberry32(seed);
  const tilt = (r() - 0.5) * 0.2;
  B.decoT(0.14, h, 0.14, x, y + h / 2, z, tilt, r() * 3, 0, M.wood);
  B.geom(G.cone(B, 4), x + Math.sin(0) * 0, y + h + 0.25, z, tilt, 0, 0, 0.08, 0.5, 0.08, M.wood);
  if (body) {
    B.decoT(0.3, 0.62, 0.22, x, y + h * 0.7, z, tilt + 0.3, r() * 6, 0.2, M.skin);
    B.geom(G.sph(B), x, y + h * 0.7 + 0.4, z + 0.1, 0, 0, 0, 0.12, 0.14, 0.12, M.bone);
  } else B.geom(G.sph(B), x, y + h + 0.1, z, 0, 0, 0, 0.14, 0.16, 0.14, M.bone);
}
export function skullPile(B, x, y, z, n = 12, spread = 0.8, seed = 3) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * spread, h = (1 - d / spread) * spread * 0.6 * r();
    B.geom(G.sph(B), x + Math.cos(a) * d, y + 0.1 + h, z + Math.sin(a) * d, r() * 2, r() * 6, 0, 0.12, 0.13, 0.14, B.M.bone);
  }
}
export function banner(B, x, y, z, w, h, rotY) {
  const M = B.M, fx = -Math.sin(rotY), fz = -Math.cos(rotY);
  B.decoT(w + 0.3, 0.1, 0.1, x, y, z, 0, rotY, 0, M.iron);
  const geo = B.g('bannerPlane', () => { const g = new THREE.PlaneGeometry(1, 1, 1, 6); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const yy = p.getY(i); p.setZ(i, Math.sin(yy * 4) * 0.04); if (yy < -0.45) p.setX(i, p.getX(i) * (Math.abs(p.getX(i)) < 0.1 ? 0.1 : 1)); } g.computeVertexNormals(); return g; });
  B.geom(geo, x + fx * 0.06, y - h / 2, z + fz * 0.06, 0, rotY, 0, w, h, 1, M.cloth);
}
export function chain(B, x0, y0, z0, x1, y1, z1, size = 0.12, mat = 'iron', far = false) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, len = Math.hypot(dx, dy, dz);
  const n = Math.max(2, Math.floor(len / (size * 1.6)));
  const yaw = Math.atan2(dx, dz), pitch = Math.atan2(Math.hypot(dx, dz), dy);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, sag = Math.sin(t * Math.PI) * len * 0.06;
    B.geom(G.torus(B), x0 + dx * t, y0 + dy * t - sag, z0 + dz * t, pitch + Math.PI / 2, yaw, (i % 2) * Math.PI / 2, size, size * 1.4, size, B.mat(mat), { far, order: 'YXZ' });
  }
}
export function rubble(B, x, y, z, n = 8, spread = 2, size = 0.5, mat = 'stone', seed = 7, collide = false) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) {
    const s = size * (0.4 + r());
    const px = x + (r() - 0.5) * spread * 2, pz = z + (r() - 0.5) * spread * 2;
    B.decoT(s * (0.8 + r()), s * (0.5 + r() * 0.6), s * (0.8 + r()), px, y + s * 0.3, pz, r() * 0.6, r() * 6, r() * 0.6, mat);
    if (collide && s > 0.6) B.collider(px - s * 0.5, y, pz - s * 0.5, px + s * 0.5, y + s * 0.55, pz + s * 0.5);
  }
}
export function corpse(B, x, y, z, rot, seed = 1) {
  const M = B.M, r = mulberry32(seed);
  B.decoT(0.6, 0.22, 0.32, x, y + 0.11, z, 0, rot, 0, M.skin);
  B.geom(G.sph(B), x + Math.sin(rot) * 0.45, y + 0.12, z + Math.cos(rot) * 0.45, 0, 0, 0, 0.13, 0.12, 0.13, M.bone);
  B.decoT(0.65, 0.1, 0.1, x - Math.sin(rot) * 0.5, y + 0.06, z - Math.cos(rot) * 0.5 + 0.1, 0, rot + 0.2 * r(), 0, M.skin);
  B.decoT(0.5, 0.09, 0.09, x + 0.2, y + 0.05, z + 0.25, 0, rot + 1.2 + r(), 0, M.skin);
}
export function crenellations(B, x0, z0, x1, z1, y, h = 1.2, thick = 0.8, mat = 'stone') {
  const along = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const len = along ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
  const n = Math.floor(len / 2.4);
  for (let i = 0; i < n; i++) {
    const t0 = (i + 0.15) / n, t1 = (i + 0.6) / n;
    if (along) { const a = Math.min(x0, x1) + len * t0, b = Math.min(x0, x1) + len * t1; B.solid(a, y, z0 - thick / 2, b, y + h, z0 + thick / 2, mat, { nav: false }); }
    else { const a = Math.min(z0, z1) + len * t0, b = Math.min(z0, z1) + len * t1; B.solid(x0 - thick / 2, y, a, x0 + thick / 2, y + h, b, mat, { nav: false }); }
  }
  // low parapet between merlons
  if (along) B.solid(Math.min(x0, x1), y, z0 - thick / 2, Math.max(x0, x1), y + 0.5, z0 + thick / 2, mat, { nav: false });
  else B.solid(x0 - thick / 2, y, Math.min(z0, z1), x0 + thick / 2, y + 0.5, Math.max(z0, z1), mat, { nav: false });
}
// pointed gothic arch built from voussoir blocks (decorative), spanning along X at depth z
export function arch(B, cx, y, z, width, height, depth, mat = 'stone', opts = {}) {
  const M = B.mat(mat), far = !!opts.far;
  const pier = opts.pier || width * 0.12;
  const spring = height - width * 0.6;
  if (!opts.noPiers) {
    B.decoT(pier, spring, depth, cx - width / 2 - pier / 2, y + spring / 2, z, 0, 0, 0, M, { far });
    B.decoT(pier, spring, depth, cx + width / 2 + pier / 2, y + spring / 2, z, 0, 0, 0, M, { far });
  }
  const n = opts.blocks || 9, R = width * 0.8;
  for (const side of [-1, 1]) {
    const ccx = cx - side * (R - width / 2);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * 1.05, a1 = ((i + 1) / n) * 1.05, a = (a0 + a1) / 2;
      const px = ccx + side * Math.cos(a) * (R + pier / 2), py = y + spring + Math.sin(a) * (R + pier / 2);
      const seg = (R + pier / 2) * (a1 - a0) * 1.08;
      B.decoT(pier, seg, depth, px, py, z, 0, 0, side * (a - 0)  + (side > 0 ? 0 : 0), M, { far, order: 'XYZ' });
    }
  }
}
export function crate(B, x, y, z, s = 1, rot = 0, collide = true) {
  B.decoT(s, s, s, x, y + s / 2, z, 0, rot, 0, B.M.wood);
  B.decoT(s * 1.02, s * 0.1, s * 1.02, x, y + s * 0.85, z, 0, rot, 0, B.M.iron);
  B.decoT(s * 1.02, s * 0.1, s * 1.02, x, y + s * 0.15, z, 0, rot, 0, B.M.iron);
  if (collide) B.collider(x - s * 0.55, y, z - s * 0.55, x + s * 0.55, y + s, z + s * 0.55);
}
export function pew(B, x, y, z, len, rot, broken = false) {
  const M = B.M;
  B.decoT(len, 0.12, 0.5, x, y + 0.5, z, broken ? 0.15 : 0, rot, broken ? 0.1 : 0, M.wood);
  B.decoT(len, 0.7, 0.1, x - Math.sin(rot) * 0.0 + Math.cos(rot + Math.PI / 2) * 0.25, y + 0.85, z - Math.sin(rot + Math.PI / 2) * 0.25, broken ? -0.3 : 0, rot, 0, M.wood);
  B.collider(x - len / 2 - 0.1, y, z - 0.35, x + len / 2 + 0.1, y + 1.0, z + 0.35, { nav: true });
}
export function spikes(B, x, y, z, n = 6, spread = 1, h = 1.5, seed = 9) {
  const r = mulberry32(seed);
  for (let i = 0; i < n; i++) B.geom(G.cone(B, 4), x + (r() - 0.5) * spread * 2, y + h * 0.5, z + (r() - 0.5) * spread * 2, (r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4, 0.12, h * (0.6 + r() * 0.6), 0.12, B.M.iron);
}
export function lavaPool(B, L, x0, z0, x1, z1, y, hazard = 45) {
  B.solid(x0, y - 2, z0, x1, y, z1, 'lava', { hazard, uvScale: 14 });
  L.fx.addEmitter({ type: 'lavaSmoke', x: (x0 + x1) / 2, y: y + 0.2, z: (z0 + z1) / 2, w: Math.abs(x1 - x0) / 2, d: Math.abs(z1 - z0) / 2, rate: Math.min(6, Math.abs((x1 - x0) * (z1 - z0)) / 60), enabled: true, range: 120 });
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, len = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
  const n = Math.max(1, Math.floor(len / 25));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const lx = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? x0 + (x1 - x0) * t : cx, lz = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? cz : z0 + (z1 - z0) * t;
    L.lights.add(lx, y + 2.5, lz, 0xff5010, 40, 22, 0.15);
  }
}
export function lore(B, x, y, z, rotY) {
  const M = B.M;
  B.decoT(1.4, 2.0, 0.35, x, y + 1.0, z, -0.08, rotY, 0, M.stoneDark);
  B.decoT(1.1, 1.3, 0.05, x - Math.sin(rotY) * 0.19, y + 1.15, z - Math.cos(rotY) * 0.19, -0.08, rotY, 0, M.runeGlow);
  B.decoT(1.6, 0.3, 0.6, x, y + 0.15, z, 0, rotY, 0, M.stoneDark);
  B.collider(x - 0.6, y, z - 0.6, x + 0.6, y + 2.0, z + 0.6);
}
export function ruinedHouse(B, L, x0, z0, x1, z1, h, opts = {}) {
  const M = B.M, t = 0.6, mat = opts.mat || 'stoneDark';
  const r = mulberry32(opts.seed || 5);
  const doors = opts.doors || [];
  const wallSeg = (ax, az, bx, bz, side) => {
    const along = Math.abs(bx - ax) > Math.abs(bz - az);
    const len = along ? bx - ax : bz - az;
    const door = doors.find((d) => d.side === side);
    const segs = door ? [[0, door.at - door.w / 2], [door.at + door.w / 2, Math.abs(len)]] : [[0, Math.abs(len)]];
    for (const [s0, s1] of segs) {
      if (s1 - s0 < 0.1) continue;
      const hh = h * (0.6 + r() * 0.4);
      if (along) B.solid(ax + s0, 0 + (opts.y || 0), az - t / 2, ax + s1, hh + (opts.y || 0), az + t / 2, mat);
      else B.solid(ax - t / 2, (opts.y || 0), az + s0, ax + t / 2, hh + (opts.y || 0), az + s1, mat);
    }
    if (door) {
      const y = opts.y || 0;
      if (along) B.deco(ax + door.at - door.w / 2 - 0.1, y + 3.2, az - t / 2 - 0.05, ax + door.at + door.w / 2 + 0.1, y + 3.6, az + t / 2 + 0.05, 'wood');
      else B.deco(ax - t / 2 - 0.05, y + 3.2, az + door.at - door.w / 2 - 0.1, ax + t / 2 + 0.05, y + 3.6, az + door.at + door.w / 2 + 0.1, 'wood');
    }
  };
  wallSeg(x0, z0, x1, z0, 's'); wallSeg(x0, z1, x1, z1, 'n'); wallSeg(x0, z0, x0, z1, 'w'); wallSeg(x1, z0, x1, z1, 'e');
  // broken roof beams
  const y = (opts.y || 0) + h * 0.85;
  for (let i = 0; i < 3; i++) { const bx = x0 + (x1 - x0) * (0.25 + i * 0.25); B.decoT(0.25, 0.25, Math.abs(z1 - z0) + 0.4, bx, y + r() * 0.5, (z0 + z1) / 2, r() * 0.15, 0, (r() - 0.5) * 0.2, M.wood); }
  if (!opts.noRubble) rubble(B, (x0 + x1) / 2, opts.y || 0, (z0 + z1) / 2, 6, Math.min(Math.abs(x1 - x0), Math.abs(z1 - z0)) * 0.3, 0.45, mat, opts.seed || 5);
}
