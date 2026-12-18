// Welt: Regionen, Höhenfeld, Pfade (Trails/Strecken), Features (Sprünge …), Bodenarten.
// Rein funktional (kein DOM, kein three) → läuft im Hauptthread (Physik) und im Worker (Terrain-Chunks).
import { noise2, fbm, ridged, clamp, lerp, smoothstep, SpatialHash, TAU } from './util.js';
import { S, NSURF } from './surfaces.js';

export const SEED = 20240601;
export const HALF = 4096;

// ------------------------------------------------------------------ Regionen
// s = Einflussradius, fog = Nebeldichte-Faktor, tint = Himmels-/Nebeltönung
export const REGIONS = [
  { id: 'sonnental', name: 'Sonnental', cx: 0, cz: -100, s: 1000, trail: S.HARD, fog: 1.0, rough: 0.55, desc: 'Sanfte Hügel, Wiesen und die Rennakademie – hier beginnt jede Karriere.' },
  { id: 'nebelforst', name: 'Nebelforst', cx: -1950, cz: -2000, s: 1050, trail: S.MUD, fog: 1.9, rough: 0.8, desc: 'Dichter Nadelwald, Nebel, Wurzeln und tiefer Schlamm.' },
  { id: 'duenenmeer', name: 'Dünenmeer', cx: 3000, cz: 250, s: 1000, trail: S.SAND, fog: 0.8, rough: 0.35, desc: 'Endlose Dünen, Sand und Hitzeflimmern.' },
  { id: 'kupfercanyon', name: 'Kupfercanyon', cx: 1900, cz: 2300, s: 1000, trail: S.CLAY, fog: 0.7, rough: 0.6, desc: 'Rote Mesas, Schluchten und harter Lehmboden.' },
  { id: 'eisgipfel', name: 'Eisgipfel', cx: 300, cz: -3050, s: 1000, trail: S.SNOW, fog: 1.2, rough: 0.7, desc: 'Hochgebirge mit Schnee, steilen Pässen und dünner Luft.' },
  { id: 'granitbruch', name: 'Granitbruch', cx: 2250, cz: -2000, s: 950, trail: S.GRAVEL, fog: 1.0, rough: 1.0, desc: 'Steinbrüche, Schotter und felsige Terrassen.' },
  { id: 'salzkueste', name: 'Salzküste', cx: -2400, cz: 2450, s: 1000, trail: S.SAND, fog: 1.1, rough: 0.45, desc: 'Strände, Klippen und salzige Meeresluft.' },
  { id: 'moorland', name: 'Moorland', cx: -3000, cz: -250, s: 900, trail: S.MUD, fog: 1.5, rough: 0.5, desc: 'Moore, Seen und nasse Wiesen.' },
  { id: 'aschenfeld', name: 'Aschenfeld', cx: 150, cz: 3000, s: 1000, trail: S.ASH, fog: 1.4, rough: 0.8, desc: 'Schwarze Vulkanasche rund um einen aktiven Krater.' },
  { id: 'lichterstadt', name: 'Lichterstadt', cx: -1250, cz: 1050, s: 800, trail: S.HARD, fog: 1.1, rough: 0.2, desc: 'Stadien, Flutlichtanlagen und die Nachtstrecke.' },
];
export const NREG = REGIONS.length;
export const VOLCANO = { x: 150, z: 3000 };

const _rw = new Float32Array(NREG);
const SHARP = 4.2;
// Regionsgewichte (weich verblendet, Ränder durch Domain-Warping unregelmäßig); liefert dominante Region
export function regionWeights(x, z, out = _rw) {
  const wx = x + 280 * noise2(x / 760 + 3.1, z / 760 - 1.7), wz = z + 280 * noise2(x / 760 - 8.2, z / 760 + 5.3);
  let rmin = 1e9, best = 0;
  for (let i = 0; i < NREG; i++) {
    const R = REGIONS[i]; const dx = wx - R.cx, dz = wz - R.cz;
    const r = Math.sqrt(dx * dx + dz * dz) / R.s; out[i] = r; if (r < rmin) { rmin = r; best = i; }
  }
  let sum = 0;
  for (let i = 0; i < NREG; i++) { const w = Math.exp(-(out[i] - rmin) * SHARP); out[i] = w < 0.01 ? 0 : w; sum += out[i]; }
  const inv = 1 / sum; for (let i = 0; i < NREG; i++) out[i] *= inv;
  return best;
}
export const regionAt = (x, z) => regionWeights(x, z, _rw2);
const _rw2 = new Float32Array(NREG);

