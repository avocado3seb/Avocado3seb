// Allgemeine Helfer: Mathe, Zufall, Rauschen, Formatierung (keine DOM-/three-Abhängigkeit → auch im Worker nutzbar)
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
export const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
export const dampAngle = (a, b, l, dt) => a + angDiff(a, b) * (1 - Math.exp(-l * dt));
export const sign = (x) => (x < 0 ? -1 : 1);
export const deg = (d) => (d * Math.PI) / 180;

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export class RNG {
  constructor(seed = 1) { this.f = mulberry32(seed >>> 0); }
  next() { return this.f(); }
  range(a, b) { return a + (b - a) * this.f(); }
  int(n) { return Math.floor(this.f() * n); }
  pick(arr) { return arr[Math.floor(this.f() * arr.length)]; }
  chance(p) { return this.f() < p; }
  gauss() { return (this.f() + this.f() + this.f() + this.f() - 2) * 0.8660254; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.f() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function hash2(ix, iz, seed = 0) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed + 1, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ---- Gradient-Rauschen (Perlin-artig), Ergebnis ca. [-1, 1] ----
const GX = new Float32Array(256), GZ = new Float32Array(256);
for (let i = 0; i < 256; i++) { const a = (i * TAU) / 256 + Math.sin(i * 12.9898) * 0.3; GX[i] = Math.cos(a); GZ[i] = Math.sin(a); }
function gi(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) & 255;
}
export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = zf * zf * zf * (zf * (zf * 6 - 15) + 10);
  const a = gi(xi, zi), b = gi(xi + 1, zi), c = gi(xi, zi + 1), d = gi(xi + 1, zi + 1);
  const n00 = GX[a] * xf + GZ[a] * zf;
  const n10 = GX[b] * (xf - 1) + GZ[b] * zf;
  const n01 = GX[c] * xf + GZ[c] * (zf - 1);
  const n11 = GX[d] * (xf - 1) + GZ[d] * (zf - 1);
  const x0 = n00 + (n10 - n00) * u, x1 = n01 + (n11 - n01) * u;
  return (x0 + (x1 - x0) * v) * 1.41;
}
export function fbm(x, z, oct = 4, gain = 0.5) {
  let s = 0, a = 1, n = 0, f = 1;
  for (let i = 0; i < oct; i++) { s += a * noise2(x * f + i * 17.3, z * f - i * 9.1); n += a; a *= gain; f *= 2.03; }
  return s / n;
}
export function ridged(x, z, oct = 4) {
  let s = 0, a = 0.5, f = 1, w = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - Math.abs(noise2(x * f + i * 5.7, z * f + i * 3.1));
    n *= n; n *= w; w = clamp(n * 1.6, 0, 1); s += n * a; a *= 0.5; f *= 2.1;
  }
  return s;
}

// ---- Formatierung ----
export const fmtMoney = (n) => '€' + Math.round(n).toLocaleString('de-DE');
export function fmtTime(t, ms = true) {
  if (t == null || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  const ss = s.toFixed(ms ? 3 : 0).padStart(ms ? 6 : 2, '0');
  return m + ':' + ss;
}
export const fmtGap = (t) => (t == null ? '' : (t >= 0 ? '+' : '−') + Math.abs(t).toFixed(2));
export const ordinal = (n) => n + '.';

// ---- Spatial Hash (Zellen → Liste) ----
export class SpatialHash {
  constructor(cell = 32) { this.cell = cell; this.map = new Map(); }
  key(ix, iz) { return (ix + 32768) * 65536 + (iz + 32768); }
  clear() { this.map.clear(); }
  addRect(x0, z0, x1, z1, item) {
    const c = this.cell;
    const ix0 = Math.floor(x0 / c), ix1 = Math.floor(x1 / c), iz0 = Math.floor(z0 / c), iz1 = Math.floor(z1 / c);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const k = this.key(ix, iz); let l = this.map.get(k); if (!l) { l = []; this.map.set(k, l); } l.push(item);
    }
  }
  at(x, z) { return this.map.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell))); }
  removeItem(item) { for (const l of this.map.values()) { const i = l.indexOf(item); if (i >= 0) l.splice(i, 1); } }
}
export const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
export const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
