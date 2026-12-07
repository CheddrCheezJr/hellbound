// Procedural, tileable textures generated on canvases at load time (color + normal maps).
import * as THREE from 'three';
import { mulberry32, clamp } from '../core/util.js';

class TileNoise {
  constructor(seed) {
    const r = mulberry32(seed);
    this.v = new Float32Array(256 * 256);
    for (let i = 0; i < this.v.length; i++) this.v[i] = r();
  }
  value(x, y, period) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const p = period | 0;
    const x0 = ((xi % p) + p) % p, x1 = (x0 + 1) % p, y0 = ((yi % p) + p) % p, y1 = (y0 + 1) % p;
    const v = this.v;
    const a = v[(y0 & 255) * 256 + (x0 & 255)], b = v[(y0 & 255) * 256 + (x1 & 255)];
    const c = v[(y1 & 255) * 256 + (x0 & 255)], d = v[(y1 & 255) * 256 + (x1 & 255)];
    const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  }
  // u,v in [0,1); base period in lattice cells
  fbm(u, v, period, oct = 5, gain = 0.5) {
    let s = 0, a = 0.5, f = 1, norm = 0;
    for (let o = 0; o < oct; o++) {
      s += a * this.value(u * period * f, v * period * f, period * f);
      norm += a; f *= 2; a *= gain;
    }
    return s / norm;
  }
}

// Tileable cellular noise returning F1 and F2 distances (normalized by cell size)
class Worley {
  constructor(seed, cells) {
    const r = mulberry32(seed);
    this.n = cells;
    this.px = new Float32Array(cells * cells); this.py = new Float32Array(cells * cells);
    this.id = new Float32Array(cells * cells);
    for (let i = 0; i < cells * cells; i++) { this.px[i] = r(); this.py[i] = r(); this.id[i] = r(); }
  }
  eval(u, v, out) {
    const n = this.n, x = u * n, y = v * n;
    const xi = Math.floor(x), yi = Math.floor(y);
    let f1 = 9, f2 = 9, id = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = xi + dx, cy = yi + dy;
      const wx = ((cx % n) + n) % n, wy = ((cy % n) + n) % n;
      const k = wy * n + wx;
      const fx = cx + this.px[k] - x, fy = cy + this.py[k] - y;
      const d = Math.sqrt(fx * fx + fy * fy);
      if (d < f1) { f2 = f1; f1 = d; id = this.id[k]; } else if (d < f2) f2 = d;
    }
    out.f1 = f1; out.f2 = f2; out.id = id;
    return out;
  }
}

function canvas(n) { const c = document.createElement('canvas'); c.width = c.height = n; return c; }

// Albedo lift: the generators were authored very dark (stone averaged ~50/255, far below real stone), which no
// amount of light could rescue. Lift brightness on a gamma curve applied to luminance, so dark surfaces gain the most,
// bright ones (bone, gold) barely move and every texture keeps its hue and saturation.
export const ALBEDO_GAMMA = 0.56;
const LIFT = new Float32Array(256);
for (let i = 1; i < 256; i++) LIFT[i] = (255 * Math.pow(i / 255, ALBEDO_GAMMA)) / i;

