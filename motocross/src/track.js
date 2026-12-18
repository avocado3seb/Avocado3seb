// Streckenmodell: Projektion, Fortschritt, Startaufstellung, Geschwindigkeitsprofil für die KI
import { clamp, lerp, smoothstep, TAU } from './util.js';

export class TrackRef {
  constructor(P) {
    this.P = P; this.N = P.n - 1; this.len = P.len; this.sp = P.spacing; this.meta = P.meta || {};
    this.cx = 0; this.cz = 0; for (let i = 0; i < this.N; i++) { this.cx += P.x[i]; this.cz += P.z[i]; } this.cx /= this.N; this.cz /= this.N;
    let r = 0; for (let i = 0; i < this.N; i++) r = Math.max(r, Math.hypot(P.x[i] - this.cx, P.z[i] - this.cz)); this.radius = r;
    this.profileCache = new Map();
  }
  idx(s) { const N = this.N; return ((Math.round(s / this.sp) % N) + N) % N; }
  wrapS(s) { return ((s % this.len) + this.len) % this.len; }
  // Position auf der Strecke bei Bogenlänge s mit seitlichem Versatz (links positiv)
  at(s, lat = 0, out = {}) {
    const P = this.P, N = this.N; s = this.wrapS(s); const f = s / this.sp; const i = Math.floor(f) % N, j = (i + 1) % N, t = f - Math.floor(f);
    const x = P.x[i] + (P.x[j] - P.x[i]) * t, z = P.z[i] + (P.z[j] - P.z[i]) * t, h = P.h[i] + (P.h[j] - P.h[i]) * t; let a0 = P.ang[i], a1 = P.ang[j]; let d = a1 - a0; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; const ang = a0 + d * t;
    const hw = P.hw[i] + (P.hw[j] - P.hw[i]) * t; out.x = x + Math.cos(ang) * lat; out.z = z - Math.sin(ang) * lat; out.y = h; out.ang = ang; out.hw = hw; out.curv = P.curv[i]; out.i = i; return out;
  }
  // nächster Punkt (mit Suchfenster um hint)
  project(x, z, hint = -1, out = {}) {
    const P = this.P, N = this.N; let best = 1e18, bi = 0;
    if (hint < 0) { for (let i = 0; i < N; i += 2) { const dx = x - P.x[i], dz = z - P.z[i]; const d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } } hint = bi; best = 1e18; }
    const R = 28; for (let k = -R; k <= R; k++) { const i = (((hint + k) % N) + N) % N; const dx = x - P.x[i], dz = z - P.z[i]; const d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } }
    const a = P.ang[bi]; const dx = x - P.x[bi], dz = z - P.z[bi]; const fx = Math.sin(a), fz = Math.cos(a); const along = dx * fx + dz * fz; const lat = dx * fz - dz * fx; // lat: links positiv (links = (fz, −fx))
    out.i = bi; out.s = bi * this.sp + along; out.lat = lat; out.d = Math.sqrt(best); out.hw = P.hw[bi]; return out;
  }
  // Startaufstellung (zwei versetzte Reihen hinter der Ziellinie, Index 0 = Pole)
  grid(k, out = {}) {
    const row = Math.floor(k / 2), col = k % 2; const hw = this.P.hw[0] || 7; const w = Math.min(hw * 1.5, 7);
    const s = -4.5 - row * 3.4 - col * 1.6; const lat = (col ? -1 : 1) * w * 0.5 - (row % 2 ? 0.6 : 0);
    return this.at(s, lat, out);
  }
  // Geschwindigkeitsprofil m/s je Punkt
  profile(mu = 0.9) {
    const key = mu.toFixed(2); if (this.profileCache.has(key)) return this.profileCache.get(key);
    const P = this.P, N = this.N, v = new Float32Array(N); const g = 9.81; const vmax = 44;
    for (let i = 0; i < N; i++) { const k = Math.abs(P.curv[i]); const bank = Math.abs(P.bank[i]) * 0.9; const aLat = g * (mu * 0.8 + bank) / (1 - mu * 0.8 * bank * 0.5); v[i] = k < 1e-4 ? vmax : Math.min(vmax, Math.sqrt(aLat / k)); }
    for (const j of this.meta.jumps || []) {
      const i0 = this.idx(j.s0 - 22), i1 = this.idx(j.s1 + 6); let cap = 21;
      if (j.k === 'dbl' || j.k === 'tri') cap = clamp(Math.sqrt((j.G + 5) * 9.81 / 0.8) * 1.14 + 1, 15.5, 25);
      else if (j.k === 'table' || j.k === 'step') cap = clamp(11 + j.L * 0.3, 14, 19); else if (j.k === 'whoops') cap = 16.5 + (mu - 0.8) * 4; else if (j.k === 'rollers') cap = 19;
      j.vTarget = cap; for (let i = i0; ; i = (i + 1) % N) { v[i] = Math.min(v[i], cap + (j.k === 'dbl' || j.k === 'tri' ? 0 : 1.5)); if (i === i1) break; }
    }
    const ds = this.sp, aAcc = 6.2 * mu, aBrk = 8.6 * mu;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < 2 * N; i++) { const a = i % N, b = (i + 1) % N; v[b] = Math.min(v[b], Math.sqrt(v[a] * v[a] + 2 * aAcc * ds)); }
      for (let i = 2 * N; i > 0; i--) { const a = i % N, b = (i - 1 + N) % N; v[b] = Math.min(v[b], Math.sqrt(v[a] * v[a] + 2 * aBrk * ds)); }
    }
    this.profileCache.set(key, v); return v;
  }
  // Sprung-Info in der Nähe von s
  jumpNear(s, ahead = 40) { for (const j of this.meta.jumps || []) { const d = this.wrapS(j.s0 - s); if (d < ahead) return { j, d }; } return null; }
  inJump(s) { for (const j of this.meta.jumps || []) { const d = this.wrapS(s - j.s0); if (d >= 0 && d < j.s1 - j.s0 + 4) return j; } return null; }
}