function regionH(i, x, z) {
  switch (i) {
    case 0: return 32 + 27 * fbm(x / 340, z / 340, 4) + 9 * fbm(x / 125 + 3, z / 125, 3) + 2.4 * fbm(x / 42, z / 42, 2); // sanft gewellte Hügellandschaft
    case 1: return 62 + 34 * fbm(x / 380 + 7, z / 380, 4) + 10 * fbm(x / 110, z / 110, 3) + 2.5 * fbm(x / 38, z / 38, 2);
    case 2: { // Dünen: asymmetrische Sägezahn-Profile
      const u = (x * 0.94 + z * 0.34) / 190 + 0.7 * fbm(x / 420, z / 420, 3);
      const f = u - Math.floor(u); const p = f < 0.72 ? Math.pow(f / 0.72, 1.25) : 1 - Math.pow((f - 0.72) / 0.28, 0.8);
      const k = 0.55 + 0.45 * fbm(x / 800 + 20, z / 800, 2);
      return 24 + 17 * p * k + 2.2 * fbm(x / 50, z / 50, 2);
    }
    case 3: { // Mesas: terrassierte Höhe
      const n = 0.5 + 0.5 * fbm(x / 640 + 3, z / 640, 4); const t = n * 4.6, ti = Math.floor(t), f = t - ti;
      return 18 + 17 * (ti + smoothstep(0.32, 0.68, f)) + 1.4 * fbm(x / 60, z / 60, 3);
    }
    case 4: { // Hochgebirge
      const r = ridged(x / 950 + 4, z / 950, 5);
      return 105 + 330 * Math.pow(Math.max(0, r - 0.12), 1.15) + 16 * fbm(x / 170, z / 170, 3);
    }
    case 5: { // Steinbruch: Terrassen-Gruben
      let h = 46 + 13 * fbm(x / 260 + 11, z / 260, 4) + 3 * fbm(x / 40, z / 40, 3);
      const cs = 900, ix = Math.floor(x / cs), iz = Math.floor(z / cs);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const hx = (ix + a) * cs, hz = (iz + b) * cs;
        const px = hx + cs * (0.25 + 0.5 * Math.abs(noise2(ix + a + 0.5, iz + b + 9.5))), pz = hz + cs * (0.25 + 0.5 * Math.abs(noise2(ix + a + 7.5, iz + b + 2.5)));
        const R = 150 + 90 * Math.abs(noise2(ix + a * 3.1, iz + b * 2.3)); const d = Math.hypot(x - px, z - pz);
        if (d < R) { const q = 1 - d / R, st = q * 6, si = Math.floor(st); h -= 8.5 * (si + smoothstep(0.55, 0.9, st - si)); }
      }
      return h;
    }
    case 6: return 6 + 5 * fbm(x / 210, z / 210, 4) + 3.5 * smoothstep(0.1, 0.3, fbm(x / 520 - 5, z / 520, 3)) * 6 + 1.2 * fbm(x / 40, z / 40, 2);
    case 7: { const l = fbm(x / 270 + 40, z / 270 - 17, 3); return 6.5 + 3 * fbm(x / 230, z / 230, 3) + 1 * fbm(x / 40, z / 40, 2) - 14 * smoothstep(0.12, 0.42, l); }
    case 8: {
      const dx = x - VOLCANO.x, dz = z - VOLCANO.z, r = Math.sqrt(dx * dx + dz * dz);
      let h = 38 + 9 * fbm(x / 250, z / 250, 4) + 3 * fbm(x / 45, z / 45, 2);
      const cone = 360 * Math.pow(Math.max(0, 1 - r / 1150), 1.75);
      h += cone - 150 * smoothstep(170, 30, r) * smoothstep(0, 340, cone);
      return h;
    }
    default: return 19 + 2.6 * fbm(x / 320, z / 320, 3) + 0.5 * fbm(x / 55, z / 55, 2);
  }
}