function finish(N, rgb, height, normalStrength, opts = {}) {
  const c = canvas(N), ctx = c.getContext('2d');
  const img = ctx.createImageData(N, N);
  const lift = !opts.raw;
  for (let i = 0, j = 0; i < N * N; i++, j += 4) {
    let r = clamp(rgb[i * 3], 0, 255), g = clamp(rgb[i * 3 + 1], 0, 255), b = clamp(rgb[i * 3 + 2], 0, 255);
    if (lift) { const k = LIFT[Math.round(0.299 * r + 0.587 * g + 0.114 * b)] || 1; r *= k; g *= k; b *= k; }
    img.data[j] = clamp(r, 0, 255); img.data[j + 1] = clamp(g, 0, 255);
    img.data[j + 2] = clamp(b, 0, 255); img.data[j + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  let normal = null;
  if (height) {
    const nc = canvas(N), nctx = nc.getContext('2d');
    const nimg = nctx.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const l = height[y * N + ((x - 1 + N) % N)], r = height[y * N + ((x + 1) % N)];
      const u = height[((y - 1 + N) % N) * N + x], d = height[((y + 1) % N) * N + x];
      let nx = (l - r) * normalStrength, ny = (u - d) * normalStrength, nz = 1;
      const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
      const j = (y * N + x) * 4;
      nimg.data[j] = (nx * 0.5 + 0.5) * 255; nimg.data[j + 1] = (-ny * 0.5 + 0.5) * 255;
      nimg.data[j + 2] = (nz * 0.5 + 0.5) * 255; nimg.data[j + 3] = 255;
    }
    nctx.putImageData(nimg, 0, 0);
    normal = new THREE.CanvasTexture(nc);
    normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
    normal.anisotropy = 8;
  }
  let emissive = null;
  if (opts.emissive) {
    const ec = canvas(N), ectx = ec.getContext('2d');
    const eimg = ectx.createImageData(N, N);
    const e = opts.emissive;
    for (let i = 0, j = 0; i < N * N; i++, j += 4) {
      eimg.data[j] = clamp(e[i * 3], 0, 255); eimg.data[j + 1] = clamp(e[i * 3 + 1], 0, 255);
      eimg.data[j + 2] = clamp(e[i * 3 + 2], 0, 255); eimg.data[j + 3] = 255;
    }
    ectx.putImageData(eimg, 0, 0);
    emissive = new THREE.CanvasTexture(ec);
    emissive.colorSpace = THREE.SRGBColorSpace;
    emissive.wrapS = emissive.wrapT = THREE.RepeatWrapping;
  }
  return { map, normal, emissive, canvas: c };
}

// Draw random-walk cracks into a float mask
function cracks(mask, N, rng, count, len, width = 1) {
  for (let c = 0; c < count; c++) {
    let x = rng() * N, y = rng() * N, a = rng() * Math.PI * 2;
    const L = len * (0.5 + rng());
    for (let s = 0; s < L; s++) {
      a += (rng() - 0.5) * 0.7;
      x += Math.cos(a); y += Math.sin(a);
      for (let oy = -width; oy <= width; oy++) for (let ox = -width; ox <= width; ox++) {
        const px = ((Math.round(x) + ox) % N + N) % N, py = ((Math.round(y) + oy) % N + N) % N;
        const f = 1 - (Math.abs(ox) + Math.abs(oy)) / (width * 2 + 1);
        mask[py * N + px] = Math.max(mask[py * N + px], f);
      }
      if (rng() < 0.02) a += (rng() - 0.5) * 2.5;
    }
  }
}

function stoneBlocks(N, seed, tint = [1, 1, 1], opts = {}) {
  const rng = mulberry32(seed), nz = new TileNoise(seed + 1);
  const rows = opts.rows || 8, rh = N / rows;
  const rgb = new Float32Array(N * N * 3), h = new Float32Array(N * N);
  const crack = new Float32Array(N * N);
  cracks(crack, N, rng, opts.cracks ?? 14, N * 0.25, 0);
  const emis = opts.glowCracks ? new Float32Array(N * N * 3) : null;
  if (opts.glowCracks) cracks(crack, N, rng, 10, N * 0.7, 1);
  // per row block layout
  const rowBlocks = [];
  for (let r = 0; r < rows; r++) {
    const edges = [0]; let x = 0;
    while (x < N) { const w = rh * (1.1 + rng() * 1.3); x += w; edges.push(Math.min(x, N)); }
    if (N - edges[edges.length - 2] < rh * 0.6 && edges.length > 2) edges.splice(edges.length - 2, 1);
    edges[edges.length - 1] = N;
    rowBlocks.push({ edges, shift: Math.floor(rng() * N), tones: edges.map(() => 0.75 + rng() * 0.45) });
  }
  const m = Math.max(2, N / 170);
  for (let y = 0; y < N; y++) {
    const r = Math.floor(y / rh), rb = rowBlocks[r], vy = y - r * rh;
    for (let x = 0; x < N; x++) {
      const sx = (x + rb.shift) % N;
      let bi = 0; while (rb.edges[bi + 1] <= sx) bi++;
      const bx0 = rb.edges[bi], bx1 = rb.edges[bi + 1];
      const e = Math.min(sx - bx0, bx1 - sx, vy, rh - vy);
      const u = x / N, v = y / N;
      const n = nz.fbm(u, v, 8, 5);
      const n2 = nz.fbm(u + 0.37, v + 0.71, 32, 3);
      const i = y * N + x;
      let tone = rb.tones[bi] * (0.7 + 0.6 * n) * (0.9 + 0.2 * n2);
      let hh;
      if (e < m) { tone *= 0.35; hh = 0.15 * n; }
      else { const bev = clamp((e - m) / (m * 3), 0, 1); hh = 0.45 + 0.35 * bev + 0.25 * n; tone *= 0.82 + 0.18 * bev; }
      // soot at bottom of blocks
      tone *= 0.82 + 0.18 * clamp(vy / rh * 1.5, 0, 1);
      const ck = crack[i];
      if (ck > 0) { tone *= 1 - 0.6 * ck; hh -= 0.3 * ck; }
      const base = opts.base || [62, 56, 52];
      rgb[i * 3] = base[0] * tone * tint[0]; rgb[i * 3 + 1] = base[1] * tone * tint[1]; rgb[i * 3 + 2] = base[2] * tone * tint[2];
      h[i] = hh;
      if (emis) { const g = ck > 0.3 ? ck : 0; emis[i * 3] = 255 * g; emis[i * 3 + 1] = 70 * g; emis[i * 3 + 2] = 20 * g; }
    }
  }
  return finish(N, rgb, h, opts.normal ?? 3.0, { emissive: emis });
}

function rock(N, seed, base = [44, 38, 36]) {
  const nz = new TileNoise(seed), wn = new Worley(seed + 3, 10), o = {};
  const rgb = new Float32Array(N * N * 3), h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = y * N + x;
    const n = nz.fbm(u, v, 6, 6);
    wn.eval(u, v, o);
    const edge = clamp((o.f2 - o.f1) * 6, 0, 1);
    const ridge = 1 - Math.abs(nz.fbm(u + 0.5, v + 0.2, 4, 4) * 2 - 1);
    let tone = 0.55 + 0.7 * n + 0.15 * ridge;
    tone *= 0.55 + 0.45 * edge;
    tone *= 0.85 + 0.3 * o.id;
    rgb[i * 3] = base[0] * tone; rgb[i * 3 + 1] = base[1] * tone; rgb[i * 3 + 2] = base[2] * tone;
    h[i] = n * 0.8 + edge * 0.5 + ridge * 0.3;
  }
  return finish(N, rgb, h, 4);
}

