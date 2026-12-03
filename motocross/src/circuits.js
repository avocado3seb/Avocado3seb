// Rundstrecken-Generator: gerundetes Polygon mit langer Startgeraden, Bermen, Sprüngen, Whoops …
// Wird für Karriere-Strecken, Trainingskurse und (Zufalls-)Strecken im Editor genutzt.
import { RNG, clamp, lerp, smoothstep, TAU } from './util.js';
import { buildPath, baseHeight, groundHeight } from './world.js';
import { S } from './surfaces.js';

export const STYLES = {
  mx: { label: 'Motocross', width: [4.6, 5.6], jumpDensity: 1.0, whoops: 1.0, tight: 1.0 },
  sx: { label: 'Supercross', width: [4.0, 4.8], jumpDensity: 1.7, whoops: 1.3, tight: 1.2 },
  enduro: { label: 'Endurocross', width: [3.0, 3.8], jumpDensity: 0.6, whoops: 0.4, tight: 1.5, obstacles: true },
  night: { label: 'Nacht-GP', width: [4.8, 5.6], jumpDensity: 1.1, whoops: 0.8, tight: 1.0 },
  sand: { label: 'Sandrennen', width: [5.2, 6.4], jumpDensity: 0.9, whoops: 1.4, tight: 0.8 },
  train: { label: 'Training', width: [3.6, 4.2], jumpDensity: 0.4, whoops: 0.4, tight: 1.6 },
  forest: { label: 'Waldstrecke', width: [3.4, 4.2], jumpDensity: 0.7, whoops: 0.6, tight: 1.5, obstacles: true },
  mountain: { label: 'Bergstrecke', width: [4.0, 5.0], jumpDensity: 0.8, whoops: 0.7, tight: 1.3 },
  desert: { label: 'Wüstenstrecke', width: [5.4, 6.6], jumpDensity: 1.0, whoops: 1.5, tight: 0.8 },
  ultra: { label: 'Ultra Speedway', width: [9, 12], jumpDensity: 0.8, whoops: 1.0, tight: 0.55 },
  arena: { label: 'Indoor-Arena', width: [4.2, 5.0], jumpDensity: 1.9, whoops: 1.4, tight: 1.3 },
};

function rotateClosed(P, i0) {
  const N = P.n - 1; const rot = (a) => { const b = new Float32Array(a.length); for (let i = 0; i < N; i++) b[i] = a[(i + i0) % N]; b[N] = b[0]; return b; };
  P.x = rot(P.x); P.z = rot(P.z); P.h = rot(P.h); P.ang = rot(P.ang); P.curv = rot(P.curv); P.hw = rot(P.hw); P.bank = rot(P.bank);
  for (let i = 0; i <= N; i++) P.s[i] = i * P.spacing;
}
export const idxAtS = (P, s) => clamp(Math.round(((s % P.len) + P.len) % P.len / P.spacing), 0, P.n - 1);