// Höhenfeld ohne Pfade/Features
const _bw = new Float32Array(NREG);
export function baseHeight(x, z) {
  regionWeights(x, z, _bw);
  let h = 0, rough = 0;
  for (let i = 0; i < NREG; i++) { const w = _bw[i]; if (w > 0) { h += w * regionH(i, x, z); rough += w * REGIONS[i].rough; } }
  h += rough * 0.55 * fbm(x / 13 + 100, z / 13, 2);
  const d = Math.sqrt(Math.sqrt(x * x * x * x + z * z * z * z));
  const e = smoothstep(3380, 3950, d + 170 * noise2(x / 520 + 9, z / 520));
  return e > 0 ? lerp(h, -30, e) : h;
}

// ------------------------------------------------------------------ Pfade (Trails, Strecken, Straßen)
export class PathSet {
  constructor(cell = 32) { this.cell = cell; this.paths = []; this.grid = new Map(); this.sx0 = []; this.sz0 = []; this.sx1 = []; this.sz1 = []; this.spi = []; this.ssi = []; this.sR = []; }
  clear() { this.paths.length = 0; this.grid.clear(); this.sx0.length = this.sz0.length = this.sx1.length = this.sz1.length = this.spi.length = this.ssi.length = this.sR.length = 0; }
  add(P) {
    P.idx = this.paths.length; this.paths.push(P);
    const c = this.cell;
    for (let i = 0; i < P.n - 1; i++) {
      const id = this.sx0.length;
      const x0 = P.x[i], z0 = P.z[i], x1 = P.x[i + 1], z1 = P.z[i + 1];
      const R = Math.max(P.hw[i], P.hw[i + 1]) + P.shoulder;
      this.sx0.push(x0); this.sz0.push(z0); this.sx1.push(x1); this.sz1.push(z1); this.spi.push(P.idx); this.ssi.push(i); this.sR.push(R);
      const ix0 = Math.floor((Math.min(x0, x1) - R) / c), ix1 = Math.floor((Math.max(x0, x1) + R) / c);
      const iz0 = Math.floor((Math.min(z0, z1) - R) / c), iz1 = Math.floor((Math.max(z0, z1) + R) / c);
      for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const k = (ix + 32768) * 65536 + (iz + 32768); let l = this.grid.get(k); if (!l) { l = []; this.grid.set(k, l); } l.push(id);
      }
    }
  }
  // sucht das dominante Segment; schreibt in Q (d: Abstand, lat: seitlich (+links), t, pi, si)
  nearest(x, z, Q) {
    const l = this.grid.get((Math.floor(x / this.cell) + 32768) * 65536 + (Math.floor(z / this.cell) + 32768));
    if (!l) return false;
    let best = 1e9, found = false;
    for (let k = 0; k < l.length; k++) {
      const id = l[k]; const x0 = this.sx0[id], z0 = this.sz0[id]; const dx = this.sx1[id] - x0, dz = this.sz1[id] - z0;
      const len2 = dx * dx + dz * dz; let t = ((x - x0) * dx + (z - z0) * dz) / len2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = x0 + dx * t - x, pz = z0 + dz * t - z; const d2 = px * px + pz * pz;
      const R = this.sR[id]; if (d2 > R * R) continue;
      const P = this.paths[this.spi[id]]; const si = this.ssi[id]; const d = Math.sqrt(d2);
      const score = d - (P.hw[si] + (P.hw[si + 1] - P.hw[si]) * t) - P.prio * 2;
      if (score < best) {
        best = score; found = true; Q.d = d; Q.t = t; Q.pi = P; Q.si = si; Q.sid = id;
        // seitlicher Versatz: links positiv (Vorwärts = (dx,dz)); Links = (dz,-dx)/len ... (Rechtssystem, Z vorwärts, X links)
        Q.lat = (-(x - (x0 + dx * t)) * dz + (z - (z0 + dz * t)) * dx) / Math.sqrt(len2);
      }
    }
    return found;
  }
}