function ground(N, seed) {
  const nz = new TileNoise(seed), rng = mulberry32(seed), wn = new Worley(seed + 9, 24), o = {};
  const rgb = new Float32Array(N * N * 3), h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = y * N + x;
    const n = nz.fbm(u, v, 5, 6), n2 = nz.fbm(u, v, 40, 2);
    wn.eval(u, v, o);
    const peb = clamp(1 - o.f1 * 2.6, 0, 1);
    let tone = 0.5 + 0.6 * n + 0.2 * n2 + 0.25 * peb;
    const r = 52 * tone + 6 * (1 - n), g = 42 * tone, b = 38 * tone;
    rgb[i * 3] = r; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = b;
    h[i] = n + peb * 0.6 + n2 * 0.2;
  }
  // ash specks
  for (let k = 0; k < N * 6; k++) {
    const i = Math.floor(rng() * N * N), t = 0.4 + rng() * 0.5;
    rgb[i * 3] += 40 * t; rgb[i * 3 + 1] += 34 * t; rgb[i * 3 + 2] += 30 * t;
  }
  return finish(N, rgb, h, 3);
}

function metal(N, seed) {
  const nz = new TileNoise(seed);
  const rgb = new Float32Array(N * N * 3), h = new Float32Array(N * N);
  const grid = N / 4;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = y * N + x;
    const streak = nz.fbm(u * 0.3, v * 6, 16, 3);
    const rust = clamp((nz.fbm(u, v, 4, 5) - 0.52) * 5, 0, 1);
    let tone = 0.7 + 0.35 * streak;
    let r = 46 * tone, g = 43 * tone, b = 42 * tone;
    r = r * (1 - rust) + 92 * rust * (0.7 + 0.4 * streak); g = g * (1 - rust) + 44 * rust; b = b * (1 - rust) + 24 * rust;
    // plate seams + rivets
    const gx = x % grid, gy = y % grid;
    let hh = 0.5 + 0.1 * streak - rust * 0.15;
    if (gx < 2 || gy < 2) { r *= 0.4; g *= 0.4; b *= 0.4; hh = 0.1; }
    const rx = gx - grid * 0.12, ry = gy - grid * 0.12;
    for (const [cx, cy] of [[grid * 0.12, grid * 0.12], [grid * 0.88, grid * 0.12], [grid * 0.12, grid * 0.88], [grid * 0.88, grid * 0.88]]) {
      const d = Math.hypot(gx - cx, gy - cy);
      if (d < N / 90) { hh = 0.9 - d / (N / 90) * 0.3; r *= 1.3; g *= 1.3; b *= 1.3; }
    }
    void rx; void ry;
    rgb[i * 3] = r; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = b; h[i] = hh;
  }
  return finish(N, rgb, h, 3);
}

