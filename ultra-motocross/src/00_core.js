// ===================== 00_core.js — Grundlagen =====================
const TAU = Math.PI * 2, DEG = Math.PI / 180, GRAV = 9.81;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sgn = x => x < 0 ? -1 : 1;
const wrapAng = a => { a %= TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return a; };
const lerpAng = (a, b, t) => a + wrapAng(b - a) * t;
const fmtTime = t => {
  if (t == null || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s.toFixed(3);
};
const fmtMoney = v => Math.round(v).toLocaleString('de-DE') + ' $';

function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const hash2 = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function makeNoise(seed) {
  const r = rng(seed), perm = new Uint8Array(512), p = [];
  for (let i = 0; i < 256; i++) p.push(i);
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const gx = [1, -1, 1, -1, 1, -1, 0, 0], gy = [1, 1, -1, -1, 0, 0, 1, -1];
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const aa = perm[perm[X] + Y] & 7, ab = perm[perm[X] + Y + 1] & 7, ba = perm[perm[X + 1] + Y] & 7, bb = perm[perm[X + 1] + Y + 1] & 7;
    const u = fade(xf), v = fade(yf);
    const n00 = gx[aa] * xf + gy[aa] * yf, n10 = gx[ba] * (xf - 1) + gy[ba] * yf;
    const n01 = gx[ab] * xf + gy[ab] * (yf - 1), n11 = gx[bb] * (xf - 1) + gy[bb] * (yf - 1);
    return (lerp(lerp(n00, n10, u), lerp(n01, n11, u), v)) * 1.25;
  };
}
function fbm(n, x, y, oct, lac, gain) {
  let a = 1, f = 1, s = 0, t = 0;
  for (let i = 0; i < oct; i++) { s += n(x * f, y * f) * a; t += a; a *= gain; f *= lac; }
  return s / t;
}

// ---- Matrizen (spaltenweise, wie WebGL) ----
const M4 = {
  ident() { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  persp(fov, asp, n, f) {
    const t = 1 / Math.tan(fov / 2), o = new Float32Array(16);
    o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f);
    return o;
  },
  look(e, t, u) {
    let zx = e[0] - t[0], zy = e[1] - t[1], zz = e[2] - t[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = u[1] * zz - u[2] * zy, xy = u[2] * zx - u[0] * zz, xz = u[0] * zy - u[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return new Float32Array([xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1]);
  },
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
  rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
  trans(x, y, z) { const m = M4.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
  // Fahrzeuglage: lokal x=links, y=oben, z=vorn. R = Ry(gier)·Rx(-nick)·Rz(-lehnwinkel)
  pose(px, py, pz, yaw, pitch, roll) {
    const m = M4.mul(M4.mul(M4.rotY(yaw), M4.rotX(-pitch)), M4.rotZ(-roll));
    m[12] = px; m[13] = py; m[14] = pz; return m;
  },
  planes(vp) { // Frustum-Ebenen (Gribb/Hartmann)
    const p = [];
    const row = (i) => [vp[i], vp[4 + i], vp[8 + i], vp[12 + i]];
    const r0 = row(0), r1 = row(1), r2 = row(2), r3 = row(3);
    const add = (a, b, s) => { const q = [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2], a[3] + s * b[3]]; const l = Math.hypot(q[0], q[1], q[2]) || 1; p.push([q[0] / l, q[1] / l, q[2] / l, q[3] / l]); };
    add(r3, r0, 1); add(r3, r0, -1); add(r3, r1, 1); add(r3, r1, -1); add(r3, r2, 1); add(r3, r2, -1);
    return p;
  }
};
function sphereVisible(planes, x, y, z, r) {
  for (let i = 0; i < 6; i++) { const p = planes[i]; if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return false; }
  return true;
}

// ---- Speicher ----
const Store = {
  mem: {},
  get(k) { try { const v = localStorage.getItem('umx_' + k); return v ? JSON.parse(v) : (this.mem[k] || null); } catch (e) { return this.mem[k] || null; } },
  set(k, v) { this.mem[k] = v; try { localStorage.setItem('umx_' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { delete this.mem[k]; try { localStorage.removeItem('umx_' + k); } catch (e) { } }
};

// ---- Einstellungen ----
const DEFAULT_SETTINGS = {
  quality: 'high', resScale: 1, fov: 70, drawDist: 450, particles: 1, shadows: true, detail: true, aa: true, showFps: false,
  master: 0.8, sfx: 0.9, music: 0.45, engine: 0.9, voice: true,
  difficulty: 'normal', assistAir: true, assistTraction: true, camera: 0, units: 'kmh', sens: 1, touch: 'auto', hud: true, vibration: true
};
const Settings = Object.assign({}, DEFAULT_SETTINGS, Store.get('settings') || {});
function saveSettings() { Store.set('settings', Settings); }

// ---- kleine DOM-Helfer ----
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
const yieldUI = () => new Promise(r => setTimeout(r, 0));
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];