// Pfad aus Rohpunkten bauen: Catmull-Rom, gleichmäßige Abtastung, Höhenglättung, Krümmung, Banking
export function buildPath(raw, o = {}) {
  const closed = !!o.closed, spacing = o.spacing || 6;
  const m = raw.length, segs = closed ? m : m - 1;
  const dense = [];
  for (let i = 0; i < segs; i++) {
    const p0 = raw[closed ? (i - 1 + m) % m : Math.max(0, i - 1)], p1 = raw[i], p2 = raw[closed ? (i + 1) % m : i + 1], p3 = raw[closed ? (i + 2) % m : Math.min(m - 1, i + 2)];
    const steps = Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 3));
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      dense.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
    }
  }
  dense.push(closed ? [dense[0][0], dense[0][1]] : [raw[m - 1][0], raw[m - 1][1]]);
  const cum = [0]; for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const total = cum[cum.length - 1];
  const N = Math.max(3, Math.round(total / spacing)); const sp = total / N;
  const x = new Float32Array(N + 1), z = new Float32Array(N + 1), s = new Float32Array(N + 1);
  let j = 0;
  for (let i = 0; i <= N; i++) {
    const d = i * sp; while (j < cum.length - 2 && cum[j + 1] < d) j++;
    const t = (d - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]);
    x[i] = dense[j][0] + (dense[j + 1][0] - dense[j][0]) * t; z[i] = dense[j][1] + (dense[j + 1][1] - dense[j][1]) * t; s[i] = d;
  }
  if (closed) { x[N] = x[0]; z[N] = z[0]; }
  const n = N + 1;
  // Höhen
  const hf = o.heightFn || groundHeight;
  let h = new Float32Array(n); for (let i = 0; i < n; i++) h[i] = o.flatH != null ? o.flatH : hf(x[i], z[i]);
  const R = o.smooth ?? 3, passes = o.passes ?? 2;
  for (let p = 0; p < passes; p++) {
    const t2 = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let a = 0, c = 0;
      for (let k = -R; k <= R; k++) { let q = i + k; if (closed) q = ((q % N) + N) % N; else q = clamp(q, 0, n - 1); a += h[q]; c++; }
      t2[i] = a / c;
    }
    h = t2;
  }
  const smax = (o.slopeMax ?? 0.32) * sp;
  for (let rep = 0; rep < (closed ? 2 : 1); rep++) {
    for (let i = 1; i < n; i++) h[i] = clamp(h[i], h[i - 1] - smax, h[i - 1] + smax);
    for (let i = n - 2; i >= 0; i--) h[i] = clamp(h[i], h[i + 1] - smax, h[i + 1] + smax);
  }
  if (closed) h[N] = h[0];
  if (o.addH) for (let i = 0; i < n; i++) h[i] += o.addH;
  // Heading, Krümmung
  const ang = new Float32Array(n), curv = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = closed ? (i - 1 + N) % N : Math.max(0, i - 1), b = closed ? (i + 1) % N : Math.min(n - 1, i + 1);
    ang[i] = Math.atan2(x[b] - x[a], z[b] - z[a]);
  }
  for (let i = 0; i < n; i++) {
    const a = closed ? (i - 2 + N) % N : Math.max(0, i - 2), b = closed ? (i + 2) % N : Math.min(n - 1, i + 2);
    let d = ang[b] - ang[a]; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
    const ds = closed ? 4 * sp : (Math.min(n - 1, i + 2) - Math.max(0, i - 2)) * sp;
    curv[i] = -d / Math.max(sp, ds); // links positiv (Heading nimmt bei Linkskurve in unserer Konvention ab)
  }
  // Glättung der Krümmung
  const cs = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0; for (let k = -2; k <= 2; k++) { const q = closed ? ((i + k) % N + N) % N : clamp(i + k, 0, n - 1); a += curv[q]; } cs[i] = a / 5; }
  const hwA = new Float32Array(n), bank = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    hwA[i] = typeof o.hw === 'function' ? o.hw(s[i], i / N) : (o.hw ?? 1.4);
    bank[i] = o.bank ? clamp(cs[i] * o.bank, -0.5, 0.5) : 0;
  }
  return {
    id: o.id || '', name: o.name || '', kind: o.kind || 'trail', region: o.region ?? 0, closed, n, x, z, h, s, ang, curv: cs, hw: hwA, bank, len: total, spacing: sp,
    surf: o.surf ?? S.HARD, surf2: o.surf2 ?? -1, shoulder: o.shoulder ?? 3.5, rough: o.rough ?? 0.06, berm: o.berm ?? 0, prio: o.prio ?? 0, secret: !!o.secret, style: o.style || '', meta: o.meta || null,
  };
}
export const pathPoint = (P, i, out) => { out.x = P.x[i]; out.z = P.z[i]; out.h = P.h[i]; out.ang = P.ang[i]; return out; };