function wood(N, seed) {
  const nz = new TileNoise(seed), rng = mulberry32(seed);
  const rgb = new Float32Array(N * N * 3), h = new Float32Array(N * N);
  const planks = 6, pw = N / planks;
  const tones = Array.from({ length: planks }, () => 0.7 + rng() * 0.5);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = y * N + x;
    const p = Math.floor(x / pw);
    const grain = Math.sin((u * 40 + nz.fbm(u, v, 4, 4) * 6) * Math.PI) * 0.5 + 0.5;
    const char = clamp((nz.fbm(u, v, 3, 5) - 0.45) * 3, 0, 1);
    let tone = tones[p] * (0.65 + 0.35 * grain);
    const edge = Math.min(x % pw, pw - (x % pw));
    let hh = 0.5 + 0.2 * grain;
    if (edge < 2) { tone *= 0.3; hh = 0; }
    const r = 70 * tone * (1 - char * 0.75), g = 46 * tone * (1 - char * 0.8), b = 30 * tone * (1 - char * 0.8);
    rgb[i * 3] = r; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = b; h[i] = hh;
  }
  return finish(N, rgb, h, 2);
}

function lava(N, seed) {
  const nz = new TileNoise(seed), wn = new Worley(seed + 5, 7), o = {};
  const rgb = new Float32Array(N * N * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = y * N + x;
    const n = nz.fbm(u, v, 5, 5);
    const wu = u + (nz.fbm(u, v, 3, 3) - 0.5) * 0.08, wv = v + (nz.fbm(u + 0.3, v, 3, 3) - 0.5) * 0.08;
    wn.eval(((wu % 1) + 1) % 1, ((wv % 1) + 1) % 1, o);
    const crack = clamp(1 - (o.f2 - o.f1) * 5.5, 0, 1);
    const heat = Math.pow(crack, 2.2) * (0.6 + 0.6 * n);
    const crust = 0.12 + 0.12 * n;
    const r = 255 * clamp(crust * 0.6 + heat * 1.3, 0, 1);
    const g = 255 * clamp(crust * 0.25 + heat * heat * 0.75, 0, 1);
    const b = 255 * clamp(crust * 0.15 + Math.pow(heat, 4) * 0.35, 0, 1);
    rgb[i * 3] = r; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = b;
  }
  return finish(N, rgb, null, 0, { raw: true }); // lava is its own emissive map: keep it as authored
}

function tiles(N, seed) {
  const nz = new TileNoise(seed), rng = mulberry32(seed);
  const rgb = new Float32Array(N * N * 3), h = new Float32Array(N * N);
  const T = 4, ts = N / T;
  const crack = new Float32Array(N * N); cracks(crack, N, rng, 10, N * 0.2, 0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = y * N + x;
    const tx = Math.floor(x / ts), ty = Math.floor(y / ts);
    const lx = x % ts, ly = y % ts;
    const e = Math.min(lx, ts - lx, ly, ts - ly);
    const dark = (tx + ty) % 2 === 0;
    const n = nz.fbm(u, v, 6, 5);
    const vein = Math.pow(1 - Math.abs(Math.sin((u * 3 + v * 2 + nz.fbm(u, v, 3, 5) * 3) * Math.PI)), 8);
    let r, g, b;
    if (dark) { const t = 0.6 + 0.5 * n; r = 30 * t; g = 28 * t; b = 28 * t; }
    else { const t = 0.6 + 0.4 * n; r = 82 * t + 50 * vein; g = 18 * t + 20 * vein; b = 16 * t + 14 * vein; }
    let hh = 0.6 + 0.1 * n;
    if (e < 3) { r *= 0.25; g *= 0.25; b *= 0.25; hh = 0.1; }
    const ck = crack[i]; if (ck) { r *= 1 - ck * 0.7; g *= 1 - ck * 0.7; b *= 1 - ck * 0.7; hh -= ck * 0.3; }
    const wear = nz.fbm(u + 0.2, v + 0.6, 2, 3);
    r *= 0.8 + wear * 0.4; g *= 0.8 + wear * 0.4; b *= 0.8 + wear * 0.4;
    rgb[i * 3] = r; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = b; h[i] = hh;
  }
  return finish(N, rgb, h, 2.5);
}

