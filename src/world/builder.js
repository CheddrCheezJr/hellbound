// Level construction helpers: solids (visual + collider), decorations, stairs, pillars, walls.
import * as THREE from 'three';
import { GeoBatch } from '../render/batch.js';
import { Box } from './physics.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();

export class LevelBuilder {
  constructor(game) {
    this.game = game; this.M = game.materials; this.physics = game.physics;
    this.batch = new GeoBatch(56);
    this.far = new GeoBatch(0);
    this.cache = new Map();
  }
  mat(name) { return typeof name === 'string' ? this.M[name] : name; }
  solid(x0, y0, z0, x1, y1, z1, mat, opts = {}) {
    if (mat && !opts.invisible) this.batch.box(x0, y0, z0, x1, y1, z1, this.mat(mat), opts);
    return this.physics.add(new Box(x0, y0, z0, x1, y1, z1, opts));
  }
  // centered helper: cx,cz,width,depth from y0..y1
  block(cx, cz, w, d, y0, y1, mat, opts = {}) { return this.solid(cx - w / 2, y0, cz - d / 2, cx + w / 2, y1, cz + d / 2, mat, opts); }
  collider(x0, y0, z0, x1, y1, z1, opts = {}) { return this.physics.add(new Box(x0, y0, z0, x1, y1, z1, opts)); }
  deco(x0, y0, z0, x1, y1, z1, mat, opts = {}) { this.batch.box(x0, y0, z0, x1, y1, z1, this.mat(mat), opts); }
  // transformed box (visual only)
  decoT(sx, sy, sz, x, y, z, rx, ry, rz, mat, opts = {}) {
    _e.set(rx, ry, rz, opts.order || 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    (opts.far ? this.far : this.batch).boxT(sx, sy, sz, _m, this.mat(mat), opts);
  }
  geom(geometry, x, y, z, rx, ry, rz, sx, sy, sz, mat, opts = {}) {
    _e.set(rx, ry, rz, opts.order || 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy ?? sx, sz ?? sx);
    _m.compose(_p, _q, _s);
    (opts.far ? this.far : this.batch).geom(geometry, _m, this.mat(mat), opts);
  }
  g(key, make) { if (!this.cache.has(key)) this.cache.set(key, make()); return this.cache.get(key); }
  // staircase rising along direction: dir in 'x+','x-','z+','z-'; fills from y0 up to y1
  stairs(x0, z0, x1, z1, y0, y1, dir, steps, mat = 'stone', opts = {}) {
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1), minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
    const rise = (y1 - y0) / steps;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps, top = y0 + rise * (i + 1);
      let a, b, c, d;
      if (dir === 'z-') { a = minX; b = maxX; c = maxZ - (maxZ - minZ) * t1; d = maxZ - (maxZ - minZ) * t0; }
      else if (dir === 'z+') { a = minX; b = maxX; c = minZ + (maxZ - minZ) * t0; d = minZ + (maxZ - minZ) * t1; }
      else if (dir === 'x+') { a = minX + (maxX - minX) * t0; b = minX + (maxX - minX) * t1; c = minZ; d = maxZ; }
      else { a = maxX - (maxX - minX) * t1; b = maxX - (maxX - minX) * t0; c = minZ; d = maxZ; }
      // extend each step back to the top so stairs are solid
      if (dir === 'z-') d = maxZ; else if (dir === 'z+') c = minZ; else if (dir === 'x+') a = minX; else b = maxX;
      this.solid(a, opts.base ?? y0 - 0.5, c, b, top, d, mat, opts);
    }
  }
  pillar(x, z, y0, h, r, mat = 'stone', opts = {}) {
    const M = this.mat(mat);
    const seg = opts.seg || 8;
    const shaft = this.g('cyl' + seg, () => new THREE.CylinderGeometry(1, 1, 1, seg));
    this.geom(shaft, x, y0 + h / 2, z, 0, opts.rot || Math.PI / seg, 0, r * 0.85, h, r * 0.85, M, { worldUV: true });
    this.deco(x - r * 1.15, y0, z - r * 1.15, x + r * 1.15, y0 + r * 0.7, z + r * 1.15, M);
    this.deco(x - r * 1.2, y0 + h - r * 0.6, z - r * 1.2, x + r * 1.2, y0 + h, z + r * 1.2, M);
    if (opts.trim) { this.deco(x - r * 1.22, y0 + h - r * 0.7, z - r * 1.22, x + r * 1.22, y0 + h - r * 0.6, z + r * 1.22, this.M.gold); }
    if (!opts.noCollide) return this.collider(x - r, y0, z - r, x + r, y0 + h, z + r, opts);
    return null;
  }
  build(scene) {
    const near = this.batch.build(scene, { shadows: true });
    const far = this.far.build(scene, { shadows: false });
    for (const m of far) { m.castShadow = false; m.receiveShadow = false; }
    return { near, far };
  }
}
