// Prozedurale, kachelbare Texturen (Albedo + Höhe im Alpha-Kanal)
import * as THREE from 'three';
import { TAU, smoothstep, clamp, lerp } from './util.js';

const GR = new Float32Array(512), GR2 = new Float32Array(512);
for (let i = 0; i < 512; i++) { const a = Math.sin(i * 91.7) * 43758.5453; const f = (a - Math.floor(a)) * TAU; GR[i] = Math.cos(f); GR2[i] = Math.sin(f); }
const hsh = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const rnd = (x, y, s) => hsh(x, y, s) / 4294967296;
function pn(x, y, P, s) { // periodisches Gradientenrauschen
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const w = (a) => ((a % P) + P) % P;
  const g = (ix, iy) => hsh(w(ix), w(iy), s) & 511;
  const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
  const n00 = GR[a] * xf + GR2[a] * yf, n10 = GR[b] * (xf - 1) + GR2[b] * yf, n01 = GR[c] * xf + GR2[c] * (yf - 1), n11 = GR[d] * (xf - 1) + GR2[d] * (yf - 1);
  const x0 = n00 + (n10 - n00) * u, x1 = n01 + (n11 - n01) * u; return (x0 + (x1 - x0) * v) * 1.41;
}
function pf(x, y, P, oct, s) { let a = 1, t = 0, n = 0, f = 1; for (let i = 0; i < oct; i++) { t += a * pn(x * f, y * f, P * f, s + i); n += a; a *= 0.5; f *= 2; } return t / n; }
function worley(x, y, P, s) { // [f1, f2]
  const xi = Math.floor(x), yi = Math.floor(y); let f1 = 9, f2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, wx = ((cx % P) + P) % P, wy = ((cy % P) + P) % P;
    const px = cx + rnd(wx, wy, s), py = cy + rnd(wx, wy, s + 7); const d = Math.hypot(px - x, py - y);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  return [f1, f2];
}
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const GEN = {
  grass(u, v) {
    const P = 8, n = pf(u * P, v * P, P, 4, 1), blades = pn(u * 64, v * 64, 64, 5) * 0.5 + pn(u * 128, v * 128, 128, 6) * 0.5;
    const c = mix3([0.22, 0.34, 0.1], [0.42, 0.55, 0.18], 0.5 + 0.5 * n); const k = 0.8 + 0.3 * blades;
    return [c[0] * k, c[1] * k, c[2] * k, 0.5 + 0.5 * blades];
  },
  dirt(u, v) {
    const P = 8, n = pf(u * P, v * P, P, 4, 2), [f1, f2] = worley(u * 32, v * 32, 32, 3), [g1] = worley(u * 12, v * 12, 12, 9);
    const peb = smoothstep(0.34, 0.1, f1) * 0.5; const crack = smoothstep(0.08, 0.0, f2 - f1) * 0.35;
    const c = mix3([0.4, 0.31, 0.21], [0.55, 0.43, 0.3], 0.5 + 0.5 * n); const k = 1 + peb * 0.25 - crack - 0.12 * smoothstep(0.5, 0.1, g1);
    return [c[0] * k, c[1] * k, c[2] * k, clamp(0.45 + peb * 0.9 - crack * 0.6 + 0.25 * n, 0, 1)];
  },
  sand(u, v) {
    const P = 8, n = pf(u * P, v * P, P, 4, 4), w = pn(u * 16 + n * 1.5, v * 16, 16, 8), rip = 0.5 + 0.5 * Math.sin((u * 24 + n * 3 + w * 0.8) * TAU * 0.5);
    const g = pn(u * 256, v * 256, 256, 9) * 0.5; const c = mix3([0.72, 0.62, 0.43], [0.86, 0.76, 0.56], 0.5 + 0.5 * n); const k = 0.9 + 0.12 * rip + 0.08 * g;
    return [c[0] * k, c[1] * k, c[2] * k, 0.4 + 0.45 * rip + 0.1 * g];
  },
  mud(u, v) {
    const P = 8, n = pf(u * P, v * P, P, 5, 5), [f1, f2] = worley(u * 10, v * 10, 10, 11); const wet = smoothstep(-0.1, 0.35, n);
    const c = mix3([0.15, 0.11, 0.08], [0.3, 0.22, 0.15], wet); const ridge = smoothstep(0.25, 0.0, f2 - f1);
    return [c[0] * (1 + 0.5 * ridge), c[1] * (1 + 0.5 * ridge), c[2] * (1 + 0.5 * ridge), clamp(0.55 + 0.4 * n + 0.2 * ridge, 0, 1)];
  },
  rock(u, v) {
    const P = 8, n = pf(u * P, v * P, P, 5, 6), [f1, f2] = worley(u * 14, v * 14, 14, 13), [h1] = worley(u * 40, v * 40, 40, 15);
    const edge = smoothstep(0.14, 0.0, f2 - f1); const c = mix3([0.35, 0.34, 0.33], [0.58, 0.55, 0.52], 0.5 + 0.5 * n); const k = 1 - 0.55 * edge + 0.12 * (0.5 - h1);
    return [c[0] * k, c[1] * k, c[2] * k, clamp(0.75 - edge * 0.65 + 0.2 * (0.5 - h1) + 0.2 * n, 0, 1)];
  },
  snow(u, v) {
    const P = 8, n = pf(u * P, v * P, P, 4, 7), s = pn(u * 200, v * 200, 200, 12);
    const c = mix3([0.84, 0.88, 0.95], [0.97, 0.98, 1.0], 0.5 + 0.5 * n); const k = 1 + 0.04 * s;
    return [c[0] * k, c[1] * k, c[2] * k, 0.5 + 0.35 * n + 0.1 * s];
  },
  asphalt(u, v) {
    const P = 8, n = pf(u * P, v * P, P, 4, 8), g = pn(u * 300, v * 300, 300, 14), [f1, f2] = worley(u * 5, v * 5, 5, 17);
    const crack = smoothstep(0.02, 0.0, f2 - f1) * 0.6; const k = 0.7 + 0.15 * n + 0.12 * g - crack * 0.4;
    return [0.3 * k, 0.3 * k, 0.32 * k, 0.5 + 0.3 * g - crack * 0.3];
  },
};
export const LAYERS = ['grass', 'dirt', 'sand', 'mud', 'rock', 'snow', 'asphalt'];
const SIZES = { grass: 512, dirt: 512, sand: 512, mud: 256, rock: 512, snow: 256, asphalt: 256 };

