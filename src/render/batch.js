// Merges static level geometry into few draw calls per material per spatial chunk.
// Boxes get world-continuous UVs so textures tile at a consistent physical scale.
import * as THREE from 'three';

const FACES = [
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] },
];
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();

export class GeoBatch {
  constructor(chunk = 56) { this.chunk = chunk; this.buckets = new Map(); }
  _bucket(mat, x, z, opts) {
    const ck = opts.noChunk || !this.chunk ? 'g' : Math.floor(x / this.chunk) + ',' + Math.floor(z / this.chunk);
    const key = mat.uuid + '|' + ck + (opts.noShadow ? '|ns' : '');
    let b = this.buckets.get(key);
    if (!b) { b = { mat, pos: [], nor: [], uv: [], idx: [], count: 0, noShadow: !!opts.noShadow }; this.buckets.set(key, b); }
    return b;
  }
  // axis aligned box from min/max
  box(x0, y0, z0, x1, y1, z1, mat, opts = {}) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    this.boxT(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), new THREE.Matrix4().makeTranslation(cx, cy, cz), mat, opts);
  }
  // box of size sx,sy,sz transformed by matrix (centered at origin before transform)
  boxT(sx, sy, sz, matrix, mat, opts = {}) {
    const e = matrix.elements;
    const b = this._bucket(mat, e[12], e[14], opts);
    const s = opts.uvScale || mat.userData.uvScale || 4;
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    _m3.getNormalMatrix(matrix);
    const wc = [e[12], e[13], e[14]];
    for (let f = 0; f < 6; f++) {
      if (opts.skipFaces && opts.skipFaces.includes(f)) continue;
      const F = FACES[f];
      const hn = Math.abs(F.n[0]) * hx + Math.abs(F.n[1]) * hy + Math.abs(F.n[2]) * hz;
      const hu = Math.abs(F.u[0]) * hx + Math.abs(F.u[1]) * hy + Math.abs(F.u[2]) * hz;
      const hv = Math.abs(F.v[0]) * hx + Math.abs(F.v[1]) * hy + Math.abs(F.v[2]) * hz;
      const offU = (wc[0] * F.u[0] + wc[1] * F.u[1] + wc[2] * F.u[2]) / s;
      const offV = (wc[0] * F.v[0] + wc[1] * F.v[1] + wc[2] * F.v[2]) / s;
      _n.set(F.n[0], F.n[1], F.n[2]).applyMatrix3(_m3).normalize();
      const base = b.count;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        _v.set(F.n[0] * hn + F.u[0] * hu * su + F.v[0] * hv * sv,
               F.n[1] * hn + F.u[1] * hu * su + F.v[1] * hv * sv,
               F.n[2] * hn + F.u[2] * hu * su + F.v[2] * hv * sv).applyMatrix4(matrix);
        b.pos.push(_v.x, _v.y, _v.z);
        b.nor.push(_n.x, _n.y, _n.z);
        b.uv.push((hu * su) / s + offU, (hv * sv) / s + offV);
      }
      b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      b.count += 4;
    }
  }
  // append an arbitrary BufferGeometry
  geom(geometry, matrix, mat, opts = {}) {
    const e = matrix.elements;
    const b = this._bucket(mat, e[12], e[14], opts);
    const pos = geometry.attributes.position, nor = geometry.attributes.normal, uv = geometry.attributes.uv;
    const s = opts.uvScale || mat.userData.uvScale || 4;
    const rep = opts.uvRepeat || [1, 1];
    _m3.getNormalMatrix(matrix);
    const base = b.count;
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      b.pos.push(_v.x, _v.y, _v.z);
      _n.fromBufferAttribute(nor, i).applyMatrix3(_m3).normalize();
      b.nor.push(_n.x, _n.y, _n.z);
      if (opts.worldUV || !uv) {
        const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
        if (ay >= ax && ay >= az) b.uv.push(_v.x / s, _v.z / s);
        else if (ax >= az) b.uv.push(_v.z / s, _v.y / s);
        else b.uv.push(_v.x / s, _v.y / s);
      } else b.uv.push(uv.getX(i) * rep[0], uv.getY(i) * rep[1]);
    }
    if (geometry.index) { const ix = geometry.index; for (let i = 0; i < ix.count; i++) b.idx.push(base + ix.getX(i)); }
    else for (let i = 0; i < pos.count; i++) b.idx.push(base + i);
    b.count += pos.count;
  }
  build(parent, opts = {}) {
    const meshes = [];
    for (const b of this.buckets.values()) {
      if (!b.count) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setIndex(b.count > 65535 ? new THREE.Uint32BufferAttribute(b.idx, 1) : new THREE.Uint16BufferAttribute(b.idx, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, b.mat);
      const shadowy = opts.shadows !== false && !b.noShadow && !b.mat.userData.noShadow;
      m.castShadow = shadowy; m.receiveShadow = opts.shadows !== false && !b.mat.userData.noReceive;
      m.matrixAutoUpdate = false; m.updateMatrix();
      parent.add(m); meshes.push(m);
    }
    this.buckets.clear();
    return meshes;
  }
}
