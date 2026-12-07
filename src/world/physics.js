// Axis-aligned box collision world with a spatial hash, character movement (with step-up),
// ground probing and DDA raycasting. All level collision is expressed as AABBs.
const EPS = 1e-4;

export class Box {
  constructor(minX, minY, minZ, maxX, maxY, maxZ, opts = {}) {
    this.minX = Math.min(minX, maxX); this.maxX = Math.max(minX, maxX);
    this.minY = Math.min(minY, maxY); this.maxY = Math.max(minY, maxY);
    this.minZ = Math.min(minZ, maxZ); this.maxZ = Math.max(minZ, maxZ);
    this.active = opts.active !== false;
    this.nav = opts.nav !== false;          // contributes to nav heightfield
    this.hazard = opts.hazard || 0;          // damage per second when stood on
    this.tag = opts.tag || null;
    this.breakable = opts.breakable || null; // reference to breakable object
    this.blocksShots = opts.blocksShots !== false;
    this.playerOnly = !!opts.playerOnly;     // invisible barriers that only stop the player
    this._stamp = 0;
    this.id = -1;
  }
  containsXZ(x, z) { return x >= this.minX && x <= this.maxX && z >= this.minZ && z <= this.maxZ; }
}

export class Physics {
  constructor(cell = 8) {
    this.cell = cell;
    this.grid = new Map();
    this.boxes = [];
    this.dynamic = [];
    this.stamp = 1;
    this._tmp = [];
  }
  _key(ix, iz) { return (ix + 4096) * 8192 + (iz + 4096); }
  add(box) {
    box.id = this.boxes.length;
    this.boxes.push(box);
    const c = this.cell;
    const x0 = Math.floor(box.minX / c), x1 = Math.floor(box.maxX / c);
    const z0 = Math.floor(box.minZ / c), z1 = Math.floor(box.maxZ / c);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const k = this._key(ix, iz);
      let l = this.grid.get(k); if (!l) { l = []; this.grid.set(k, l); }
      l.push(box);
    }
    return box;
  }
  addDynamic(box) { box.id = -2; this.dynamic.push(box); return box; }
  removeDynamic(box) { const i = this.dynamic.indexOf(box); if (i >= 0) this.dynamic.splice(i, 1); }

  // iterate active boxes overlapping XZ rect
  query(minX, minZ, maxX, maxZ, fn) {
    const s = ++this.stamp, c = this.cell;
    const x0 = Math.floor(minX / c), x1 = Math.floor(maxX / c);
    const z0 = Math.floor(minZ / c), z1 = Math.floor(maxZ / c);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      const l = this.grid.get(this._key(ix, iz)); if (!l) continue;
      for (let i = 0; i < l.length; i++) {
        const b = l[i];
        if (b._stamp === s || !b.active) continue;
        b._stamp = s;
        if (b.maxX < minX || b.minX > maxX || b.maxZ < minZ || b.minZ > maxZ) continue;
        if (fn(b) === false) return;
      }
    }
    for (let i = 0; i < this.dynamic.length; i++) {
      const b = this.dynamic[i];
      if (!b.active || b.maxX < minX || b.minX > maxX || b.maxZ < minZ || b.minZ > maxZ) continue;
      if (fn(b) === false) return;
    }
  }

  // Move a character body {pos, vel, radius, height, stepHeight} through the world.
  moveCharacter(body, dt, isPlayer = false) {
    const v = body.vel;
    const speed = Math.hypot(v.x, v.y, v.z);
    const steps = Math.min(10, Math.max(1, Math.ceil((speed * dt) / (body.radius * 0.8))));
    const sdt = dt / steps;
    const wasGrounded = body.grounded;
    body.grounded = false; body.hitWall = false; body.hitCeiling = false; body.groundBox = null;
    body.stepped = 0;
    for (let s = 0; s < steps; s++) {
      this._moveAxis(body, 0, v.x * sdt, isPlayer);
      this._moveAxis(body, 2, v.z * sdt, isPlayer);
      this._moveY(body, v.y * sdt, isPlayer);
    }
    // stair descent snapping
    if (!body.grounded && wasGrounded && v.y <= 0.01 && !body.noSnap) {
      const g = this.probeGround(body, body.stepHeight + 0.05, isPlayer);
      if (g) { body.stepped += g.top - body.pos.y; body.pos.y = g.top; body.grounded = true; body.groundBox = g.box; v.y = 0; }
    }
  }

  _overlapsBody(b, px, py, pz, r, h, shrink = 0) {
    return !(px - r + shrink >= b.maxX || px + r - shrink <= b.minX ||
             pz - r + shrink >= b.maxZ || pz + r - shrink <= b.minZ ||
             py >= b.maxY - EPS || py + h <= b.minY + EPS);
  }

  _moveAxis(body, axis, d, isPlayer) {
    if (d === 0) return;
    const p = body.pos, r = body.radius, h = body.height;
    if (axis === 0) p.x += d; else p.z += d;
    let stepTop = -Infinity, pushed = false, limit = d > 0 ? Infinity : -Infinity;
    const oldY = p.y;
    this.query(p.x - r, p.z - r, p.x + r, p.z + r, (b) => {
      if (b.playerOnly && !isPlayer) return;
      if (!this._overlapsBody(b, p.x, p.y, p.z, r, h)) return;
      const rise = b.maxY - oldY;
      if (rise <= body.stepHeight && rise > 0) { if (b.maxY > stepTop) stepTop = b.maxY; return; }
      if (axis === 0) limit = d > 0 ? Math.min(limit, b.minX - r - EPS) : Math.max(limit, b.maxX + r + EPS);
      else limit = d > 0 ? Math.min(limit, b.minZ - r - EPS) : Math.max(limit, b.maxZ + r + EPS);
      pushed = true;
    });
    if (pushed) {
      if (axis === 0) p.x = limit; else p.z = limit;
      if (axis === 0) body.vel.x = 0; else body.vel.z = 0;
      body.hitWall = true;
      return;
    }
    if (stepTop > -Infinity) {
      // check headroom at the new height
      let free = true;
      this.query(p.x - r, p.z - r, p.x + r, p.z + r, (b) => {
        if (b.playerOnly && !isPlayer) return;
        if (this._overlapsBody(b, p.x, stepTop + 0.001, p.z, r, h)) { free = false; return false; }
      });
      if (free) { body.stepped += stepTop - p.y; p.y = stepTop; if (body.vel.y < 0) body.vel.y = 0; body.grounded = true; }
      else {
        if (axis === 0) p.x -= d; else p.z -= d;
        if (axis === 0) body.vel.x = 0; else body.vel.z = 0;
        body.hitWall = true;
      }
    }
  }

  _moveY(body, d, isPlayer) {
    const p = body.pos, r = body.radius, h = body.height;
    const oldY = p.y;
    p.y += d;
    const shrink = 0.01;
    if (d <= 0) {
      let top = -Infinity, gb = null;
      this.query(p.x - r, p.z - r, p.x + r, p.z + r, (b) => {
        if (b.playerOnly && !isPlayer) return;
        if (!this._overlapsBody(b, p.x, p.y, p.z, r, h, shrink)) return;
        if (b.maxY <= oldY + 0.02 && b.maxY > top) { top = b.maxY; gb = b; }
      });
      if (gb) { p.y = top; body.vel.y = 0; body.grounded = true; body.groundBox = gb; }
    } else {
      let bottom = Infinity;
      this.query(p.x - r, p.z - r, p.x + r, p.z + r, (b) => {
        if (b.playerOnly && !isPlayer) return;
        if (!this._overlapsBody(b, p.x, p.y, p.z, r, h, shrink)) return;
        if (b.minY >= oldY + h - 0.02 && b.minY < bottom) bottom = b.minY;
      });
      if (bottom < Infinity) { p.y = bottom - h - EPS; body.vel.y = 0; body.hitCeiling = true; }
    }
  }

  probeGround(body, maxDrop, isPlayer = false) {
    const p = body.pos, r = body.radius * 0.9;
    let top = -Infinity, gb = null;
    this.query(p.x - r, p.z - r, p.x + r, p.z + r, (b) => {
      if (b.playerOnly && !isPlayer) return;
      if (p.x - r >= b.maxX || p.x + r <= b.minX || p.z - r >= b.maxZ || p.z + r <= b.minZ) return;
      if (b.maxY <= p.y + 0.01 && b.maxY >= p.y - maxDrop && b.maxY > top) { top = b.maxY; gb = b; }
    });
    return gb ? { top, box: gb } : null;
  }

  // highest box top at (x,z) that is <= maxY
  groundAt(x, z, maxY = Infinity) {
    let top = -Infinity;
    this.query(x, z, x, z, (b) => {
      if (b.playerOnly) return;
      if (b.minX <= x && b.maxX >= x && b.minZ <= z && b.maxZ >= z && b.maxY <= maxY + 0.05 && b.maxY > top) top = b.maxY;
    });
    return top;
  }

  // lowest box bottom at (x,z) that is >= minY (Infinity if open sky)
  ceilingAt(x, z, minY) {
    let low = Infinity;
    this.query(x, z, x, z, (b) => {
      if (b.playerOnly || b.active === false) return;
      if (b.minX <= x && b.maxX >= x && b.minZ <= z && b.maxZ >= z && b.minY >= minY && b.minY < low) low = b.minY;
    });
    return low;
  }
  // true if a body of radius r and height h fits standing at (x,y,z)
  headroom(x, z, y, h = 2.2, r = 0.5) {
    let ok = true;
    this.query(x - r, z - r, x + r, z + r, (b) => {
      if (!ok || b.playerOnly || b.active === false) return;
      if (b.maxX > x - r && b.minX < x + r && b.maxZ > z - r && b.minZ < z + r && b.minY < y + h && b.maxY > y + 0.05) ok = false;
    });
    return ok;
  }

  // Raycast against boxes. dir must be normalized. Returns distance (Infinity if none); fills out.
  raycast(ox, oy, oz, dx, dy, dz, maxDist, out = null, filter = null) {
    const c = this.cell;
    let best = maxDist, bestBox = null, bnx = 0, bny = 0, bnz = 0;
    const s = ++this.stamp;
    const test = (b) => {
      if (!b.active || !b.blocksShots || b._stamp === s) return;
      b._stamp = s;
      if (filter && !filter(b)) return;
      // slab test
      let tmin = -Infinity, tmax = Infinity, nx = 0, ny = 0, nz = 0;
      if (Math.abs(dx) < 1e-9) { if (ox < b.minX || ox > b.maxX) return; }
      else {
        const inv = 1 / dx; let t1 = (b.minX - ox) * inv, t2 = (b.maxX - ox) * inv;
        let n = -1; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; n = 1; }
        if (t1 > tmin) { tmin = t1; nx = n; ny = 0; nz = 0; }
        if (t2 < tmax) tmax = t2;
      }
      if (Math.abs(dy) < 1e-9) { if (oy < b.minY || oy > b.maxY) return; }
      else {
        const inv = 1 / dy; let t1 = (b.minY - oy) * inv, t2 = (b.maxY - oy) * inv;
        let n = -1; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; n = 1; }
        if (t1 > tmin) { tmin = t1; nx = 0; ny = n; nz = 0; }
        if (t2 < tmax) tmax = t2;
      }
      if (Math.abs(dz) < 1e-9) { if (oz < b.minZ || oz > b.maxZ) return; }
      else {
        const inv = 1 / dz; let t1 = (b.minZ - oz) * inv, t2 = (b.maxZ - oz) * inv;
        let n = -1; if (t1 > t2) { const t = t1; t1 = t2; t2 = t; n = 1; }
        if (t1 > tmin) { tmin = t1; nx = 0; ny = 0; nz = n; }
        if (t2 < tmax) tmax = t2;
      }
      if (tmax < tmin || tmax < 0 || tmin < 0) return;
      if (tmin < best) { best = tmin; bestBox = b; bnx = nx; bny = ny; bnz = nz; }
    };
    // 2D DDA across grid cells
    let ix = Math.floor(ox / c), iz = Math.floor(oz / c);
    const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const tDeltaX = Math.abs(dx) > 1e-9 ? c / Math.abs(dx) : Infinity;
    const tDeltaZ = Math.abs(dz) > 1e-9 ? c / Math.abs(dz) : Infinity;
    let tMaxX = Math.abs(dx) > 1e-9 ? ((dx > 0 ? (ix + 1) * c - ox : ox - ix * c) / Math.abs(dx)) : Infinity;
    let tMaxZ = Math.abs(dz) > 1e-9 ? ((dz > 0 ? (iz + 1) * c - oz : oz - iz * c) / Math.abs(dz)) : Infinity;
    let t = 0, guard = 0;
    while (t <= best && guard++ < 512) {
      const l = this.grid.get(this._key(ix, iz));
      if (l) for (let i = 0; i < l.length; i++) test(l[i]);
      if (tMaxX < tMaxZ) { t = tMaxX; tMaxX += tDeltaX; ix += stepX; }
      else { t = tMaxZ; tMaxZ += tDeltaZ; iz += stepZ; }
    }
    for (let i = 0; i < this.dynamic.length; i++) test(this.dynamic[i]);
    if (out) {
      out.hit = bestBox !== null; out.dist = best; out.box = bestBox;
      out.nx = bnx; out.ny = bny; out.nz = bnz;
      out.x = ox + dx * best; out.y = oy + dy * best; out.z = oz + dz * best;
    }
    return bestBox ? best : Infinity;
  }

  lineOfSight(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const d = Math.hypot(dx, dy, dz);
    if (d < 1e-4) return true;
    return this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d) === Infinity;
  }
}