function skin(N, seed, base = [92, 74, 66]) {
  const nz = new TileNoise(seed), wn = new Worley(seed + 2, 9), o = {};
  const rgb = new Float32Array(N * N * 3), h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = y * N + x;
    const n = nz.fbm(u, v, 6, 5);
    wn.eval(u, v, o);
    const vein = clamp(1 - (o.f2 - o.f1) * 14, 0, 1);
    const blot = clamp((nz.fbm(u, v, 3, 4) - 0.5) * 4, 0, 1);
    const t = 0.65 + 0.55 * n;
    let r = base[0] * t, g = base[1] * t, b = base[2] * t;
    r = r * (1 - blot * 0.5) + 30 * blot; g *= 1 - blot * 0.6; b *= 1 - blot * 0.6;
    r = r * (1 - vein * 0.5) + 120 * vein * 0.5; g *= 1 - vein * 0.6; b *= 1 - vein * 0.6;
    rgb[i * 3] = r; rgb[i * 3 + 1] = g; rgb[i * 3 + 2] = b;
    h[i] = n * 0.6 - vein * 0.25 + blot * 0.1;
  }
  return finish(N, rgb, h, 3);
}

function plain(N, seed, base, var_ = 0.3, freq = 6, normal = 1.5) {
  const nz = new TileNoise(seed);
  const rgb = new Float32Array(N * N * 3), h = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = y * N + x;
    const n = nz.fbm(u, v, freq, 5);
    const t = 1 - var_ + var_ * 2 * n;
    rgb[i * 3] = base[0] * t; rgb[i * 3 + 1] = base[1] * t; rgb[i * 3 + 2] = base[2] * t; h[i] = n;
  }
  return finish(N, rgb, h, normal);
}

function cloth(N, seed) {
  const nz = new TileNoise(seed);
  const c = canvas(N), ctx = c.getContext('2d');
  ctx.fillStyle = '#4a0a0a'; ctx.fillRect(0, 0, N, N);
  const img = ctx.getImageData(0, 0, N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const j = (y * N + x) * 4, n = nz.fbm(x / N, y / N, 8, 4);
    const weave = ((x + y) % 3 === 0) ? 0.88 : 1;
    const t = (0.6 + 0.6 * n) * weave;
    img.data[j] *= t; img.data[j + 1] *= t; img.data[j + 2] *= t;
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = '#8c6a32'; ctx.lineWidth = N * 0.03;
  ctx.strokeRect(N * 0.06, N * 0.04, N * 0.88, N * 0.92);
  ctx.lineWidth = N * 0.012;
  ctx.strokeRect(N * 0.1, N * 0.08, N * 0.8, N * 0.84);
  // sigil: inverted crown-eye
  ctx.save(); ctx.translate(N / 2, N * 0.45); ctx.strokeStyle = '#a5803f'; ctx.fillStyle = '#a5803f';
  ctx.lineWidth = N * 0.018;
  ctx.beginPath(); ctx.arc(0, 0, N * 0.2, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-N * 0.17, -N * 0.1); ctx.lineTo(N * 0.17, -N * 0.1); ctx.lineTo(0, N * 0.2); ctx.closePath(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -N * 0.02, N * 0.07, N * 0.035, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(0, N * 0.2); ctx.lineTo(0, N * 0.38); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-N * 0.08, N * 0.3); ctx.lineTo(N * 0.08, N * 0.3); ctx.stroke();
  ctx.restore();
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return { map };
}

function runes(N, seed, color = '#ff5a1a', bg = '#000000') {
  const rng = mulberry32(seed);
  const c = canvas(N), ctx = c.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, N, N);
  ctx.strokeStyle = color; ctx.lineCap = 'round'; ctx.shadowColor = color; ctx.shadowBlur = N / 40;
  const cols = 6, rows = 6, cw = N / cols, chh = N / rows;
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const cx = q * cw + cw / 2, cy = r * chh + chh / 2;
    ctx.lineWidth = N / 110;
    ctx.beginPath();
    const strokes = 2 + Math.floor(rng() * 3);
    for (let s = 0; s < strokes; s++) {
      const a = [(rng() - 0.5) * cw * 0.6, (rng() - 0.5) * chh * 0.7];
      const b = [(rng() - 0.5) * cw * 0.6, (rng() - 0.5) * chh * 0.7];
      ctx.moveTo(cx + a[0], cy + a[1]); ctx.lineTo(cx + b[0], cy + b[1]);
    }
    if (rng() < 0.4) { ctx.moveTo(cx + cw * 0.15, cy); ctx.arc(cx, cy, cw * 0.15, 0, Math.PI * 2); }
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return { map };
}

