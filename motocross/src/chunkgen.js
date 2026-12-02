// Terrain-Chunk-Erzeugung (läuft im Worker, notfalls im Hauptthread): Höhen, Normalen, Splat-Gewichte, Vegetation, Kollider
import { sampleHeight, sampleSurface, regionAt, pathClearance, W, groundHeight } from './world.js';
import { initWorld } from './worldgen.js';
import { SURF, SURF_TINT, NSURF } from './surfaces.js';
import { noise2, hash2, smoothstep, clamp } from './util.js';

export const LEVELS = [
  { size: 64, segs: 96 }, { size: 128, segs: 64 }, { size: 256, segs: 64 }, { size: 512, segs: 64 },
];
export const VEG = ['pine', 'spruce', 'oak', 'birch', 'palm', 'cactus', 'dead', 'bush', 'rock', 'grass', 'reed', 'dry', 'boulder', 'flowerY', 'flowerW', 'flowerP', 'stick', 'pebble', 'fern', 'stump', 'log'];
// Bodendetails je Region (Wahrscheinlichkeit je 2,2-m-Zelle): Blumen, Farne, Äste, Kiesel, Baumstümpfe, Totholz
const DETAIL = [{ flowerY: 0.1, flowerW: 0.08, flowerP: 0.06, stick: 0.012, pebble: 0.02 }, { fern: 0.16, stick: 0.05, stump: 0.012, pebble: 0.02, log: 0.006 }, { pebble: 0.01, stick: 0.006 }, { pebble: 0.05, stick: 0.006 }, { pebble: 0.04 }, { pebble: 0.08 }, { flowerW: 0.03, pebble: 0.04, stick: 0.01 }, { flowerP: 0.05, fern: 0.08, stick: 0.03, stump: 0.006, log: 0.008 }, { pebble: 0.06, stick: 0.004 }, { flowerY: 0.04, pebble: 0.01 }];
const V = Object.fromEntries(VEG.map((k, i) => [k, i]));
// [Typ, Wahrscheinlichkeit je 6-m-Zelle, Waldmaske? (1 = nur in Waldflecken)]
const TREES = [
  [[V.oak, 0.05, 0], [V.birch, 0.025, 0], [V.bush, 0.07, 0]],
  [[V.pine, 0.62, 1], [V.birch, 0.03, 0], [V.bush, 0.14, 0]],
  [[V.dry, 0.045, 0], [V.dead, 0.006, 0]],
  [[V.cactus, 0.03, 0], [V.dry, 0.07, 0], [V.dead, 0.01, 0]],
  [[V.spruce, 0.34, 1], [V.pine, 0.12, 1], [V.bush, 0.03, 0]],
  [[V.dead, 0.012, 0], [V.dry, 0.035, 0]],
  [[V.palm, 0.05, 0], [V.bush, 0.06, 0]],
  [[V.reed, 0.34, 2], [V.birch, 0.05, 0], [V.dead, 0.03, 0], [V.bush, 0.08, 0]],
  [[V.dead, 0.02, 0], [V.dry, 0.012, 0]],
  [[V.oak, 0.035, 0], [V.bush, 0.07, 0]],
];
const ROCKS = [0.05, 0.05, 0.03, 0.09, 0.09, 0.14, 0.04, 0.03, 0.12, 0.02]; // je 9-m-Zelle
const GRASS = [0.5, 0.18, 0.0, 0.0, 0.12, 0.0, 0.18, 0.45, 0.0, 0.3];

let inited = false;
export function ensureWorld() { if (!inited) { initWorld(); inited = true; } }