// ------------------------------------------------------------------ Features
const sm01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const FEATURE_TYPES = ['kick', 'table', 'dbl', 'step', 'whoops', 'rollers', 'log', 'bump', 'drop', 'plat', 'tri', 'gap'];
export function featInit(f) {
  f.a = f.a || 0; f.sa = Math.sin(f.a); f.ca = Math.cos(f.a); f.e = f.e ?? 1.4; f.W = f.W ?? 3.5; f.H = f.H ?? 2; f.L = f.L ?? 8; f.G = f.G ?? 0; f.D = f.D ?? 0.9;
  let reachU = f.L, backU = 0;
  if (f.k === 'dbl' || f.k === 'tri' || f.k === 'gap') { f.La = f.La ?? (f.H * 4.2 + 3); reachU = f.L + f.G + f.La + 2; if (f.k === 'tri') reachU += f.G2 ?? 0; }
  else if (f.k === 'whoops' || f.k === 'rollers') reachU = f.L * (f.N ?? 6);
  else if (f.k === 'log' || f.k === 'drop') { backU = f.L; reachU = f.L; }
  else if (f.k === 'bump') { backU = f.W; reachU = f.W; }
  else if (f.k === 'plat') { reachU = f.L; backU = f.L; }
  f.R = Math.hypot(Math.max(reachU, backU) + 2, f.W * 0.5 + f.e + 2) + 1;
  f.reach = reachU; if (f.surf == null) f.surf = S.HARD;
  return f;
}
let _fw = 0; // Footprint-Gewicht des zuletzt ausgewerteten Features
export function featDh(f, x, z) {
  const dx = x - f.x, dz = z - f.z; const u = dx * f.sa + dz * f.ca, v = dx * f.ca - dz * f.sa;
  const av = Math.abs(v), hwf = f.W * 0.5; _fw = 0;
  const k = f.k;
  if (k === 'bump') { const r2 = (dx * dx + dz * dz) / (f.W * f.W * 0.25); if (r2 > 6) return 0; _fw = 0.5; return f.H * Math.exp(-r2 * 1.1); }
  if (av > hwf + f.e) return 0;
  const wnd = av < hwf ? 1 : 1 - sm01((av - hwf) / f.e);
  let y = 0;
  switch (k) {
    case 'kick': if (u >= 0 && u <= f.L) { y = f.H * Math.pow(u / f.L, 1.65); _fw = wnd; } break;
    case 'step': if (u >= 0 && u <= f.L) { const r = f.L * 0.55; y = u < r ? f.H * Math.pow(u / r, 1.5) : f.H * (1 - sm01((u - r - f.L * 0.15) / (f.L * 0.3))); _fw = wnd; } break;
    case 'table': {
      if (u < 0 || u > f.L) break; const r1 = f.L * 0.36, top = f.L * 0.26; _fw = wnd;
      if (u < r1) y = f.H * Math.pow(u / r1, 1.4); else if (u < r1 + top) y = f.H; else y = f.H * (1 - sm01((u - r1 - top) / (f.L - r1 - top)));
      break;
    }
    case 'dbl': case 'gap': case 'tri': {
      if (u < 0) break;
      if (u <= f.L) { y = f.H * Math.pow(u / f.L, 1.65); _fw = wnd; break; }
      const g = u - f.L;
      if (g < f.G) { const t = g / f.G; y = -f.D * sm01(g / 1.6) * (1 - sm01((g - (f.G - 1.6)) / 1.6)) * (f.k === 'gap' ? 1 : 1); _fw = wnd * 0.5; break; }
      const q = g - f.G; const Hl = f.Hl ?? f.H * 0.85;
      if (q < f.La) {
        const t = q / f.La; y = Hl * Math.pow(1 - t, 1.35); if (q < 1.6) y = lerp(-f.D, y, sm01(q / 1.6) ); _fw = wnd; break;
      }
      if (f.k === 'tri' && f.G2) { // zweite Lücke + zweiter Landehügel (Triple)
        const q2 = q - f.La; if (q2 < f.G2) { y = -f.D * 0.5 * sm01(q2 / 1.4); break; }
      }
      break;
    }
    case 'whoops': case 'rollers': {
      const n = f.N ?? 6, len = f.L * n; if (u < 0 || u > len) break; const env = sm01(u / f.L) * (1 - sm01((u - len + f.L) / f.L)); _fw = wnd * 0.6;
      y = f.H * (0.5 - 0.5 * Math.cos((TAU * u) / f.L)) * env; break;
    }
    case 'log': { const t = u / 0.38; if (t > 4 || t < -4) break; y = f.H * Math.exp(-t * t); _fw = 0.2; break; }
    case 'drop': { y = -f.H * sm01((u + 0.8) / 1.6); if (u < -f.L) y = 0; _fw = wnd * 0.6; break; }
    default: break;
  }
  return y * wnd;
}
export class FeatureSet {
  constructor(cell = 32) { this.cell = cell; this.list = []; this.grid = new Map(); this.plats = []; this.pgrid = new Map(); }
  clear() { this.list.length = 0; this.grid.clear(); this.plats.length = 0; this.pgrid.clear(); }
  add(f) {
    featInit(f); const c = this.cell;
    const isP = f.k === 'plat'; (isP ? this.plats : this.list).push(f); f.id = f.id ?? (isP ? 'p' : 'f') + (isP ? this.plats.length : this.list.length);
    const g = isP ? this.pgrid : this.grid;
    const ix0 = Math.floor((f.x - f.R) / c), ix1 = Math.floor((f.x + f.R) / c), iz0 = Math.floor((f.z - f.R) / c), iz1 = Math.floor((f.z + f.R) / c);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) { const k = (ix + 32768) * 65536 + (iz + 32768); let l = g.get(k); if (!l) { l = []; g.set(k, l); } l.push(f); }
    return f;
  }
  cellList(g, x, z) { return g.get((Math.floor(x / this.cell) + 32768) * 65536 + (Math.floor(z / this.cell) + 32768)); }
}
// Plattform: rechteckig (L×W gedreht) oder rund (W=0) – setzt Höhe auf f.H (absolut) mit weichem Rand
function platBlend(f, x, z) {
  const dx = x - f.x, dz = z - f.z; const u = dx * f.sa + dz * f.ca, v = dx * f.ca - dz * f.sa; const e = f.e2 ?? 8;
  const ex = Math.max(0, Math.abs(u) - f.L), ev = Math.max(0, Math.abs(v) - f.W);
  const d = f.round ? Math.max(0, Math.hypot(dx, dz) - f.L) : Math.hypot(ex, ev);
  return 1 - sm01(d / e);
}