export function spriteTexture(kind = 'soft') {
  const N = 64, c = canvas(N), ctx = c.getContext('2d');
  if (kind === 'soft') {
    const g = ctx.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, N, N);
  } else if (kind === 'smoke') {
    const nz = new TileNoise(77);
    const img = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.hypot(x - N / 2, y - N / 2) / (N / 2);
      const n = nz.fbm(x / N, y / N, 4, 4);
      const a = clamp((1 - d) * 1.6 * (0.4 + n), 0, 1);
      const j = (y * N + x) * 4;
      img.data[j] = img.data[j + 1] = img.data[j + 2] = 255; img.data[j + 3] = a * 255;
    }
    ctx.putImageData(img, 0, 0);
  } else if (kind === 'blood') {
    const rng = mulberry32(5);
    ctx.fillStyle = 'rgba(0,0,0,0)'; ctx.fillRect(0, 0, N, N);
    for (let i = 0; i < 26; i++) {
      const a = rng() * Math.PI * 2, d = rng() * N * 0.32, r = N * (0.04 + rng() * 0.13) * (1 - d / (N * 0.5));
      ctx.fillStyle = `rgba(255,255,255,${0.7 + rng() * 0.3})`;
      ctx.beginPath(); ctx.arc(N / 2 + Math.cos(a) * d, N / 2 + Math.sin(a) * d, Math.max(1, r), 0, Math.PI * 2); ctx.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  return t;
}

export async function generateTextures(onProgress) {
  const steps = [
    ['stone', () => stoneBlocks(512, 11)],
    ['stoneDark', () => stoneBlocks(512, 23, [0.8, 0.78, 0.8], { rows: 6, base: [48, 44, 44] })],
    ['cracked', () => stoneBlocks(512, 11, [1, 1, 1], { glowCracks: true, cracks: 30 })],
    ['rock', () => rock(512, 31)],
    ['ground', () => ground(512, 41)],
    ['metal', () => metal(256, 51)],
    ['wood', () => wood(256, 61)],
    ['lava', () => lava(512, 71)],
    ['tiles', () => tiles(512, 81)],
    ['skin', () => skin(256, 91)],
    ['skinPale', () => skin(256, 93, [120, 108, 98])],
    ['hide', () => skin(256, 95, [70, 52, 46])],
    ['bone', () => plain(256, 101, [168, 152, 128], 0.25, 8, 2)],
    ['gold', () => plain(256, 111, [150, 112, 58], 0.3, 10, 1)],
    ['cloth', () => cloth(256, 121)],
    ['fabric', () => plain(256, 131, [36, 26, 26], 0.35, 14, 2)],
    ['runes', () => runes(256, 141)],
    ['statue', () => plain(512, 151, [52, 48, 50], 0.35, 5, 3)],
  ];
  const out = {};
  for (let i = 0; i < steps.length; i++) {
    out[steps[i][0]] = steps[i][1]();
    if (onProgress) onProgress((i + 1) / steps.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  return out;
}