const idxCache = [];
export function chunkIndex(level) {
  if (idxCache[level]) return idxCache[level];
  const { segs } = LEVELS[level]; const n = segs + 1; const idx = [];
  for (let j = 0; j < segs; j++) for (let i = 0; i < segs; i++) {
    const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d);
  }
  // Schürzen (beide Windungen)
  const base = n * n; const edges = [];
  const south = [], north = [], west = [], east = [];
  for (let i = 0; i < n; i++) { south.push(i); north.push((n - 1) * n + i); west.push(i * n); east.push(i * n + n - 1); }
  let off = 0;
  for (const e of [south, north, west, east]) {
    for (let k = 0; k < n - 1; k++) {
      const a = e[k], b = e[k + 1], sa = base + off + k, sb = base + off + k + 1;
      idx.push(a, b, sa, b, sb, sa, a, sa, b, b, sa, sb);
    }
    off += n;
  }
  const arr = new Uint16Array(idx); idxCache[level] = arr; return arr;
}

const out = new Float32Array(NSURF);
export function buildChunk(level, cx, cz) {
  ensureWorld();
  const { size, segs } = LEVELS[level]; const step = size / segs; const n = segs + 1; const x0 = cx * size, z0 = cz * size;
  const np = n + 2; const hp = new Float32Array(np * np);
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) hp[(j + 1) * np + i + 1] = sampleHeight(x0 + i * step, z0 + j * step);
  const nv = n * n + 4 * n;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), s0 = new Uint8Array(nv * 4), s1 = new Uint8Array(nv * 4), col = new Uint8Array(nv * 3);
  const skirt = 2 + size * 0.05 + level * 1.5;
  const lw = new Float32Array(8); let minY = 1e9, maxY = -1e9;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const v = j * n + i, hh = hp[(j + 1) * np + i + 1];
    const hx = (hp[(j + 1) * np + i + 2] - hp[(j + 1) * np + i]) / (2 * step), hz = (hp[(j + 2) * np + i + 1] - hp[j * np + i + 1]) / (2 * step);
    const il = 1 / Math.sqrt(hx * hx + 1 + hz * hz);
    const lower = level * 0.45; // gröbere Ebenen leicht absenken (verdeckt Überlappungen)
    pos[v * 3] = i * step; pos[v * 3 + 1] = hh - lower; pos[v * 3 + 2] = j * step; nor[v * 3] = -hx * il; nor[v * 3 + 1] = il; nor[v * 3 + 2] = -hz * il;
    if (hh < minY) minY = hh; if (hh > maxY) maxY = hh;
    const wx = x0 + i * step, wz = z0 + j * step; const slope = Math.sqrt(hx * hx + hz * hz);
    sampleSurface(wx, wz, hh, slope, out);
    lw.fill(0); let r = 0, g = 0, b = 0;
    for (let k = 0; k < NSURF; k++) { const w = out[k]; if (w <= 0) continue; lw[SURF[k].layer] += w; const t = SURF_TINT[k]; r += w * t[0]; g += w * t[1]; b += w * t[2]; }
    const vv = 1 + 0.14 * noise2(wx / 23 + 3, wz / 23);
    s0[v * 4] = lw[0] * 255 + 0.5; s0[v * 4 + 1] = lw[1] * 255 + 0.5; s0[v * 4 + 2] = lw[2] * 255 + 0.5; s0[v * 4 + 3] = lw[3] * 255 + 0.5;
    s1[v * 4] = lw[4] * 255 + 0.5; s1[v * 4 + 1] = lw[5] * 255 + 0.5; s1[v * 4 + 2] = lw[6] * 255 + 0.5; s1[v * 4 + 3] = 0;
    col[v * 3] = clamp(r * vv, 0, 1.2) * 212; col[v * 3 + 1] = clamp(g * vv, 0, 1.2) * 212; col[v * 3 + 2] = clamp(b * vv, 0, 1.2) * 212;
  }
  // Schürzen
  const base = n * n; const border = [];
  for (let i = 0; i < n; i++) border.push(i); for (let i = 0; i < n; i++) border.push((n - 1) * n + i); for (let j = 0; j < n; j++) border.push(j * n); for (let j = 0; j < n; j++) border.push(j * n + n - 1);
  for (let k = 0; k < border.length; k++) {
    const b = border[k], sv = base + k;
    pos[sv * 3] = pos[b * 3]; pos[sv * 3 + 1] = pos[b * 3 + 1] - skirt; pos[sv * 3 + 2] = pos[b * 3 + 2];
    nor[sv * 3] = nor[b * 3]; nor[sv * 3 + 1] = nor[b * 3 + 1]; nor[sv * 3 + 2] = nor[b * 3 + 2];
    for (let q = 0; q < 4; q++) { s0[sv * 4 + q] = s0[b * 4 + q]; s1[sv * 4 + q] = s1[b * 4 + q]; } for (let q = 0; q < 3; q++) col[sv * 3 + q] = col[b * 3 + q];
  }
  const res = { level, cx, cz, pos, nor, s0, s1, col, minY: minY - skirt, maxY, veg: null, coll: null };
  if (level <= 2) vegetate(res, level, x0, z0, size);
  return res;
}