export function genData(name, size) {
  const f = GEN[name]; const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const c = f((x + 0.5) / size, (y + 0.5) / size); const o = (y * size + x) * 4;
    d[o] = clamp(c[0], 0, 1) * 255; d[o + 1] = clamp(c[1], 0, 1) * 255; d[o + 2] = clamp(c[2], 0, 1) * 255; d[o + 3] = clamp(c[3], 0, 1) * 255;
  }
  return d;
}
export function dataTex(d, size, srgb = true, aniso = 8) {
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
// asynchron erzeugen (mit Fortschritt), damit die Ladeanzeige läuft
export async function makeLayerTextures(onProgress, aniso = 8, scale = 1) {
  const out = [];
  for (let i = 0; i < LAYERS.length; i++) {
    const nm = LAYERS[i], size = Math.max(128, Math.round(SIZES[nm] * scale)); await new Promise((r) => setTimeout(r, 0));
    out.push(dataTex(genData(nm, size), size, true, aniso)); onProgress && onProgress((i + 1) / LAYERS.length);
  }
  return out;
}

// ---- weitere Hilfstexturen ----
const cache = {};
export function noiseTex(size = 256, seed = 1, scale = 8) {
  const k = 'n' + size + seed + scale; if (cache[k]) return cache[k];
  const d = new Uint8Array(size * size * 4); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size; const n = pf(u * scale, v * scale, scale, 5, seed) * 0.5 + 0.5; const o = (y * size + x) * 4; const q = clamp(n, 0, 1) * 255; d[o] = d[o + 1] = d[o + 2] = q; d[o + 3] = 255;
  }
  const t = dataTex(d, size, false, 4); return (cache[k] = t);
}
export function normalFromHeightTex(size = 256, seed = 3, scale = 6, strength = 3) {
  const k = 'nm' + size + seed + scale + strength; if (cache[k]) return cache[k];
  const h = new Float32Array(size * size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) h[y * size + x] = pf((x / size) * scale, (y / size) * scale, scale, 5, seed);
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const l = h[y * size + (x + size - 1) % size], r = h[y * size + (x + 1) % size], u = h[((y + size - 1) % size) * size + x], dn = h[((y + 1) % size) * size + x];
    let nx = (l - r) * strength, ny = (u - dn) * strength, nz = 1; const il = 1 / Math.hypot(nx, ny, nz); nx *= il; ny *= il; nz *= il;
    const o = (y * size + x) * 4; d[o] = (nx * 0.5 + 0.5) * 255; d[o + 1] = (ny * 0.5 + 0.5) * 255; d[o + 2] = (nz * 0.5 + 0.5) * 255; d[o + 3] = 255;
  }
  return (cache[k] = dataTex(d, size, false, 4));
}
// Rinde / Holz / Blattwerk / Beton als kleine Texturen
export function surfaceTex(kind) {
  if (cache[kind]) return cache[kind];
  const size = 256, d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size; let c;
    if (kind === 'bark') { const n = pf(u * 6, v * 24, 6, 4, 21), k = 0.55 + 0.4 * n; c = [0.32 * k, 0.24 * k, 0.17 * k]; }
    else if (kind === 'leaf') { const n = pf(u * 8, v * 8, 8, 4, 22), m = pn(u * 64, v * 64, 64, 23); const k = 0.8 + 0.3 * n + 0.1 * m; c = [0.7 * k, 0.9 * k, 0.55 * k]; }
    else if (kind === 'needle') { const n = pf(u * 8, v * 8, 8, 4, 24), m = pn(u * 96, v * 24, 96, 25); const k = 0.75 + 0.3 * n + 0.15 * m; c = [0.55 * k, 0.8 * k, 0.6 * k]; }
    else if (kind === 'concrete') { const n = pf(u * 6, v * 6, 6, 5, 26), g = pn(u * 120, v * 120, 120, 27); const [f1, f2] = worley(u * 4, v * 4, 4, 28); const jt = smoothstep(0.015, 0.0, f2 - f1) * 0.5; const k = 0.62 + 0.18 * n + 0.08 * g - jt * 0.3; c = [k, k, k * 1.02]; }
    else if (kind === 'metal') { const n = pn(u * 4, v * 512, 4, 29), m = pf(u * 3, v * 3, 3, 3, 30); const k = 0.7 + 0.12 * n + 0.1 * m; c = [k, k, k * 1.04]; }
    else if (kind === 'wall') { const n = pf(u * 5, v * 5, 5, 4, 31); const k = 0.88 + 0.1 * n; c = [k, k * 0.98, k * 0.94]; }
    else if (kind === 'roof') { const row = Math.floor(v * 16), ofs = (row % 2) * 0.5; const tx = (u * 16 + ofs) % 1, ty = (v * 16) % 1; const k = 0.7 + 0.3 * (1 - smoothstep(0.0, 0.2, Math.min(tx, ty))) * -1 + 0.15 * pn(u * 32, v * 32, 32, 32); c = [k, k * 0.82, k * 0.76]; }
    else if (kind === 'wood') { const n = pf(u * 3, v * 40, 3, 4, 33); const k = 0.6 + 0.35 * n; c = [0.62 * k, 0.46 * k, 0.3 * k]; }
    else if (kind === 'grit') { const g = pn(u * 200, v * 200, 200, 34); const k = 0.5 + 0.5 * g; c = [k, k, k]; }
    else c = [0.5, 0.5, 0.5];
    const o = (y * size + x) * 4; d[o] = clamp(c[0], 0, 1) * 255; d[o + 1] = clamp(c[1], 0, 1) * 255; d[o + 2] = clamp(c[2], 0, 1) * 255; d[o + 3] = 255;
  }
  return (cache[kind] = dataTex(d, size, true, 4));
}
export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export function softSprite(inner = 0.0) {
  const k = 'spr' + inner; if (cache[k]) return cache[k];
  const t = canvasTex(64, 64, (g, w, h) => { const gr = g.createRadialGradient(w / 2, h / 2, w * inner, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }, false);
  return (cache[k] = t);
}
