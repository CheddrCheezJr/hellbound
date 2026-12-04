// 2.5D navigation heightfield + A* pathfinding for ground enemies.
const STEP = 0.65;

class Heap {
  constructor(cap) { this.items = new Int32Array(cap); this.keys = new Float32Array(cap); this.n = 0; }
  clear() { this.n = 0; }
  push(item, key) {
    let i = this.n++;
    if (i >= this.items.length) { this.n--; return; }
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p] <= key) break;
      this.items[i] = this.items[p]; this.keys[i] = this.keys[p]; i = p;
    }
    this.items[i] = item; this.keys[i] = key;
  }
  pop() {
    const top = this.items[0];
    const lastI = this.items[--this.n], lastK = this.keys[this.n];
    let i = 0;
    while (true) {
      let c = 2 * i + 1; if (c >= this.n) break;
      if (c + 1 < this.n && this.keys[c + 1] < this.keys[c]) c++;
      if (this.keys[c] >= lastK) break;
      this.items[i] = this.items[c]; this.keys[i] = this.keys[c]; i = c;
    }
    this.items[i] = lastI; this.keys[i] = lastK;
    return top;
  }
}

export class NavGrid {
  constructor(physics, minX, minZ, maxX, maxZ, cell = 1) {
    this.physics = physics;
    this.cell = cell;
    this.minX = Math.floor(minX); this.minZ = Math.floor(minZ);
    this.w = Math.ceil((maxX - this.minX) / cell) + 1;
    this.h = Math.ceil((maxZ - this.minZ) / cell) + 1;
    const n = this.w * this.h;
    this.height = new Float32Array(n);
    this.hazard = new Uint8Array(n);
    this.rise = new Float32Array(n);
    this.g = new Float32Array(n);
    this.came = new Int32Array(n);
    this.stampArr = new Uint32Array(n);
    this.closed = new Uint32Array(n);
    this.stamp = 1;
    this.heap = new Heap(n);
  }
  build() { this.rebuildRect(this.minX, this.minZ, this.minX + this.w * this.cell, this.minZ + this.h * this.cell); }
  rebuildRect(x0, z0, x1, z1) {
    const c = this.cell;
    const i0 = Math.max(0, Math.floor((x0 - this.minX) / c) - 1), i1 = Math.min(this.w - 1, Math.ceil((x1 - this.minX) / c) + 1);
    const j0 = Math.max(0, Math.floor((z0 - this.minZ) / c) - 1), j1 = Math.min(this.h - 1, Math.ceil((z1 - this.minZ) / c) + 1);
    const r = c * 0.3;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = this.minX + (i + 0.5) * c, z = this.minZ + (j + 0.5) * c;
      let top = -1000, hz = 0;
      this.physics.query(x - r, z - r, x + r, z + r, (b) => {
        if (!b.nav || b.playerOnly) return;
        if (b.maxY > top) { top = b.maxY; hz = b.hazard > 0 ? 1 : 0; }
      });
      const k = j * this.w + i;
      this.height[k] = top; this.hazard[k] = hz;
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * this.w + i, hh = this.height[k];
      let mx = -1000;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= this.w || jj >= this.h) continue;
        mx = Math.max(mx, this.height[jj * this.w + ii]);
      }
      this.rise[k] = mx - hh;
    }
  }
  cellOf(x, z) {
    const i = Math.floor((x - this.minX) / this.cell), j = Math.floor((z - this.minZ) / this.cell);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return -1;
    return j * this.w + i;
  }
  heightAt(x, z) { const k = this.cellOf(x, z); return k < 0 ? -1000 : this.height[k]; }
  walkableCell(k, big) {
    if (k < 0) return false;
    if (this.hazard[k] || this.height[k] < -50) return false;
    if (big && this.rise[k] > STEP) return false;
    return true;
  }
  canStep(a, b, big) {
    if (!this.walkableCell(b, big)) return false;
    return this.height[b] - this.height[a] <= STEP;
  }
  // walk along a line at half-cell resolution, verifying traversal constraints
  lineWalkable(ax, az, bx, bz, big = false) {
    const dx = bx - ax, dz = bz - az;
    const d = Math.hypot(dx, dz);
    const n = Math.ceil(d / (this.cell * 0.5));
    let prev = this.cellOf(ax, az);
    if (prev < 0) return false;
    for (let s = 1; s <= n; s++) {
      const t = s / n;
      const k = this.cellOf(ax + dx * t, az + dz * t);
      if (k !== prev) {
        if (!this.canStep(prev, k, big)) return false;
        prev = k;
      }
    }
    return true;
  }
  nearestWalkable(x, z, big = false, maxR = 6) {
    const k0 = this.cellOf(x, z);
    if (this.walkableCell(k0, big)) return k0;
    const i0 = Math.floor((x - this.minX) / this.cell), j0 = Math.floor((z - this.minZ) / this.cell);
    for (let r = 1; r <= maxR; r++) {
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.abs(di) !== r && Math.abs(dj) !== r) continue;
        const i = i0 + di, j = j0 + dj;
        if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
        const k = j * this.w + i;
        if (this.walkableCell(k, big)) return k;
      }
    }
    return -1;
  }
  cellCenter(k, out) {
    const i = k % this.w, j = (k / this.w) | 0;
    out.x = this.minX + (i + 0.5) * this.cell; out.z = this.minZ + (j + 0.5) * this.cell; out.y = this.height[k];
    return out;
  }
  // A* from world point to world point. Returns array of {x,y,z} waypoints (smoothed) or null.
  findPath(sx, sz, tx, tz, big = false, maxNodes = 6000) {
    let start = this.cellOf(sx, sz);
    if (!this.walkableCell(start, false)) start = this.nearestWalkable(sx, sz, false, 3);
    let goal = this.nearestWalkable(tx, tz, big, 6);
    if (start < 0 || goal < 0) return null;
    const st = ++this.stamp;
    const w = this.w;
    const gi = goal % w, gj = (goal / w) | 0;
    const heur = (k) => { const i = k % w, j = (k / w) | 0; const dx = Math.abs(i - gi), dz = Math.abs(j - gj); return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz); };
    const heap = this.heap; heap.clear();
    this.g[start] = 0; this.stampArr[start] = st; this.came[start] = -1;
    heap.push(start, heur(start));
    let best = start, bestH = heur(start), expanded = 0;
    const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
    while (heap.n > 0 && expanded < maxNodes) {
      const cur = heap.pop();
      if (this.closed[cur] === st) continue;
      this.closed[cur] = st;
      expanded++;
      if (cur === goal) { best = cur; break; }
      const hc = heur(cur);
      if (hc < bestH) { bestH = hc; best = cur; }
      const ci = cur % w, cj = (cur / w) | 0;
      for (let n = 0; n < 8; n++) {
        const ni = ci + NB[n][0], nj = cj + NB[n][1];
        if (ni < 0 || nj < 0 || ni >= w || nj >= this.h) continue;
        const nk = nj * w + ni;
        if (this.closed[nk] === st) continue;
        if (!this.canStep(cur, nk, big)) continue;
        if (n >= 4) { // no corner cutting
          if (!this.canStep(cur, cj * w + ni, big) || !this.canStep(cur, nj * w + ci, big)) continue;
        }
        const ng = this.g[cur] + NB[n][2] + (this.height[nk] > this.height[cur] + 0.05 ? 0.3 : 0);
        if (this.stampArr[nk] !== st || ng < this.g[nk]) {
          this.stampArr[nk] = st; this.g[nk] = ng; this.came[nk] = cur;
          heap.push(nk, ng + heur(nk) * 1.05);
        }
      }
    }
    // reconstruct
    const cells = [];
    let k = best, guard = 0;
    while (k !== -1 && guard++ < 20000) { cells.push(k); if (k === start) break; k = this.came[k]; }
    cells.reverse();
    const pts = cells.map((c) => this.cellCenter(c, { x: 0, y: 0, z: 0 }));
    if (best === goal && pts.length) { pts[pts.length - 1] = { x: tx, y: this.height[goal], z: tz }; }
    // string pulling
    const out = [];
    let ax = sx, az = sz, idx = 0;
    while (idx < pts.length) {
      let far = idx;
      for (let j = pts.length - 1; j > idx; j--) {
        if (this.lineWalkable(ax, az, pts[j].x, pts[j].z, big)) { far = j; break; }
      }
      out.push(pts[far]);
      ax = pts[far].x; az = pts[far].z;
      idx = far + 1;
      if (out.length > 64) break;
    }
    out.reached = best === goal;
    return out;
  }
}