// Polygon mit gerundeten Ecken. R = grober Radius, len = gewünschte Rundenlänge (Näherung)
export function genCircuit(seed, cx, cz, R, o = {}) {
  const rng = new RNG(seed); const style = STYLES[o.style || 'mx'] || STYLES.mx;
  let best = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const m = o.corners || 7 + rng.int(4);
    const V = [];
    const rot0 = rng.range(0, TAU);
    for (let k = 0; k < m; k++) {
      const th = rot0 + (k / m) * TAU + rng.range(-0.22, 0.22) * (TAU / m);
      let r = R * (0.55 + 0.45 * rng.next()); if (k % 3 === 1) r *= 0.72;
      V.push([cx + Math.sin(th) * r * 1.12, cz + Math.cos(th) * r * 0.92]);
    }
    // längste Kante → Start
    let li = 0, ll = 0; for (let k = 0; k < m; k++) { const a = V[k], b = V[(k + 1) % m]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > ll) { ll = d; li = k; } }
    const order = []; for (let k = 0; k < m; k++) order.push(V[(li + 1 + k) % m]); // Kante endet an order[0]
    const raw = []; const f0 = (0.2 + 0.07 * rng.next()) / style.tight;
    for (let k = 0; k < m; k++) {
      const p = order[k], pa = order[(k - 1 + m) % m], pb = order[(k + 1) % m];
      const da = Math.hypot(pa[0] - p[0], pa[1] - p[1]), db = Math.hypot(pb[0] - p[0], pb[1] - p[1]);
      // Spitzwinkligkeit → engere Kehre
      const ux = (pa[0] - p[0]) / da, uz = (pa[1] - p[1]) / da, vx = (pb[0] - p[0]) / db, vz = (pb[1] - p[1]) / db;
      const cosA = ux * vx + uz * vz; const f = f0 * (cosA > 0.3 ? 0.62 : 1) * (0.9 + 0.3 * ((k * 7) % 3) / 2);
      const fa = Math.min(f, 55 / da + 0.04), fb = Math.min(f, 55 / db + 0.04);
      raw.push([p[0] + (pa[0] - p[0]) * Math.max(fa, 0.09), p[1] + (pa[1] - p[1]) * Math.max(fa, 0.09)]);
      raw.push([p[0] + (pb[0] - p[0]) * Math.max(fb, 0.09), p[1] + (pb[1] - p[1]) * Math.max(fb, 0.09)]);
    }
    const ordered = raw; // beginnt mit der Kehre von order[0] (Ende der langen Startgeraden) – Start wird später gesetzt
    const P = buildPath(ordered, { closed: true, spacing: 3, kind: 'track', smooth: o.flat ? 14 : 7, passes: 3, slopeMax: 0.16, flatH: o.flatH, hw: 5, bank: o.bank ?? 7, berm: o.berm ?? 1, shoulder: 6, prio: 5, surf: o.surf ?? S.HARD, surf2: o.surf2 ?? -1, rough: o.rough ?? 0.02, name: o.name, region: o.region, style: o.style || 'mx' });
    let maxK = 0; for (let i = 0; i < P.n; i++) maxK = Math.max(maxK, Math.abs(P.curv[i]));
    best = P; if (maxK < 0.17 && P.len > (o.minLen || 900)) break;
    R *= 1.12;
  }
  const P = best;
  // Startposition: Mitte der längsten Geraden (|Krümmung| klein)
  const N = P.n - 1; let bi = 0, bl = 0, run = 0, rs = 0;
  for (let i = 0; i < 2 * N; i++) { const q = i % N; if (Math.abs(P.curv[q]) < 0.008) { if (run === 0) rs = i; run++; if (run > bl) { bl = run; bi = rs; } } else run = 0; }
  const i0 = (bi + Math.floor(Math.min(bl * 0.5, 40))) % N; // Start nahe Geradenanfang, aber mit Anlauf
  rotateClosed(P, i0);
  const wMin = style.width[0], wMax = style.width[1];
  const startW = o.startHW ?? 7.6;
  for (let i = 0; i < P.n; i++) {
    const s = P.s[i]; const sb = P.len - s; // Abstand vor der Ziellinie
    const wide = Math.max(1 - smoothstep(60, 190, s), smoothstep(P.len - 70, P.len - 5, s));
    const base = lerp(wMin, wMax, 0.5 + 0.5 * Math.sin(s * 0.013 + seed));
    P.hw[i] = lerp(base, startW, wide);
  }
  P.hw[N] = P.hw[0];
  // Features entlang der Strecke
  const feats = [], jumps = []; const isSand = (o.surf === S.SAND);
  const surfJ = o.surf === S.SAND ? S.SAND : o.surf === S.MUD ? S.LOOSE : o.surf === S.SNOW ? S.SNOW : o.surf === S.ASH ? S.ASH : S.HARD;
  const straight = (s0, len) => { const a = idxAtS(P, s0), b = Math.ceil(len / P.spacing); for (let k = 0; k <= b; k++) { if (Math.abs(P.curv[(a + k) % N]) > 0.0085) return false; } return true; };
  const place = (k, s, ext) => {
    const i = idxAtS(P, s); const f = { k, x: P.x[i], z: P.z[i], a: P.ang[i], W: P.hw[i] * 1.7, surf: surfJ, track: true, e: 1.2, ...ext };
    feats.push(f); return f;
  };
  let s = 170; const end = P.len - 130; const dens = style.jumpDensity;
  while (s < end) {
    const r = rng.next();
    let reach = 0, f = null;
    if (r < 0.34 * dens && straight(s, 60)) { // Tabletop / Double
      const t = rng.next();
      if (t < 0.4) { const L = rng.range(15, 24), H = rng.range(1.5, 2.6); f = place('table', s, { L, H }); reach = L; jumps.push({ s0: s, s1: s + L, k: 'table', H, L, G: 0, safe: true }); }
      else if (t < 0.85) { const L = rng.range(7, 9), H = rng.range(1.8, 2.5), G = rng.range(9, 14); f = place('dbl', s, { L, H, G }); reach = L + G + f.La; jumps.push({ s0: s, s1: s + L + G + 4, k: 'dbl', H, L, G, safe: false }); }
      else { const L = rng.range(8, 9.5), H = rng.range(2.2, 2.8), G = rng.range(11, 14), G2 = rng.range(9, 12); f = place('tri', s, { L, H, G, G2, Hl: H * 0.9 }); reach = L + G + f.La + G2 + 14; jumps.push({ s0: s, s1: s + L + G + 6, k: 'tri', H, L, G, safe: false }); }
    } else if (r < 0.55 * dens + 0.1 && straight(s, 55)) {
      const L = rng.range(3.8, 4.8) * (isSand ? 1.15 : 1), N = 6 + rng.int(7), H = rng.range(0.26, 0.46) * (isSand ? 1.2 : 1);
      f = place('whoops', s, { L, N, H }); reach = L * N; jumps.push({ s0: s, s1: s + L * N, k: 'whoops', H, L, G: 0, safe: true, rough: true });
    } else if (r < 0.7 * dens + 0.12 && straight(s, 40)) {
      const L = rng.range(8, 12), H = rng.range(1.5, 2.4); f = place('step', s, { L, H }); reach = L + 4; jumps.push({ s0: s, s1: s + L + 4, k: 'step', H, L, G: 0, safe: true });
    } else if (r < 0.8 * dens + 0.15 && straight(s, 45)) {
      const L = rng.range(7, 11), N = 5 + rng.int(4), H = rng.range(0.9, 1.5); f = place('rollers', s, { L, N, H }); reach = L * N; jumps.push({ s0: s, s1: s + L * N, k: 'rollers', H, L, G: 0, safe: true });
    } else if (style.obstacles && straight(s, 25)) {
      f = place('log', s, { L: 2, H: rng.range(0.4, 0.8), W: P.hw[idxAtS(P, s)] * 1.8 }); reach = 6;
      feats.push({ k: 'log', x: f.x + Math.sin(f.a) * 5, z: f.z + Math.cos(f.a) * 5, a: f.a, L: 2, H: 0.55, W: P.hw[idxAtS(P, s)] * 1.8, surf: surfJ, track: true });
    }
    s += reach > 0 ? reach + rng.range(26, 62) : rng.range(14, 34);
  }
  P.meta = { jumps, style: o.style || 'mx', night: !!o.night, flatH: o.flatH ?? null, seed, laps: 3, startS: 0, len: P.len, lapTarget: P.len };
  return { path: P, feats };
}