// ------------------------------------------------------------------ globale Welt-Daten
export const W = {
  stat: new PathSet(32), dyn: new PathSet(24),
  feats: new FeatureSet(32), dynFeats: new FeatureSet(24),
  pois: [], objects: [], circuits: [], trails: [], hidden: [], areas: [], ready: false,
  wet: 0, deformH: null, // optionale dynamische Spurhöhe (Hauptthread)
};
const Q = { d: 0, lat: 0, t: 0, pi: null, si: 0, sid: 0 };

export function groundHeight(x, z) { // Basis + Plattformen
  let h = baseHeight(x, z);
  let l = W.feats.cellList(W.feats.pgrid, x, z);
  if (l) for (let i = 0; i < l.length; i++) { const f = l[i]; const w = platBlend(f, x, z); if (w > 0) h = lerp(h, f.H, w); }
  l = W.dynFeats.plats.length ? W.dynFeats.cellList(W.dynFeats.pgrid, x, z) : null;
  if (l) for (let i = 0; i < l.length; i++) { const f = l[i]; const w = platBlend(f, x, z); if (w > 0) h = lerp(h, f.H, w); }
  return h;
}
function pathBlend(h, x, z, set) {
  if (!set.nearest(x, z, Q)) return h;
  const P = Q.pi, i = Q.si, t = Q.t;
  const hw = P.hw[i] + (P.hw[i + 1] - P.hw[i]) * t; const d = Q.d;
  const sh = P.shoulder; if (d > hw + sh) return h;
  const inner = P.kind === 'track' ? hw + 1.2 : hw * 0.8;
  const w = d <= inner ? 1 : 1 - sm01((d - inner) / (hw + sh - inner));
  const hp = P.h[i] + (P.h[i + 1] - P.h[i]) * t;
  let target = hp;
  const lat = Q.lat;
  const bank = P.bank[i] + (P.bank[i + 1] - P.bank[i]) * t;
  target -= bank * clamp(lat, -hw, hw);
  if (P.berm) {
    const k = P.curv[i] + (P.curv[i + 1] - P.curv[i]) * t; const outer = (k > 0 ? -lat : lat); // außen = gegenüber der Kurveninnenseite
    const ak = Math.abs(k);
    if (ak > 0.012 && outer > hw - 1.3) { const q = (outer - (hw - 1.3)) / 3.4; if (q < 1) target += clamp(ak * 55, 0, 1.5) * Math.sin(Math.PI * Math.max(0, q)) ** 0.8 * (P.berm); }
  }
  if (P.rough > 0) target += P.rough * noise2(x * 0.19, z * 0.19);
  return lerp(h, target, w);
}
export function sampleHeight(x, z) {
  let h = groundHeight(x, z);
  h = pathBlend(h, x, z, W.stat);
  if (W.dyn.paths.length) h = pathBlend(h, x, z, W.dyn);
  let l = W.feats.cellList(W.feats.grid, x, z);
  if (l) for (let i = 0; i < l.length; i++) h += featDh(l[i], x, z);
  if (W.dynFeats.list.length) { l = W.dynFeats.cellList(W.dynFeats.grid, x, z); if (l) for (let i = 0; i < l.length; i++) h += featDh(l[i], x, z); }
  return h;
}
// Sprunghöhe + dynamische Spurverformung (Physik)
export function heightWithDeform(x, z) { const h = sampleHeight(x, z); return W.deformH ? h + W.deformH(x, z) : h; }

