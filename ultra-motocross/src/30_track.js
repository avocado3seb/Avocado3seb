// ===================== 30_track.js — Streckengeometrie =====================
// Koordinaten: x/z Boden, y oben. Kurs-Winkel psi: Tangente t=(sin psi, cos psi), linke Normale nL=(tz,-tx).
const SURF = [
  { n: 'Hartboden', grip: 1.12, rr: 0.045, soft: 0.0, dust: [.56, .43, .30], key: 'dirt' },
  { n: 'Schlamm', grip: 0.80, rr: 0.12, soft: 0.9, dust: [.30, .21, .14], key: 'mud', mud: 1 },
  { n: 'Sand', grip: 0.88, rr: 0.105, soft: 0.8, dust: [.80, .68, .47], key: 'sand' },
  { n: 'Schnee', grip: 0.66, rr: 0.07, soft: 0.45, dust: [.92, .94, 1.0], key: 'snow' },
  { n: 'Gras', grip: 0.84, rr: 0.085, soft: 0.1, dust: [.32, .42, .22], key: 'grass' },
  { n: 'Schotter', grip: 0.92, rr: 0.06, soft: 0.15, dust: [.52, .49, .45], key: 'rock' },
  { n: 'Wüstensand', grip: 0.90, rr: 0.09, soft: 0.5, dust: [.78, .56, .34], key: 'sand' }
];
const SURF_OF = { dirt: 0, mud: 1, sand: 2, snow: 3, grass: 4, gravel: 5, desert: 6, forest: 4, rock: 5, arena: 0 };