// ------------------------------------------------------------------ Vegetation
function vegetate(res, level, x0, z0, size) {
  const lists = []; for (let i = 0; i < VEG.length; i++) lists.push([]);
  const coll = [];
  const stride = level === 2 ? 3 : 1; const cell = 6 * stride;
  const i0 = Math.floor(x0 / cell), i1 = Math.ceil((x0 + size) / cell), j0 = Math.floor(z0 / cell), j1 = Math.ceil((z0 + size) / cell);
  const add = (t, x, z, y, sc, yaw) => { lists[t].push(x - x0, y, z - z0, sc, yaw); };
  for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
    const px = (i + hash2(i, j, 11)) * cell, pz = (j + hash2(i, j, 12)) * cell;
    if (px < x0 || px >= x0 + size || pz < z0 || pz >= z0 + size) continue;
    const reg = regionAt(px, pz); const tab = TREES[reg];
    const r = hash2(i, j, 13);
    // Kandidat bestimmen (erst billig filtern)
    let acc = 0, pick = -1, pr = 1;
    const forest = smoothstep(-0.28, 0.32, noise2(px / 230 + reg * 7, pz / 230)) ;
    for (let k = 0; k < tab.length; k++) {
      const [t, p0, fm] = tab[k]; let p = p0 * (level === 2 ? stride * stride * 0.6 : 1);
      if (fm === 1) p *= forest * forest; else if (fm === 2) p *= smoothstep(0.0, 0.5, noise2(px / 120 - 3, pz / 120));
      if (r >= acc && r < acc + p) { pick = t; pr = (r - acc) / p; break; } acc += p;
    }
    if (pick < 0) continue;
    const h = sampleHeight(px, pz); if (h < (pick === V.reed ? -0.4 : 0.8)) continue;
    const sl = Math.abs(sampleHeight(px + 1.5, pz) - h) / 1.5 + Math.abs(sampleHeight(px, pz + 1.5) - h) / 1.5;
    if (sl > 1.0) continue; if (reg === 4 && h > 205 && pick !== V.boulder) continue;
    if (pathClearance(px, pz) < 2.2) continue;
    const sc = 0.75 + 0.7 * hash2(i, j, 14) * (pick === V.bush ? 0.6 : 1), yaw = hash2(i, j, 15) * 6.283;
    add(pick, px, pz, h, sc * (level === 2 ? 1.25 : 1), yaw);
    if (level === 0 && (pick !== V.bush && pick !== V.reed && pick !== V.dry)) coll.push(px, pz, 0.28 * sc + 0.05, 1);
  }
  // Felsen (9-m-Gitter)
  if (level <= 1) {
    const c9 = 9, a0 = Math.floor(x0 / c9), a1 = Math.ceil((x0 + size) / c9), b0 = Math.floor(z0 / c9), b1 = Math.ceil((z0 + size) / c9);
    for (let j = b0; j < b1; j++) for (let i = a0; i < a1; i++) {
      const px = (i + hash2(i, j, 21)) * c9, pz = (j + hash2(i, j, 22)) * c9; if (px < x0 || px >= x0 + size || pz < z0 || pz >= z0 + size) continue;
      const reg = regionAt(px, pz); let p = ROCKS[reg]; const sh = hash2(i, j, 23); if (sh > p) continue;
      const h = sampleHeight(px, pz); if (h < 0.4) continue; if (pathClearance(px, pz) < 3) continue;
      const big = hash2(i, j, 24) < 0.25 || reg === 3 || reg === 5 || reg === 8; const sc = (big ? 1.6 : 0.8) + hash2(i, j, 25) * (big ? 2.4 : 1.1);
      add(big ? V.boulder : V.rock, px, pz, h - 0.15 * sc, sc, hash2(i, j, 26) * 6.283);
      if (level === 0) coll.push(px, pz, 0.62 * sc, 2);
    }
  }
  // Gras (nur nah)
  if (level === 0) {
    const c = 1.9, a0 = Math.floor(x0 / c), a1 = Math.ceil((x0 + size) / c), b0 = Math.floor(z0 / c), b1 = Math.ceil((z0 + size) / c);
    for (let j = b0; j < b1; j++) for (let i = a0; i < a1; i++) {
      const px = (i + hash2(i, j, 31)) * c, pz = (j + hash2(i, j, 32)) * c; if (px < x0 || px >= x0 + size || pz < z0 || pz >= z0 + size) continue;
      const reg = regionAt(px, pz); const p = GRASS[reg]; if (p <= 0 || hash2(i, j, 33) > p) continue;
      const h = sampleHeight(px, pz); if (h < 0.5) continue;
      if (reg === 4 && h > 150) continue;
      const cl = pathClearance(px, pz); if (cl < 0.2) continue;
      const sl = Math.abs(sampleHeight(px + 1.2, pz) - h) / 1.2; if (sl > 0.6) continue;
      add(V.grass, px, pz, h, 0.7 + hash2(i, j, 34) * 0.8, hash2(i, j, 35) * 6.283);
    }
  }
  // Bodendetails (nur nah): Blumenwiesen in Flecken, Farne, Äste, Kiesel, Stümpfe
  if (level === 0) {
    const c = 2.2, a0 = Math.floor(x0 / c), a1 = Math.ceil((x0 + size) / c), b0 = Math.floor(z0 / c), b1 = Math.ceil((z0 + size) / c);
    for (let j = b0; j < b1; j++) for (let i = a0; i < a1; i++) {
      const px = (i + hash2(i, j, 41)) * c, pz = (j + hash2(i, j, 42)) * c; if (px < x0 || px >= x0 + size || pz < z0 || pz >= z0 + size) continue;
      const reg = regionAt(px, pz); const D = DETAIL[reg]; const r = hash2(i, j, 43); const patch = 0.25 + 1.6 * smoothstep(0.05, 0.55, noise2(px / 11 + reg, pz / 11)); let acc = 0, name = null;
      for (const k in D) { const p = D[k] * (k.startsWith('flower') || k === 'fern' ? patch : 1); if (r >= acc && r < acc + p) { name = k; break; } acc += p; } if (!name) continue;
      const h = sampleHeight(px, pz); if (h < 0.6 || pathClearance(px, pz) < 0.6) continue; const sl = Math.abs(sampleHeight(px + 1.2, pz) - h) / 1.2; if (sl > 0.7) continue;
      add(V[name], px, pz, h - (name === 'pebble' ? 0.03 : 0), 0.7 + hash2(i, j, 44) * 0.9, hash2(i, j, 45) * 6.283);
      if (name === 'stump' || name === 'log') coll.push(px, pz, name === 'log' ? 0.55 : 0.4, 2);
    }
  }
  res.veg = []; for (let t = 0; t < lists.length; t++) if (lists[t].length) res.veg.push([t, new Float32Array(lists[t])]);
  res.coll = new Float32Array(coll);
}
export const chunkTransfer = (r) => { const t = [r.pos.buffer, r.nor.buffer, r.s0.buffer, r.s1.buffer, r.col.buffer]; if (r.veg) for (const v of r.veg) t.push(v[1].buffer); if (r.coll) t.push(r.coll.buffer); return t; };