// natürliche Bodenzusammensetzung je Region
function groundWeights(i, x, z, h, slope, out, w) {
  const n1 = noise2(x / 41 + 5, z / 41), n2 = noise2(x / 97 - 3, z / 97 + 8);
  const rock = smoothstep(0.5, 0.95, slope);
  switch (i) {
    case 0: { const dirt = smoothstep(0.25, 0.6, n1); out[S.GRASS] += w * (1 - rock) * (1 - dirt * 0.7); out[S.LOOSE] += w * (1 - rock) * dirt * 0.7; out[S.ROCK] += w * rock; break; }
    case 1: { const m = smoothstep(-0.1, 0.4, n2) ; out[S.GRASS] += w * (1 - rock) * (1 - m * 0.75); out[S.MUD] += w * (1 - rock) * m * 0.75; out[S.ROCK] += w * rock; break; }
    case 2: out[S.SAND] += w * (1 - rock * 0.5); out[S.ROCK] += w * rock * 0.5; break;
    case 3: { const sand = smoothstep(0.2, 0.55, n2) * (1 - rock); out[S.CLAY] += w * (1 - rock) * (1 - sand * 0.6); out[S.SAND] += w * sand * 0.6; out[S.ROCK] += w * rock; break; }
    case 4: {
      const snow = smoothstep(170, 230, h + 28 * n1 - slope * 90); const rk = Math.max(rock, smoothstep(120, 170, h) * 0.5);
      out[S.SNOW] += w * snow; out[S.ROCK] += w * (1 - snow) * rk; out[S.GRASS] += w * (1 - snow) * (1 - rk) * 0.8; out[S.GRAVEL] += w * (1 - snow) * (1 - rk) * 0.2; break;
    }
    case 5: { const g = smoothstep(-0.2, 0.3, n1); out[S.GRAVEL] += w * (1 - rock) * g; out[S.HARD] += w * (1 - rock) * (1 - g); out[S.ROCK] += w * rock; break; }
    case 6: { const beach = 1 - smoothstep(3.5, 7.5, h + 2 * n1); out[S.SAND] += w * beach; out[S.GRASS] += w * (1 - beach) * (1 - rock); out[S.ROCK] += w * (1 - beach) * rock; break; }
    case 7: { const wet = smoothstep(-0.2, 0.2, n1) * 0.8 + (h < 1.5 ? 0.4 : 0); out[S.MUD] += w * Math.min(1, wet); out[S.GRASS] += w * (1 - Math.min(1, wet)); break; }
    case 8: out[S.ASH] += w * (1 - rock) * (1 - smoothstep(0.3, 0.7, n2) * 0.3); out[S.ROCK] += w * rock; out[S.GRAVEL] += w * (1 - rock) * smoothstep(0.3, 0.7, n2) * 0.3; break;
    default: { const road = smoothstep(0.45, 0.55, Math.abs(noise2(x / 300 + 2, z / 300))); out[S.GRASS] += w * (1 - road * 0.0) * 0.8; out[S.HARD] += w * 0.2; break; }
  }
}
// Bodenzusammensetzung am Punkt (out: Float32Array(NSURF)); h = Höhe (aus sampleHeight), slope = Steigung (|∇h|)
const _sw = new Float32Array(NREG);
export function sampleSurface(x, z, h, slope, out) {
  out.fill(0);
  regionWeights(x, z, _sw);
  for (let i = 0; i < NREG; i++) if (_sw[i] > 0) groundWeights(i, x, z, h, slope, out, _sw[i]);
  if (h < 0.15) { const w = smoothstep(0.15, -0.5, h); for (let k = 0; k < NSURF; k++) out[k] *= 1 - w; out[S.WATER] += w; }
  surfPath(x, z, out, W.stat); if (W.dyn.paths.length) surfPath(x, z, out, W.dyn);
  for (let i = 0; i < W.areas.length; i++) { const a = W.areas[i]; const d = Math.hypot(x - a.x, z - a.z); if (d < a.r + a.e) { const w = d < a.r ? 1 : 1 - sm01((d - a.r) / a.e); for (let k = 0; k < NSURF; k++) out[k] *= 1 - w; out[a.surf] += w; } }
  let l = W.feats.cellList(W.feats.grid, x, z); let bw = 0, bs = S.HARD;
  const apply = (f) => { featDh(f, x, z); if (_fw > bw) { bw = _fw; bs = f.surf; } };
  if (l) for (let i = 0; i < l.length; i++) apply(l[i]);
  if (W.dynFeats.list.length) { l = W.dynFeats.cellList(W.dynFeats.grid, x, z); if (l) for (let i = 0; i < l.length; i++) apply(l[i]); }
  if (bw > 0.01) { bw = Math.min(1, bw * 1.2); for (let k = 0; k < NSURF; k++) out[k] *= 1 - bw; out[bs] += bw; }
  let best = 0, bv = -1; for (let k = 0; k < NSURF; k++) if (out[k] > bv) { bv = out[k]; best = k; }
  return best;
}
function surfPath(x, z, out, set) {
  if (!set.nearest(x, z, Q)) return;
  const P = Q.pi, i = Q.si, t = Q.t; const hw = P.hw[i] + (P.hw[i + 1] - P.hw[i]) * t;
  const d = Q.d; const e = hw + (P.kind === 'track' ? 1.5 : 1.0); if (d > e) return;
  const w = 1 - sm01((d - hw * 0.78) / Math.max(0.5, e - hw * 0.78));
  if (w <= 0) return;
  for (let k = 0; k < NSURF; k++) out[k] *= 1 - w;
  // Rennlinie/Außenbereich: Nebenoberfläche
  if (P.surf2 >= 0 && Math.abs(Q.lat) > hw * 0.55) { out[P.surf2] += w * 0.6; out[P.surf] += w * 0.4; } else out[P.surf] += w;
}
// Abstand zum nächsten Pfad (Vegetation freihalten): <0 innerhalb
export function pathClearance(x, z) {
  let c = 1e9;
  if (W.stat.nearest(x, z, Q)) { const P = Q.pi; c = Q.d - (P.hw[Q.si] + P.shoulder * 0.6); }
  if (W.dyn.paths.length && W.dyn.nearest(x, z, Q)) c = Math.min(c, Q.d - (Q.pi.hw[Q.si] + Q.pi.shoulder * 0.6));
  let l = W.feats.cellList(W.feats.grid, x, z);
  if (l) for (let i = 0; i < l.length; i++) { const f = l[i]; const dx = x - f.x, dz = z - f.z; const u = dx * f.sa + dz * f.ca, v = dx * f.ca - dz * f.sa; if (u > -3 && u < f.reach + 3 && Math.abs(v) < f.W * 0.5 + 4) c = Math.min(c, 0 - 0.1); }
  l = W.feats.cellList(W.feats.pgrid, x, z);
  if (l) for (let i = 0; i < l.length; i++) { if (platBlend(l[i], x, z) > 0.05) c = Math.min(c, -0.1); }
  return c;
}
// Normale per Differenzen
export function sampleNormal(x, z, out, e = 0.6) {
  const hx = sampleHeight(x + e, z) - sampleHeight(x - e, z), hz = sampleHeight(x, z + e) - sampleHeight(x, z - e);
  const nx = -hx / (2 * e), nz = -hz / (2 * e), il = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
  out.x = nx * il; out.y = il; out.z = nz * il; return out;
}
export function resetWorld() { W.stat.clear(); W.feats.clear(); W.dyn.clear(); W.dynFeats.clear(); W.pois.length = W.objects.length = W.circuits.length = W.trails.length = W.hidden.length = W.areas.length = 0; W.ready = false; }