function catmullClosed(pts, per) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
    }
  }
  return out;
}
function resampleClosed(poly, ds) {
  const n = poly.length, cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const L = cum[n], N = Math.max(8, Math.round(L / ds)), step = L / N, out = [];
  let j = 0;
  for (let k = 0; k < N; k++) {
    const s = k * step; while (j < n - 1 && cum[j + 1] < s) j++;
    const a = poly[j], b = poly[(j + 1) % n], seg = cum[j + 1] - cum[j] || 1, t = (s - cum[j]) / seg;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return out;
}
function curvOf(poly, ds) {
  const n = poly.length, k = new Float32Array(n), psi = new Float64Array(n);
  for (let i = 0; i < n; i++) { const a = poly[(i - 1 + n) % n], b = poly[(i + 1) % n]; psi[i] = Math.atan2(b[0] - a[0], b[1] - a[1]); }
  for (let i = 0; i < n; i++) k[i] = wrapAng(psi[(i + 1) % n] - psi[(i - 1 + n) % n]) / (2 * ds);
  return { k, psi };
}
function limitCurvature(poly, ds, kmax) {
  for (let it = 0; it < 500; it++) {
    const { k } = curvOf(poly, ds); let bad = 0; const n = poly.length, mark = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (Math.abs(k[i]) > kmax) { bad++; for (let d = -4; d <= 4; d++) mark[(i + d + n) % n] = 1; }
    if (!bad) break;
    const np = poly.map(p => p.slice());
    for (let i = 0; i < n; i++) if (mark[i]) {
      const a = poly[(i - 1 + n) % n], b = poly[(i + 1) % n];
      np[i][0] = poly[i][0] + (( a[0] + b[0]) / 2 - poly[i][0]) * 0.55; np[i][1] = poly[i][1] + ((a[1] + b[1]) / 2 - poly[i][1]) * 0.55;
    }
    poly = np; if (it % 12 === 11) poly = resampleClosed(poly, ds);
  }
  return resampleClosed(poly, ds);
}
function smoothPoly(poly, iters, a) {
  const n = poly.length;
  for (let it = 0; it < iters; it++) {
    const np = poly.map(p => p.slice());
    for (let i = 0; i < n; i++) { const p = poly[(i - 1 + n) % n], q = poly[(i + 1) % n]; np[i][0] += ((p[0] + q[0]) / 2 - poly[i][0]) * a; np[i][1] += ((p[1] + q[1]) / 2 - poly[i][1]) * a; }
    poly = np;
  }
  return poly;
}

function dbl(u, H, Lr, G, Hl, Ld, pit) { // Rampe – Lücke – Landerampe (stetiges Profil)
  if (u < Lr) return H * Math.pow(u / Lr, 2);
  if (u < Lr + G) { const v = (u - Lr) / G; let h = lerp(H, -pit, sstep(0, 0.2, v)); return lerp(h, Hl, sstep(0.6, 1, v)); }
  const w = (u - Lr - G) / Ld; return Hl * Math.pow(1 - clamp(w, 0, 1), 2);
}
// Streckenobjekt erzeugen. baseH(x,z) = Gelände-Basis (für Höhenverlauf)
function buildTrack(def, baseH, custom) {
  const T = TTYPES[def.type], r = rng(def.seed), DS = 2.0;
  let pts;
  if (custom && custom.pts && custom.pts.length >= 4) pts = custom.pts.map(p => [p[0], p[1]]);
  else {
    pts = []; const n = T.indoor ? 8 + Math.floor(r() * 3) : 10 + Math.floor(r() * 5), p1 = r() * TAU, p2 = r() * TAU;
    for (let i = 0; i < n; i++) {
      const a = (i + (r() - 0.5) * 0.5) / n * TAU;
      const m = 0.5 + 0.5 * (0.6 * Math.sin(a * 2 + p1) + 0.4 * Math.sin(a * 3 + p2));
      const rad = def.R * (0.52 + 0.48 * m) * (0.84 + 0.32 * r());
      pts.push([Math.cos(a) * rad * def.stretch, Math.sin(a) * rad]);
    }
  }
  let poly = resampleClosed(catmullClosed(pts, 20), DS);
  poly = limitCurvature(poly, DS, T.kappa || 0.092);
  // Start-Gerade + weitere Sprung-Geraden: geradeste Fenster wählen und strecken
  const W = 34, nn = poly.length;
  const stretchAt = (pl, best, Wd) => { const m = pl.length, a = pl[(best - Wd + m) % m], b = pl[(best + Wd) % m], np = pl.map(p => p.slice());
    for (let d = -Wd; d <= Wd; d++) { const t = (d + Wd) / (2 * Wd), w = sstep(0, 0.22, t) * sstep(0, 0.22, 1 - t), idx = (best + d + m) % m; np[idx][0] = lerp(pl[idx][0], lerp(a[0], b[0], t), w); np[idx][1] = lerp(pl[idx][1], lerp(a[1], b[1], t), w); }
    return np; };
  const straightest = (pl, Wd, avoid) => { const m = pl.length, { k } = curvOf(pl, DS); let best = -1, bv = 1e9;
    for (let i = 0; i < m; i++) { let ok = true; for (const q of avoid) { let dd = Math.abs(i - q); dd = Math.min(dd, m - dd); if (dd < Wd * 2 + 24) { ok = false; break; } } if (!ok) continue;
      let s = 0; for (let d = -Wd; d <= Wd; d += 2) s += Math.abs(k[(i + d + m) % m]); if (s < bv) { bv = s; best = i; } }
    return best; };
  { const best0 = straightest(poly, W, []); poly = limitCurvature(smoothPoly(stretchAt(poly, best0, W), 2, 0.4), DS, T.kappa || 0.092);
    if (!T.indoor || def.jumpK > 0.5) { const nExtra = Math.max(0, Math.round(def.jumpK * 3.2) - (T.indoor ? 1 : 0)); const used = [best0];
      for (let e = 0; e < nExtra; e++) { const Wd = 38, bi = straightest(poly, Wd, used); if (bi < 0) break; used.push(bi); poly = limitCurvature(smoothPoly(stretchAt(poly, bi, Wd), 2, 0.4), DS, T.kappa || 0.092); } } }
  // Startindex: Mitte der Geraden erneut suchen
  { const { k } = curvOf(poly, DS); const n2 = poly.length; best = 0; bv = 1e9; for (let i = 0; i < n2; i++) { let s = 0; for (let d = -W; d <= W; d += 2) s += Math.abs(k[(i + d + n2) % n2]); if (s < bv) { bv = s; best = i; } } poly = poly.slice(best).concat(poly.slice(0, best)); }
  poly = resampleClosed(smoothPoly(poly, 3, 0.35), DS);
  const N = poly.length, ds = ((() => { let L = 0; for (let i = 0; i < N; i++) { const a = poly[i], b = poly[(i + 1) % N]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); } return L; })()) / N;
  const L = ds * N;
  const X = new Float32Array(N), Z = new Float32Array(N), TX = new Float32Array(N), TZ = new Float32Array(N);
  for (let i = 0; i < N; i++) { X[i] = poly[i][0]; Z[i] = poly[i][1]; }
  let { k: kap, psi } = curvOf(poly, ds);
  // glatte Krümmung (Fenster ±5)
  const ks = new Float32Array(N); for (let i = 0; i < N; i++) { let s = 0; for (let d = -5; d <= 5; d++) s += kap[(i + d + N) % N]; ks[i] = s / 11; }
  for (let i = 0; i < N; i++) { TX[i] = Math.sin(psi[i]); TZ[i] = Math.cos(psi[i]); }
  // Höhenprofil
  const hc = new Float32Array(N);
  for (let i = 0; i < N; i++) hc[i] = baseH(X[i], Z[i]);
  const winN = Math.max(4, Math.round(30 / ds));
  const tmp = new Float32Array(N);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < N; i++) { let s = 0; for (let d = -winN; d <= winN; d++) s += hc[(i + d + N) % N]; tmp[i] = s / (2 * winN + 1); }
    hc.set(tmp);
  }
  let mean = 0; for (let i = 0; i < N; i++) mean += hc[i]; mean /= N;
  let maxG = 0; for (let i = 0; i < N; i++) maxG = Math.max(maxG, Math.abs(hc[(i + 1) % N] - hc[i]) / ds);
  const sc = maxG > T.grad ? T.grad / maxG : 1; for (let i = 0; i < N; i++) hc[i] = mean + (hc[i] - mean) * sc;
  if (T.indoor) hc.fill(0);
  // Hindernisse / Strecken-Elemente
  const feats = [], FS = 0.5, NF = Math.ceil(L / FS) + 2, F = new Float32Array(NF);
  const jk = def.jumpK, wk = T.whoops;
  const straight = []; { let a = -1; for (let i = 0; i <= N; i++) { const ok = i < N && Math.abs(ks[i]) < 0.016; if (ok && a < 0) a = i; if (!ok && a >= 0) { straight.push([a * ds, (i - 1) * ds]); a = -1; } } }
  const featDefs = {
    table: () => { const H = 1.5 + r() * 0.9, Lr = 8.5 + r() * 2, Tp = 8 + r() * 8, Ld = 9 + r() * 3; return { len: Lr + Tp + Ld, vd: 19, h: u => u < Lr ? H * Math.pow(u / Lr, 2) : u < Lr + Tp ? H : H * 0.5 * (1 + Math.cos(Math.PI * (u - Lr - Tp) / Ld)) }; },
    double: () => { const H = 1.5 + r() * 0.8, Lr = 8.5 + r() * 1.5, G = 8 + r() * 5, Hl = 0.7 + r() * 0.5, Ld = 11 + r() * 3; return { len: Lr + G + Ld, vd: 20, h: u => dbl(u, H, Lr, G, Hl, Ld, 0.5) }; },
    triple: () => { const H = 1.9 + r() * 0.7, Lr = 10 + r() * 1.5, G = 15 + r() * 4, Hl = 1.1 + r() * 0.5, Ld = 13 + r() * 3; return { len: Lr + G + Ld, vd: 22, h: u => dbl(u, H, Lr, G, Hl, Ld, 0.7) }; },
    rollers: () => { const n = 3 + Math.floor(r() * 4), Wl = 13 + r() * 3, A = 0.45 + r() * 0.3; return { len: n * Wl, vd: 20, h: u => A * Math.pow(Math.sin(Math.PI * u / Wl), 2) * (u < Wl * 0.5 || u > n * Wl - Wl * 0.5 ? 0.8 : 1) }; },
    whoops: () => { const n = 8 + Math.floor(r() * 7), Wl = 3.4 + r() * 0.6, A = 0.26 + r() * 0.12; return { len: n * Wl, vd: 15, h: u => A * (0.5 - 0.5 * Math.cos(TAU * u / Wl)) * sstep(0, Wl * 2, u) * sstep(0, Wl * 2, n * Wl - u) }; },
    hill: () => { const Lh = 24 + r() * 12, H = 1.3 + r() * 1.2; return { len: Lh, vd: 22, h: u => H * Math.pow(Math.sin(Math.PI * u / Lh), 2) }; }
  };
  const placeOn = (straightList, only) => {
    for (const [a, b] of straightList) {
    let pos = a + 14; const endS = b - 12; let firstOnStraight = true;
    // Startbereich freihalten: s in [-40, 20]
    while (pos < endS - 20) {
      const startZone = pos > L - 60 || pos < 30; if (startZone) { pos += 8; continue; }
      const remain = endS - pos, roll = r();
      let ty = null;
      if (firstOnStraight && b - a > 70 && !only && r() < Math.min(0.95, 0.62 + jk * 0.5)) {
        const opts = ['table', 'double', 'hill', 'table']; if (def.diff >= 3) opts.push('triple', 'double'); const pk = opts[Math.floor(r() * opts.length)];
        const need = { table: 48, double: 52, triple: 66, hill: 36 }[pk]; if (remain > need) ty = pk;
      }
      firstOnStraight = false;
      if (ty) { /* Sprung gewählt */ }
      else if (roll < 0.30 * wk && remain > 34) ty = 'whoops';
      else if (roll < 0.30 * wk + 0.20 * jk && remain > 45) ty = 'table';
      else if (roll < 0.30 * wk + 0.38 * jk && remain > 50) ty = 'double';
      else if (roll < 0.30 * wk + 0.44 * jk && remain > 65 && def.diff >= 3) ty = 'triple';
      else if (roll < 0.30 * wk + 0.58 * jk && remain > 50) ty = 'rollers';
      else if (roll < 0.30 * wk + 0.70 * jk && remain > 30) ty = 'hill';
      if (ty && only && only.indexOf(ty) < 0) ty = null;
      if (!ty) { pos += 22; continue; }
      const f = featDefs[ty](); if (pos + f.len > endS) { pos += 15; continue; }
      if (ty === 'table' || ty === 'double' || ty === 'triple' || ty === 'hill') { let km = 0; for (let q = Math.floor((pos - 10) / ds); q <= Math.ceil((pos + f.len + 28) / ds); q++) km = Math.max(km, Math.abs(ks[((q % N) + N) % N])); if (km > 0.010) { pos += 10; continue; } }
      feats.push({ type: ty, s0: pos, s1: pos + f.len, vd: f.vd, len: f.len });
      for (let u = 0; u <= f.len; u += FS) { const idx = Math.floor((pos + u) / FS); if (idx < NF) F[idx] = f.h(u); }
      pos += f.len + 14 + r() * 24;
    }
    }
  };
  placeOn(straight);
  if (feats.length < 3) { const st2 = []; { let a2 = -1; for (let i = 0; i <= N; i++) { const ok2 = i < N && Math.abs(ks[i]) < 0.03; if (ok2 && a2 < 0) a2 = i; if (!ok2 && a2 >= 0) { st2.push([a2 * ds, (i - 1) * ds]); a2 = -1; } } } placeOn(st2.filter(z => z[1] - z[0] > 40), ['whoops']); }
  // Sand-/Matsch-Welligkeit
  const nz = makeNoise(def.seed + 99);
  if (def.type === 'sand' || def.type === 'desert' || def.type === 'mud' || def.type === 'snow') {
    const amp = def.type === 'mud' ? 0.22 : 0.3;
    for (let i = 0; i < NF; i++) { const s = i * FS; if (s > L - 40 || s < 20) continue; let inF = false; for (const f of feats) if (s >= f.s0 - 6 && s <= f.s1 + 6) { inF = true; break; } if (!inF) F[i] += nz(s * 0.07, 3.3) * amp * (0.5 + 0.5 * nz(s * 0.02, 9)); }
  }
  // Geschwindigkeitsprofil für KI
  const gripK = SURF[SURF_OF[T.surf]].grip / 1.12, aLat = 9.5 * Math.min(1, gripK * 1.05), vTop = def.type === 'indoor' ? 21 : (def.type === 'training' ? 26 : 33);
  const vmax = new Float32Array(N);
  for (let i = 0; i < N; i++) vmax[i] = Math.min(vTop, Math.sqrt(aLat / Math.max(Math.abs(ks[i]), 1e-4)));
  for (const f of feats) {
    const i0 = Math.max(0, Math.floor((f.s0 - 22) / ds)), i1 = Math.min(N - 1, Math.ceil(f.s1 / ds));
    for (let i = i0; i <= i1; i++) vmax[i] = Math.min(vmax[i], f.vd + 1.5);
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = N * 2 - 1; i >= 0; i--) { const a = i % N, b = (i + 1) % N; vmax[a] = Math.min(vmax[a], Math.sqrt(vmax[b] * vmax[b] + 2 * 9 * ds)); }
    for (let i = 0; i < N * 2; i++) { const a = i % N, b = (i + 1) % N; vmax[b] = Math.min(vmax[b], Math.sqrt(vmax[a] * vmax[a] + 2 * 6.5 * ds)); }
  }
  // Hash
  const CELL = 16, hash = new Map(); const key = (a, b) => a * 8192 + b;
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  for (let i = 0; i < N; i++) { minX = Math.min(minX, X[i]); maxX = Math.max(maxX, X[i]); minZ = Math.min(minZ, Z[i]); maxZ = Math.max(maxZ, Z[i]); }
  const gx0 = minX - 40, gz0 = minZ - 40;
  for (let i = 0; i < N; i++) { const k = key(Math.floor((X[i] - gx0) / CELL), Math.floor((Z[i] - gz0) / CELL)); let a = hash.get(k); if (!a) { a = []; hash.set(k, a); } a.push(i); }
  const trk = {
    def, T, N, ds, L, X, Z, TX, TZ, ks, hc, F, FS, feats, vmax, hw: T.hw + (custom && custom.hw ? 0 : 0), bounds: { minX, maxX, minZ, maxZ }, psi,
    // Höhe der Streckenmitte bei s
    centerH(s) {
      s = ((s % L) + L) % L; const f = s / ds, i = Math.floor(f), t = f - i, a = hc[i % N], b = hc[(i + 1) % N];
      const g = s / FS, j = Math.floor(g), u = g - j; return a + (b - a) * t + F[j] * (1 - u) + F[Math.min(j + 1, NF - 1)] * u;
    },
    bankTilt(s) { s = ((s % L) + L) % L; const f = s / ds, i = Math.floor(f), t = f - i; const k = ks[i % N] * (1 - t) + ks[(i + 1) % N] * t; const lim = T.indoor ? 0.3 : 0.2; return clamp(k * (T.indoor ? 22 : 17), -lim, lim); },
    at(s, out) { // Punkt/Richtung bei s
      s = ((s % L) + L) % L; const f = s / ds, i = Math.floor(f) % N, j = (i + 1) % N, t = f - Math.floor(f);
      out = out || {}; out.x = X[i] + (X[j] - X[i]) * t; out.z = Z[i] + (Z[j] - Z[i]) * t;
      let tx = TX[i] + (TX[j] - TX[i]) * t, tz = TZ[i] + (TZ[j] - TZ[i]) * t; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
      out.tx = tx; out.tz = tz; out.nx = tz; out.nz = -tx; out.psi = Math.atan2(tx, tz); out.k = ks[i] * (1 - t) + ks[j] * t; out.y = trk.centerH(s); out.s = s; return out;
    },
    // nächster Punkt: Ergebnis in o {i,s,d,lat}; hint = Index (Suche lokal ±win)
    near(x, z, o, hint, win) {
      let bi = -1, bd = 1e18;
      if (hint != null && hint >= 0) {
        const w = win || 40;
        for (let d = -w; d <= w; d++) { const i = ((hint + d) % N + N) % N, dx = x - X[i], dz = z - Z[i], dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; bi = i; } }
      } else {
        const cx = Math.floor((x - gx0) / CELL), cz = Math.floor((z - gz0) / CELL);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const arr = hash.get(key(cx + a, cz + b)); if (!arr) continue; for (let q = 0; q < arr.length; q++) { const i = arr[q], dx = x - X[i], dz = z - Z[i], dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; bi = i; } } }
        if (bi < 0) { for (let i = 0; i < N; i++) { const dx = x - X[i], dz = z - Z[i], dd = dx * dx + dz * dz; if (dd < bd) { bd = dd; bi = i; } } }
      }
      // Projektion auf Segmente (bi-1,bi) und (bi,bi+1)
      let bestD = 1e18, bs = 0, bl = 0;
      for (let sgm = -1; sgm <= 0; sgm++) {
        const j = ((bi + sgm) % N + N) % N, k = (j + 1) % N, ax = X[j], az = Z[j], ex = X[k] - ax, ez = Z[k] - az, ll = ex * ex + ez * ez || 1;
        let t = ((x - ax) * ex + (z - az) * ez) / ll; t = clamp(t, 0, 1);
        const qx = ax + ex * t, qz = az + ez * t, dx = x - qx, dz = z - qz, dd = dx * dx + dz * dz;
        if (dd < bestD) { bestD = dd; bs = ((j + t) * ds); const l = Math.sqrt(ll); bl = (dx * (ez / l) + dz * (-ex / l)); }
      }
      o.i = bi; o.s = ((bs % L) + L) % L; o.d = Math.sqrt(bestD); o.lat = bl; return true;
    },
    featureAt(s) { for (const f of feats) if (s >= f.s0 - 2 && s <= f.s1 + 2) return f; return null; }
  };
  return trk;
}
