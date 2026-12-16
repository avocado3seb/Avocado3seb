// Weltgenerator: Trails, Rundstrecken, Trainingsanlage, Sprünge, versteckte Bereiche, POIs, Objekte.
// Deterministisch (Seed) → identisches Ergebnis im Hauptthread und in den Terrain-Workern.
import { RNG, clamp, lerp, smoothstep, TAU, hashStr, noise2 } from './util.js';
import { W, REGIONS, NREG, SEED, VOLCANO, buildPath, baseHeight, groundHeight, resetWorld, regionAt, sampleHeight, FeatureSet } from './world.js';
import { genCircuit, STYLES, idxAtS } from './circuits.js';
import { S } from './surfaces.js';

// 10 Strecken je Region = 100 Strecken. Slots: 0–2 klassische Kurse, 3–6 regionale Themenstrecken, 7 Trainingskurs, 8 Nachtrennen (Flutlicht), 9 Indoor-Arena (Halle)
const CIRCUIT_NAMES = [
  ['Sonnental', ['Sunny Hills MX', 'Dirtville GP', 'Akademie-Ring', 'Sonnenhang Cross', 'Wiesengrund SX', 'Lerchenfeld MX', 'Hügelland Enduro', 'Junior-Trainingsplatz', 'Sunny Night Lights', 'Sonnental Indoor-Arena']],
  ['Nebelforst', ['Fogwood Mudder', 'Tannenschlucht', 'Wurzelpfad-Cross', 'Tannenwald-Cross', 'Moosgrund Forest Run', 'Nebelpfad Enduro', 'Harzbach MX', 'Forst-Trainingsareal', 'Nebelnacht GP', 'Waldhalle Indoor-Arena']],
  ['Dünenmeer', ['Sandstorm Raceway', 'Dünenkamm GP', 'Oasen-Loop', 'Dünenrausch MX', 'Wüstenkönig GP', 'Karawanen-Loop', 'Mirage Raceway', 'Sandkasten-Training', 'Wüsten-Nachtrennen', 'Oasen Indoor-Arena']],
  ['Kupfercanyon', ['Copper Canyon MX', 'Mesa Run', 'Rotfels-Ring', 'Canyon Express', 'Rotstein MX', 'Schluchten-Enduro', 'Adlerhorst Run', 'Mesa-Trainingsfeld', 'Canyon Night GP', 'Kupferhalle Indoor-Arena']],
  ['Eisgipfel', ['Gletscher-GP', 'Schneekamm MX', 'Frostbiss-Ring', 'Gipfelsturm MX', 'Lawinenhang GP', 'Eiszapfen-Enduro', 'Kristallpass Run', 'Schneefeld-Training', 'Polarnacht GP', 'Eispalast Indoor-Arena']],
  ['Granitbruch', ['Quarry Crusher', 'Steinbruch-Cross', 'Schotter-GP', 'Felsbrocken MX', 'Sprengloch GP', 'Kalkwerk-Enduro', 'Schieferkamm Run', 'Geröll-Trainingspark', 'Steinbruch Night GP', 'Granit-Dome Indoor-Arena']],
  ['Salzküste', ['Brandung-GP', 'Strandkante MX', 'Klippen-Run', 'Möwenbucht MX', 'Dünenstrand GP', 'Leuchtturm-Enduro', 'Hafenmole Run', 'Strand-Trainingsplatz', 'Hafen-Nachtrennen', 'Küstenhalle Indoor-Arena']],
  ['Moorland', ['Moorsumpf-Cross', 'Torfstich-GP', 'Seenpfad MX', 'Nebelmoor MX', 'Schilfmeer GP', 'Torfwald-Enduro', 'Fenn-Pfad Run', 'Moor-Trainingsgelände', 'Irrlicht Night GP', 'Moorhalle Indoor-Arena']],
  ['Aschenfeld', ['Vulkan-GP', 'Ascheregen MX', 'Kraterrand-Run', 'Lavastrom MX', 'Schlot GP', 'Basalt-Enduro', 'Aschesturm Run', 'Asche-Trainingsfeld', 'Glutnacht GP', 'Vulkan-Dome Indoor-Arena']],
  ['Lichterstadt', ['Neon Night GP', 'Stadion-Supercross', 'Skyline Arena', 'Downtown Supercross', 'Hafenviertel SX', 'Industriepark MX', 'Skyscraper Rhythm SX', 'Stadt-Trainingshalle', 'Midnight City GP', 'Metropol Indoor-Arena']],
];
const CIRCUIT_STYLE = [
  ['mx', 'mx', 'train', 'mx', 'sx', 'mx', 'enduro'], ['mx', 'enduro', 'mx', 'forest', 'forest', 'enduro', 'mx'], ['sand', 'sand', 'mx', 'sand', 'desert', 'sand', 'desert'], ['mx', 'mx', 'enduro', 'desert', 'mx', 'enduro', 'desert'], ['mx', 'mx', 'enduro', 'mountain', 'mx', 'enduro', 'mountain'],
  ['enduro', 'mx', 'mx', 'mountain', 'mx', 'enduro', 'mountain'], ['sand', 'mx', 'mx', 'sand', 'mx', 'enduro', 'sand'], ['mx', 'enduro', 'mx', 'mx', 'forest', 'enduro', 'mx'], ['mx', 'mx', 'enduro', 'mountain', 'mx', 'enduro', 'mountain'], ['night', 'sx', 'sx', 'sx', 'sx', 'mx', 'sx'],
];
// Größe (Radius), Mindestlänge, Freischalt-Klasse je Slot
const SLOT_DEF = [
  { R: 190, minLen: 950, tier: 0 }, { R: 180, minLen: 900, tier: 0 }, { R: 165, minLen: 800, tier: 0 }, { R: 155, minLen: 760, tier: 1 }, { R: 150, minLen: 740, tier: 1 }, { R: 145, minLen: 720, tier: 1 }, { R: 140, minLen: 700, tier: 2 },
  { R: 120, minLen: 520, tier: 0 }, { R: 135, minLen: 640, tier: 2 }, { R: 105, minLen: 480, tier: 3 },
];
const TRAIL_NAMES_A = ['Adler', 'Bussard', 'Fuchs', 'Dachs', 'Hirsch', 'Luchs', 'Falken', 'Wolfs', 'Raben', 'Eulen', 'Bären', 'Marder', 'Rehkitz', 'Hasen', 'Otter', 'Elch', 'Wiesel', 'Gämsen'];
const TRAIL_NAMES_B = ['pfad', 'trail', 'kamm', 'schleife', 'rinne', 'weg', 'steig', 'runde', 'abfahrt', 'rücken', 'sprung', 'tour'];

const zones = []; // {x,z,r} – hier keine Trails
const inZone = (x, z, m = 0) => { for (const q of zones) { const d = Math.hypot(x - q.x, z - q.z); if (d < q.r + m) return true; } return false; };
function addZone(x, z, r) { zones.push({ x, z, r }); }
const rid = (x, z) => regionAt(x, z);

// flachste Stelle in Region finden
function findFlat(rng, reg, radius, tries = 60, minH = 4, margin = 0, spread = 0.62) {
  const R = REGIONS[reg]; let best = null, bv = 1e9;
  for (let t = 0; t < tries; t++) {
    const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * R.s * spread;
    const x = R.cx + Math.cos(a) * d, z = R.cz + Math.sin(a) * d;
    if (rid(x, z) !== reg || inZone(x, z, radius + margin)) continue;
    let mn = 1e9, mx = -1e9, ok = true;
    for (let k = 0; k < 12; k++) {
      const aa = (k / 12) * TAU, px = x + Math.cos(aa) * radius, pz = z + Math.sin(aa) * radius; const h = baseHeight(px, pz);
      if (h < minH) { ok = false; break; } mn = Math.min(mn, h); mx = Math.max(mx, h);
    }
    const hc = baseHeight(x, z); if (hc < minH) ok = false;
    if (!ok) continue; const v = mx - mn; if (v < bv) { bv = v; best = { x, z, h: (mn + mx) / 2, v }; }
  }
  return best;
}
const obj = (t, x, z, a, extra = {}) => { const o = { t, x, z, a, y: groundHeight(x, z), ...extra }; W.objects.push(o); return o; };

// ------------------------------------------------------------------ Trails
function walkTrail(rng, reg, x, z, a, steps, step) {
  const pts = [[x, z]]; let h0 = groundHeight(x, z), turn = rng.range(-0.04, 0.04);
  for (let i = 0; i < steps; i++) {
    turn = clamp(turn * 0.92 + rng.range(-0.05, 0.05), -0.14, 0.14);
    let bestC = 1e9, bx = 0, bz = 0, ba = a, bh = h0;
    for (const da of [-0.45, -0.22, 0, 0.22, 0.45]) {
      const a2 = a + turn + da, nx = x + Math.sin(a2) * step, nz = z + Math.cos(a2) * step; const h2 = groundHeight(nx, nz);
      const slope = Math.abs(h2 - h0) / step;
      let c = slope * 7 + Math.abs(da) * 0.7 + rng.next() * 0.25;
      if (h2 < 1.2) c += 12; if (inZone(nx, nz, 12)) c += 14; if (rid(nx, nz) !== reg) c += 1.4;
      if (Math.abs(nx) > 3500 || Math.abs(nz) > 3500) c += 20;
      if (c < bestC) { bestC = c; bx = nx; bz = nz; ba = a2; bh = h2; }
    }
    if (bestC > 11) break;
    x = bx; z = bz; a = ba; h0 = bh; pts.push([x, z]);
  }
  return pts;
}
function loopTrail(rng, reg, cx, cz, r) {
  const n = 9 + rng.int(5), pts = []; const a0 = rng.range(0, TAU); const ra = [];
  for (let k = 0; k < n; k++) ra.push(r * rng.range(0.6, 1.25));
  for (let k = 0; k < n; k++) { const a = a0 + (k / n) * TAU; pts.push([cx + Math.cos(a) * ra[k], cz + Math.sin(a) * ra[k] * 0.8]); }
  for (const p of pts) { if (baseHeight(p[0], p[1]) < 1.5 || inZone(p[0], p[1], 10)) return null; }
  return pts;
}

const FEAT_PREF = [
  ['kick', 'table', 'dbl', 'rollers', 'whoops'], ['log', 'bump', 'kick', 'whoops', 'log'], ['kick', 'dbl', 'rollers', 'whoops'], ['gap', 'dbl', 'step', 'table'], ['kick', 'drop', 'kick'],
  ['step', 'drop', 'bump', 'kick'], ['table', 'kick', 'dbl', 'rollers'], ['log', 'bump', 'rollers', 'whoops'], ['kick', 'dbl', 'drop', 'whoops'], ['table', 'dbl', 'whoops', 'kick'],
];
function featParams(rng, k, reg) {
  switch (k) {
    case 'kick': return { k, L: rng.range(5, 10), H: rng.range(1.2, 3.0), W: rng.range(2.6, 4.2) };
    case 'table': return { k, L: rng.range(14, 22), H: rng.range(1.5, 2.6), W: rng.range(3, 4.4) };
    case 'dbl': return { k, L: rng.range(6.5, 9), H: rng.range(1.8, 3.2), G: rng.range(9, 17), W: rng.range(3, 4.4) };
    case 'gap': return { k, L: rng.range(9, 13), H: rng.range(3.2, 5.0), G: rng.range(20, 32), D: 1.5, W: 4.4 };
    case 'step': return { k, L: rng.range(8, 12), H: rng.range(1.3, 2.4), W: 3.6 };
    case 'whoops': return { k, L: rng.range(3.6, 4.8), N: 5 + rng.int(6), H: rng.range(0.22, 0.42), W: 3.4 };
    case 'rollers': return { k, L: rng.range(7, 11), N: 4 + rng.int(4), H: rng.range(0.7, 1.3), W: 3.6 };
    case 'log': return { k, L: 1.2, H: rng.range(0.28, 0.55), W: 3.4 };
    case 'bump': return { k, H: rng.range(0.4, 0.9), W: rng.range(1.6, 3.2) };
    case 'drop': return { k, L: 8, H: rng.range(1.2, 2.6), W: 3.4 };
    default: return { k: 'kick', L: 7, H: 2, W: 3.4 };
  }
}
function featSurf(reg) { return [S.HARD, S.MUD, S.SAND, S.CLAY, S.SNOW, S.GRAVEL, S.SAND, S.MUD, S.ASH, S.HARD][reg]; }

function genTrails(rng) {
  let count = 0;
  for (let reg = 0; reg < NREG; reg++) {
    const R = REGIONS[reg]; const target = reg === 9 ? 18 : 32;
    let made = 0, guard = 0;
    while (made < target && guard++ < target * 14) {
      const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * R.s * 0.9; const x = R.cx + Math.cos(a) * d, z = R.cz + Math.sin(a) * d;
      if (rid(x, z) !== reg || baseHeight(x, z) < 2 || inZone(x, z, 20)) continue;
      const isLoop = rng.chance(0.32); let pts;
      if (isLoop) pts = loopTrail(rng, reg, x, z, rng.range(110, 320)); else { const step = rng.range(9, 13); pts = walkTrail(rng, reg, x, z, rng.range(0, TAU), 40 + rng.int(70), step); }
      if (!pts || pts.length < 8) continue;
      const hwv = rng.range(1.1, 1.8);
      const P = buildPath(pts, { closed: isLoop, spacing: 5, kind: 'trail', region: reg, surf: R.trail, surf2: -1, smooth: 3, passes: 2, slopeMax: 0.3, hw: hwv, bank: 3, shoulder: 3.4, rough: 0.06, name: `${rng.pick(TRAIL_NAMES_A)}${rng.pick(TRAIL_NAMES_B)} ${REGIONS[reg].name}`, id: 'tr' + count });
      if (P.len < 260) continue;
      W.stat.add(P); W.trails.push(P); made++; count++;
      // Features entlang des Trails
      const nF = Math.floor(P.len / (190 + rng.range(-40, 80)));
      let s = rng.range(70, 140);
      for (let k = 0; k < nF && s < P.len - 70; k++) {
        const kind = rng.pick(FEAT_PREF[reg]); const fp = featParams(rng, kind, reg); const i = idxAtS(P, s);
        let straight = true; for (let q = -3; q <= 12; q++) { const j = clamp(i + q, 0, P.n - 1); if (Math.abs(P.curv[j]) > 0.02) straight = false; }
        if (straight && groundHeight(P.x[i], P.z[i]) > 2) {
          const f = { ...fp, x: P.x[i], z: P.z[i], a: P.ang[i], surf: featSurf(reg), trail: P.id }; if (kind === 'gap' && P.len < 500) continue;
          W.feats.add(f);
        }
        s += rng.range(120, 260);
      }
    }
  }
}

// ------------------------------------------------------------------ Versteckte Sprünge & Orte
function genHidden(rng) {
  let n = 0;
  for (let reg = 0; reg < NREG; reg++) {
    const R = REGIONS[reg]; let made = 0, guard = 0; const target = 12;
    while (made < target && guard++ < 400) {
      const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * R.s * 0.85; const x = R.cx + Math.cos(a) * d, z = R.cz + Math.sin(a) * d;
      if (rid(x, z) !== reg || inZone(x, z, 30)) continue; const h = baseHeight(x, z); if (h < 3) continue;
      const e = 3; const gx = (baseHeight(x + e, z) - baseHeight(x - e, z)) / (2 * e), gz = (baseHeight(x, z + e) - baseHeight(x, z - e)) / (2 * e); const gl = Math.hypot(gx, gz);
      if (gl < 0.14 || gl > 0.55) continue;
      const dir = Math.atan2(-gx, -gz); // bergab
      // Anlauf: gerader Mini-Trail bergauf
      const runLen = rng.range(70, 130); const sx = x - Math.sin(dir) * runLen, sz = z - Math.cos(dir) * runLen;
      if (baseHeight(sx, sz) < 2) continue;
      const pts = [[sx, sz], [sx + Math.sin(dir) * runLen * 0.5 + Math.cos(dir) * rng.range(-6, 6), sz + Math.cos(dir) * runLen * 0.5 - Math.sin(dir) * rng.range(-6, 6)], [x - Math.sin(dir) * 3, z - Math.cos(dir) * 3]];
      const P = buildPath(pts, { closed: false, spacing: 4, kind: 'trail', region: reg, surf: R.trail, smooth: 2, slopeMax: 0.3, hw: 1.2, shoulder: 3, rough: 0.05, secret: true, name: 'Geheimer Anlauf', id: 'hd' + n });
      W.stat.add(P);
      const big = made % 4 === 3; const fp = big ? { k: 'dbl', L: 11, H: 3.6, G: rng.range(18, 26), W: 3.8, Hl: 3.0 } : { k: rng.pick(['kick', 'kick', 'dbl']), L: rng.range(7, 10), H: rng.range(2.2, 3.2), G: rng.range(10, 15), W: 3.4 };
      const f = W.feats.add({ ...fp, x, z, a: dir, surf: featSurf(reg), hid: true, hidId: n, reg });
      W.hidden.push({ id: n, x, z, a: dir, reg, name: `Versteckter Sprung ${n + 1}`, big, runX: sx, runZ: sz }); n++; made++;
    }
  }
}

// ------------------------------------------------------------------ Städte / Camps
function genTowns(rng) {
  // HQ in Sonnental
  const hq = findFlat(rng, 0, 150, 90, 8) || { x: 80, z: 80, h: 25 };
  W.hq = { x: hq.x, z: hq.z };
  W.feats.add({ k: 'plat', x: hq.x, z: hq.z, a: 0, L: 150, W: 150, round: true, H: hq.h + 0.2, e2: 50 }); addZone(hq.x, hq.z, 175);
  W.pois.push({ id: 'hq', type: 'hq', name: 'Dirtville – Hauptquartier', x: hq.x, z: hq.z, reg: 0 });
  const place = (t, dx, dz, a, ex = {}) => obj(t, hq.x + dx, hq.z + dz, a, { poi: ex.poi, ...ex });
  place('hall', 0, -42, 0, { w: 34, d: 22, h: 8, c: '#d8d4cc', n: 'Riesen-Garage', poi: 'garage', roof: '#b02b2b' });
  place('shop', 48, -12, -Math.PI / 2, { w: 18, d: 12, h: 5, c: '#cfd8e3', n: 'Teile-Shop', poi: 'shop', roof: '#2b5fb0' });
  place('shop', -48, -12, Math.PI / 2, { w: 18, d: 12, h: 5, c: '#e3d7cf', n: 'Fahrer-Ausstatter', poi: 'gear', roof: '#b0702b' });
  place('office', 30, 38, Math.PI, { w: 20, d: 12, h: 6, c: '#e8e8e2', n: 'Sponsoren-Büro', poi: 'sponsor', roof: '#2b8f55' });
  place('office', -30, 38, Math.PI, { w: 20, d: 12, h: 6, c: '#e2e8e8', n: 'Renn-Büro (Kalender)', poi: 'race', roof: '#8f2b8f' });
  place('hall', 74, 36, Math.PI * 0.75, { w: 22, d: 14, h: 6, c: '#cfcfcf', n: 'Händler (Showroom)', poi: 'dealer', roof: '#555' });
  place('washbay', -70, 40, 0, { w: 12, d: 10, h: 4, c: '#9ec8d8', n: 'Waschplatz', poi: 'wash', roof: '#335' });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; place('house', Math.cos(a) * 118, Math.sin(a) * 118, -a + Math.PI / 2, { w: 9 + (i % 3) * 2, d: 8, h: 5 + (i % 2), c: ['#e9dcc3', '#d9e3d1', '#e3cfcf', '#cfd8e3'][i % 4], roof: ['#a8452f', '#4f5c6a', '#7c4a2d'][i % 3] }); }
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + 0.2; place('lamp', Math.cos(a) * 95, Math.sin(a) * 95, 0); }
  // Camps in jeder Region
  for (let reg = 0; reg < NREG; reg++) {
    const rr = new RNG(SEED + reg * 977); const c = findFlat(rr, reg, 45, 70, 5, 40); if (!c) continue;
    W.feats.add({ k: 'plat', x: c.x, z: c.z, a: 0, L: 45, W: 45, round: true, H: c.h + 0.1, e2: 25 }); addZone(c.x, c.z, 70);
    const nm = REGIONS[reg].name; W.pois.push({ id: 'camp' + reg, type: 'camp', name: `${nm}-Camp`, x: c.x, z: c.z, reg });
    obj('shop', c.x + 14, c.z - 6, -Math.PI / 2, { w: 14, d: 10, h: 4.5, c: '#d6d2c6', n: `${nm}: Shop`, poi: 'shop', roof: '#8a4b2b' });
    obj('washbay', c.x - 14, c.z - 6, Math.PI / 2, { w: 10, d: 8, h: 3.6, c: '#a8c8d8', n: 'Waschplatz', poi: 'wash', roof: '#335' });
    obj('tent', c.x, c.z + 16, 0, { w: 12, d: 8, h: 4, c: '#c9482b', n: 'Fahrerlager', poi: 'garage' });
    obj('tent', c.x + 20, c.z + 14, 0.3, { w: 8, d: 6, h: 3.2, c: '#2b6bb0' }); obj('lamp', c.x + 8, c.z, 0); obj('lamp', c.x - 8, c.z, 0); obj('sign', c.x, c.z - 16, 0, { n: nm });
    for (let i = 0; i < 3; i++) obj('house', c.x + rr.range(-30, 30), c.z + rr.range(18, 34), rr.range(0, TAU), { w: 8, d: 7, h: 4.5, c: '#e0d6c4', roof: '#6a4a3a' });
    if (reg === 9) { obj('tower', c.x + 30, c.z + 8, 0, { w: 6, d: 6, h: 28, c: '#9aa3ad' }); }
  }
}

// ------------------------------------------------------------------ Rundstrecken (100 Stück)
// Kategorien (Filter in der Streckenauswahl)
export const TRACK_CATS = [['all', 'Alle'], ['ultra', 'Ultra'], ['pro', 'Profi'], ['sand', 'Sand'], ['mud', 'Schlamm'], ['forest', 'Wald'], ['mountain', 'Berg'], ['desert', 'Wüste'], ['snow', 'Schnee'], ['indoor', 'Indoor'], ['night', 'Nacht'], ['train', 'Training']];
const REG_CATS = [[], ['forest', 'mud'], ['desert', 'sand'], ['desert'], ['mountain', 'snow'], ['mountain'], ['sand'], ['mud'], ['mountain'], []];
function trackCats(reg, slot, style, night, indoor) {
  const c = new Set(REG_CATS[reg]);
  if (style === 'forest') c.add('forest'); if (style === 'mountain') c.add('mountain'); if (style === 'desert') c.add('desert'); if (style === 'sand') c.add('sand');
  if (night) c.add('night'); if (indoor) { c.add('indoor'); c.delete('snow'); c.delete('desert'); c.delete('mountain'); c.delete('forest'); c.delete('sand'); c.delete('mud'); }
  if (slot === 7) c.add('train');
  if (!indoor && slot !== 7 && (slot <= 1 || slot === 3 || slot === 8) && (style === 'mx' || style === 'sx' || style === 'night')) c.add('pro');
  if (reg === 9 && slot <= 6 && !indoor) c.add('pro');
  return [...c];
}
function genCircuits() {
  let id = 0;
  for (let reg = 0; reg < NREG; reg++) {
    for (let k = 0; k < 10; k++) {
      const def = SLOT_DEF[k]; const night = k === 8 || (reg === 9 && k === 0); const indoor = k === 9; const train = k === 7;
      const style = indoor ? 'arena' : train ? 'train' : night ? 'night' : CIRCUIT_STYLE[reg][k];
      const flat = style === 'sx' || style === 'arena' || night; const surf = indoor ? S.CLAY : REGIONS[reg].trail;
      const name = CIRCUIT_NAMES[reg][1][k]; let done = null;
      for (let attempt = 0; attempt < 70 && !done; attempt++) {
        const rr = new RNG(SEED * 3 + reg * 131 + k * 17 + attempt * 7919); const Rc = def.R * (reg === 9 ? 0.86 : 1) * Math.max(0.62, 1 - 0.05 * Math.floor(attempt / 6)); const spread = 0.62 + 0.34 * Math.min(1, attempt / 20);
        const fl = findFlat(rr, reg, Rc * 1.2, 36, attempt > 36 ? 1.3 : 4, 8, spread); if (!fl) continue;
        const { path, feats } = genCircuit(SEED + reg * 71 + k * 13 + attempt * 5, fl.x, fl.z, Rc, { style, surf, surf2: surf === S.HARD ? S.LOOSE : -1, name, region: reg, flatH: flat ? fl.h : undefined, flat, night, minLen: def.minLen * (reg === 9 ? 0.85 : 1), startHW: 7.8 });
        // Kollision mit bereits belegten Zonen / Wasser prüfen
        let ok = true, ext = 0; for (let i = 0; i < path.n && ok; i += 5) { if (inZone(path.x[i], path.z[i], 14) || (!flat && baseHeight(path.x[i], path.z[i]) < 1.2)) ok = false; ext = Math.max(ext, Math.hypot(path.x[i] - fl.x, path.z[i] - fl.z)); }
        if (!ok) continue; done = { path, feats, fl, ext, Rc };
      }
      if (!done) continue;
      const { path, feats, fl, ext } = done;
      if (flat) W.feats.add({ k: 'plat', x: fl.x, z: fl.z, a: 0, L: ext + (indoor ? 70 : 38), W: ext + 38, round: true, H: fl.h, e2: 55 });
      path.id = 'ci' + id; path.circuitId = id; path.night = night || indoor; path.indoor = indoor; path.reg = reg; path.name = name; path.rating = 1 + reg * 0.1; path.slot = k; path.tier = def.tier; path.cats = trackCats(reg, k, style, night || indoor, indoor); path.styleKey = style; path.surfMain = surf;
      W.stat.add(path); W.circuits.push(path);
      for (const f of feats) { f.surf = f.surf ?? S.HARD; W.feats.add(f); }
      addZone(fl.x, fl.z, ext + 24);
      path.center = [fl.x, fl.z]; path.radius = ext + 20; if (indoor) path.meta.indoor = true;
      W.pois.push({ id: path.id, type: 'track', name, x: path.x[0], z: path.z[0], reg, style: indoor ? 'indoor' : night ? 'night' : style, circuit: id, len: path.len });
      id++;
    }
  }
}

// ------------------------------------------------------------------ Trainingsanlage (Rennakademie)
export const TRAIN = { x: 0, z: 0, r: 330, lessons: [], zones: [] };
function genTraining() {
  const rng = new RNG(SEED + 4242);
  const c = findFlat(rng, 0, 300, 120, 8, 60) || { x: -500, z: 300, h: baseHeight(-500, 300) };
  TRAIN.x = c.x; TRAIN.z = c.z; TRAIN.h = c.h;
  W.feats.add({ k: 'plat', x: c.x, z: c.z, a: 0, L: 330, W: 330, round: true, H: c.h, e2: 70 }); addZone(c.x, c.z, 400);
  W.pois.push({ id: 'academy', type: 'train', name: 'Rennakademie – Trainingsanlage', x: c.x, z: c.z - 250, reg: 0 });
  const L = (id, name, type, x, z, r, extra = {}) => { const o = { id, name, type, x: c.x + x, z: c.z + z, r, ...extra }; TRAIN.lessons.push(o); return o; };
  const f = (k, x, z, a, p) => W.feats.add({ k, x: c.x + x, z: c.z + z, a, surf: S.HARD, e: 1.2, train: true, ...p });
  // Sprungpark (Nordwest): fünf Linien mit wachsender Schwierigkeit
  const a0 = 0; // Richtung +z
  for (let i = 0; i < 5; i++) {
    const x = -250 + i * 22; const H = [1.0, 1.6, 2.1, 2.7, 3.4][i];
    f('kick', x, -250, a0, { L: 6 + i, H, W: 3.4 });
    f(i < 2 ? 'table' : 'dbl', x, -215, a0, i < 2 ? { L: 16 + i * 3, H: 1.4 + i * 0.5, W: 3.6 } : { L: 7 + i * 0.8, H: 2.0 + i * 0.5, G: 9 + i * 3, W: 3.6 });
    f('tri', x + 0, -140, a0, { L: 8, H: 2.2 + i * 0.3, G: 12 + i, G2: 10, W: 3.6, Hl: 2 + i * 0.3 });
  }
  L('jump1', 'Sprung: Kicker (Weite 15 m)', 'jump', -250 + 0 * 22, -250 + 10, 12, { goal: 15 });
  L('jump2', 'Sprung: Double (Weite 25 m)', 'jump', -250 + 3 * 22, -215 + 10, 12, { goal: 25 });
  // Whoops-Allee (Nordost)
  for (let i = 0; i < 3; i++) f('whoops', 90 + i * 10, -260, 0, { L: 3.4 + i * 0.6, N: 12, H: 0.26 + i * 0.08, W: 4, e: 1 });
  L('whoops', 'Whoops-Allee: ohne Sturz durch', 'whoops', 100, -230, 30, {});
  // Rollers & Pumptrack
  f('rollers', 180, -250, 0, { L: 9, N: 8, H: 1.1, W: 5 });
  // Hindernispark (Ost)
  for (let i = 0; i < 6; i++) f('log', 240, -60 + i * 18, Math.PI / 2 * 1 + 0, { L: 1.3, H: 0.3 + 0.07 * i, W: 5 });
  for (let i = 0; i < 12; i++) { const a = rng.range(0, TAU); W.feats.add({ k: 'bump', x: c.x + 210 + rng.range(-25, 25), z: c.z + 60 + rng.range(-40, 40), W: rng.range(1.6, 3.2), H: rng.range(0.35, 0.8), a, surf: S.ROCK }); }
  L('obstacle', 'Hindernispark durchqueren', 'obstacle', 235, 0, 60, {});
  // Technikplatz (Süd): Slalom, Wheelie-Linie, Stoppie, Kreis
  L('slalom', 'Pylonen-Slalom (unter 18 s)', 'slalom', -130, 180, 40, { goal: 18 });
  L('wheelie', 'Wheelie-Linie: 5 s halten', 'wheelie', -20, 190, 30, { goal: 5 });
  L('stoppie', 'Stoppie: 2 s halten', 'stoppie', 60, 190, 30, { goal: 2 });
  L('brake', 'Bremsübung: 80→0 auf 35 m', 'brake', 150, 190, 30, { goal: 35 });
  L('landing', 'Landezone treffen', 'landing', -120, -60, 30, {});
  for (let i = 0; i < 10; i++) obj('cone', c.x - 150 + i * 14, c.z + 180 + (i % 2 ? 4 : -4), 0, {});
  // Freestyle: große Kicker in Landehügel + Foam-Pit
  f('kick', -20, -60, Math.PI, { L: 12, H: 4.5, W: 7 });
  W.feats.add({ k: 'plat', x: c.x - 20, z: c.z - 120, a: 0, L: 14, W: 14, H: c.h - 1.2, e2: 6 });
  obj('foam', c.x - 20, c.z - 118, 0, { w: 24, d: 24 });
  L('freestyle', 'Freestyle-Kicker: Sprung > 20 m', 'jump', -20, -45, 20, { goal: 20 });
  // Kurvenschule (Rundkurs, Mitte)
  const cs = genCircuit(SEED + 777, c.x + 40, c.z + 20, 100, { style: 'train', surf: S.HARD, surf2: S.LOOSE, name: 'Kurvenschule', region: 0, flatH: c.h, flat: true, minLen: 520, startHW: 5, corners: 9 });
  cs.path.id = 'train_loop'; cs.path.prio = 6; W.stat.add(cs.path); W.trails.push(cs.path); for (const ff of cs.feats) W.feats.add(ff); cs.path.train = true; cs.path.center = [c.x + 40, c.z + 20]; cs.path.radius = 130;
  L('corners', 'Kurvenschule: Runde unter Bestzeit', 'lap', 40, 20, 110, { path: 'train_loop', goal: 60 });
  // Sandgrube & Matschbecken
  W.areas.push({ x: c.x + 170, z: c.z + 150, r: 30, surf: S.SAND, e: 6 }); W.areas.push({ x: c.x + 100, z: c.z + 165, r: 22, surf: S.MUD, e: 5 });
  L('sand', 'Sandgrube durchqueren', 'area', 170, 150, 30, {}); L('mud', 'Matschbecken meistern', 'area', 100, 165, 22, {});
  obj('gate', c.x - 150, c.z - 300, 0, { w: 18, d: 3, h: 2.5, n: 'Startgitter-Training' });
  L('start', 'Startübung: Holeshot unter 4 s auf 40 m', 'start', -150, -290, 20, { goal: 4 });
  // Gebäude
  obj('hall', c.x - 220, c.z + 255, 0.3, { w: 30, d: 18, h: 7, c: '#d0ccc2', n: 'Trainer-Halle', roof: '#2b5fb0' });
  obj('stand', c.x + 200, c.z + 260, Math.PI, { w: 40, d: 8, h: 6 });
  obj('tower', c.x - 300, c.z - 30, 0, { w: 6, d: 6, h: 22, c: '#9aa3ad' });
  // Trail-Schleife um das Gelände
  const pts = []; for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; pts.push([c.x + Math.cos(a) * 395 + rng.range(-12, 12), c.z + Math.sin(a) * 395 + rng.range(-12, 12)]); }
  const P = buildPath(pts, { closed: true, spacing: 5, kind: 'trail', region: 0, surf: S.HARD, smooth: 3, passes: 2, hw: 1.6, bank: 3, shoulder: 3.5, rough: 0.05, name: 'Akademie-Rundweg', id: 'train_trail' }); W.stat.add(P); W.trails.push(P);
}

// ------------------------------------------------------------------ Bauland (Streckeneditor)
// ------------------------------------------------------------------ Städte: Straßenraster, Gebäude, Laternen, Bäume, Platz (Daten; Darstellung in mod_city.js)
export const CITY_DEFS = [
  { reg: 9, name: 'Lichterstadt Downtown', R: 200, type: 'metro' },
  { reg: 0, name: 'Sonnenstadt', R: 165, type: 'town' },
  { reg: 6, name: 'Hafenstadt Salzbucht', R: 150, type: 'harbor' },
  { reg: 3, name: 'Copper Springs', R: 130, type: 'western' },
  { reg: 1, name: 'Tannhausen', R: 120, type: 'village' },
];
const SHOP_NAMES = ['BÄCKEREI', 'CAFÉ', 'MOTO SHOP', 'APOTHEKE', 'PIZZERIA', 'BAR', 'HOTEL', 'KIOSK', 'BLUMEN', 'BURGER', 'FAHRSCHULE', 'GARAGE', 'MX PARTS', 'EIS', 'BANK', 'KINO'];
function genCities() {
  W.cities = [];
  CITY_DEFS.forEach((d, ci) => {
    const rr = new RNG(SEED + 9000 + d.reg * 31); const c = findFlat(rr, d.reg, d.R + 20, 90, 3, 30, 0.85) || findFlat(rr, d.reg, d.R * 0.8, 90, 2, 20, 0.95); if (!c) return;
    const R = d.R, H = c.h + 0.15; W.feats.add({ k: 'plat', x: c.x, z: c.z, a: 0, L: R + 12, W: R + 12, round: true, H, e2: 60 }); addZone(c.x, c.z, R + 45);
    const city = { ...d, id: 'city' + ci, x: c.x, z: c.z, h: H, buildings: [], lamps: [], trees: [], blocks: [], signs: [], plaza: null };
    const blk = d.type === 'metro' ? 48 : d.type === 'village' ? 36 : 42, sw = d.type === 'metro' ? 5 : 4.2; const n = Math.floor((R * 0.9) / blk);
    // Straßen (Asphalt) als gerade Pfade auf dem Plateau
    for (let k = -n; k <= n; k++) for (const ax of [0, 1]) {
      const off = k * blk, ext = Math.sqrt(Math.max(0, (R * 0.98) ** 2 - off * off)); if (ext < blk) continue;
      const pts = ax ? [[c.x + off, c.z - ext], [c.x + off, c.z + ext]] : [[c.x - ext, c.z + off], [c.x + ext, c.z + off]];
      const P = buildPath(pts, { closed: false, spacing: 4, kind: 'road', region: d.reg, surf: S.ASPHALT, surf2: -1, smooth: 0, passes: 1, slopeMax: 0.5, flatH: H, hw: sw, bank: 0, shoulder: 1, rough: 0, prio: 7, name: d.name + ' Straße', id: 'st' + ci + '_' + ax + '_' + k });
      W.stat.add(P);
      // Laternen & Bäume entlang der Straße
      for (let s = -ext + 8; s < ext - 8; s += 22) { for (const side of [-1, 1]) { const lx = ax ? c.x + off + side * (sw + 1.6) : c.x + s, lz = ax ? c.z + s : c.z + off + side * (sw + 1.6); if (Math.hypot(lx - c.x, lz - c.z) > R - 6) continue; const cross = ((s + 1e3) % blk + blk) % blk; if (cross < 7 || cross > blk - 7) continue; if (((s / 22) | 0) % 2 === (side > 0 ? 0 : 1)) city.lamps.push([lx, lz, ax ? (side > 0 ? -Math.PI / 2 : Math.PI / 2) : (side > 0 ? Math.PI : 0)]); else if (d.type !== 'western') city.trees.push([lx, lz, rr.range(0.8, 1.15)]); } }
    }
    // Baublöcke
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) {
      const bx0 = c.x + i * blk + sw + 2.2, bz0 = c.z + j * blk + sw + 2.2, bs = blk - 2 * (sw + 2.2); const bcx = bx0 + bs / 2, bcz = bz0 + bs / 2; const dist = Math.hypot(bcx - c.x, bcz - c.z); if (dist + bs * 0.7 > R) continue;
      city.blocks.push([bx0, bz0, bs]);
      if (i === -1 && j === -1 || (d.type !== 'metro' && i === 0 && j === 0 && !city.plaza)) { if (!city.plaza) { city.plaza = [bcx, bcz, bs]; for (let t = 0; t < 6; t++) { const a = (t / 6) * TAU; city.trees.push([bcx + Math.cos(a) * bs * 0.36, bcz + Math.sin(a) * bs * 0.36, 1.1]); } continue; } }
      const cen = 1 - dist / R; const q = d.type === 'village' ? 1 : 2; const lot = bs / q;
      for (let a = 0; a < q; a++) for (let b = 0; b < q; b++) {
        if (rr.next() < (d.type === 'village' ? 0.25 : 0.06)) continue;
        const w = lot * rr.range(0.72, 0.92), dd = lot * rr.range(0.72, 0.92); const x = bx0 + lot * (a + 0.5), z = bz0 + lot * (b + 0.5);
        let h, style, roof;
        switch (d.type) {
          case 'metro': h = (16 + 74 * Math.pow(cen, 1.6) * rr.range(0.55, 1.25)) | 0; style = h > 30 ? (rr.next() < 0.6 ? 'glass' : 'office') : rr.pick(['res', 'brick', 'office']); roof = 'flat'; break;
          case 'western': h = rr.range(4.5, 7.5); style = 'wood'; roof = 'false'; break;
          case 'village': h = rr.range(6, 9); style = rr.pick(['res', 'timber']); roof = 'gable'; break;
          case 'harbor': h = rr.range(8, 15); style = 'res'; roof = rr.next() < 0.75 ? 'gable' : 'flat'; break;
          default: h = rr.range(7, 13) + (cen > 0.6 ? 6 : 0); style = rr.pick(['res', 'res', 'brick', 'timber']); roof = rr.next() < 0.7 ? 'gable' : 'flat';
        }
        const col = d.type === 'harbor' ? rr.pick(['#e8574a', '#f2c14e', '#5aa9e6', '#7fc8a9', '#f7f3e3', '#e98a5f']) : style === 'wood' ? rr.pick(['#a0784f', '#8c6239', '#b5835a', '#9c7a54']) : rr.pick(['#efe6d6', '#e8d9c0', '#dfe5e8', '#f0e0d0', '#d9c8b4', '#e4e0d8']);
        const roofCol = rr.pick(['#9b3d2a', '#7a3b2e', '#4b5560', '#5e3a2e', '#3e4650']);
        const bld = { x, z, w, d: dd, h: +h.toFixed(1), style, roof, col, roofCol, rot: (a + b) % 2 ? 0 : Math.PI / 2 * (rr.next() < 0.5 ? 0 : 1), seed: rr.int(1e6) }; city.buildings.push(bld);
        if (d.type !== 'metro' && rr.next() < 0.35) city.signs.push({ b: city.buildings.length - 1, text: rr.pick(SHOP_NAMES) });
      }
    }
    W.cities.push(city); W.pois.push({ id: city.id, type: 'city', name: d.name, x: c.x, z: c.z, reg: d.reg });
  });
}

// ------------------------------------------------------------------ ULTRA SPEEDWAY: riesige Rennstrecke (~9–11 km), wird bei Garage-Stufe 5 freigeschaltet
export const ULTRA = { built: false, x: 0, z: 0, R: 0 };
function genUltra() {
  let best = null;
  for (const R of [1500, 1350, 1200, 1050, 900]) {
    for (let cx = -2700; cx <= 2700; cx += 300) for (let cz = -2700; cz <= 2700; cz += 300) {
      let ok = true, s1 = 0, s2 = 0; const N = 40;
      for (let k = 0; k < N && ok; k++) { const a = (k / N) * TAU; const x = cx + Math.cos(a) * R * 1.05, z = cz + Math.sin(a) * R * 0.9; const h = baseHeight(x, z); if (h < 2.2 || inZone(x, z, 90)) ok = false; s1 += h; s2 += h * h; }
      if (!ok) continue; const m = s1 / N, v = s2 / N - m * m; const score = v + (Math.abs(cx) + Math.abs(cz)) * 0.002; if (!best || score < best.score) best = { cx, cz, R, score };
    }
    if (best) break;
  }
  if (!best) return; const { cx, cz, R } = best;
  const { path, feats } = genCircuit(SEED + 777, cx, cz, R, { style: 'ultra', surf: S.HARD, surf2: S.LOOSE, name: 'ULTRA SPEEDWAY', region: regionAt(cx, cz), minLen: 6500, startHW: 13, corners: 11 });
  path.id = 'ci-ultra'; path.circuitId = 100; path.ultra = true; path.reg = regionAt(cx, cz); path.name = 'ULTRA SPEEDWAY'; path.rating = 3; path.slot = 10; path.tier = 4; path.styleKey = 'ultra'; path.surfMain = S.HARD; path.cats = ['pro', 'ultra']; path.center = [cx, cz]; path.radius = R * 1.15;
  W.stat.add(path); ULTRA.path = path; for (const f of feats) { f.surf = f.surf ?? S.HARD; W.feats.add(f); }
  for (let i = 0; i < path.n; i += 18) addZone(path.x[i], path.z[i], 80);
  W.pois.push({ id: path.id, type: 'track', name: 'ULTRA SPEEDWAY', x: path.x[0], z: path.z[0], reg: path.reg, style: 'ultra', circuit: path.circuitId, len: path.len });
  ULTRA.built = true; ULTRA.x = cx; ULTRA.z = cz; ULTRA.R = R; ULTRA.len = path.len;
}

// ------------------------------------------------------------------ Straßen (Asphalt) vom Hauptquartier zu Akademie, Bauland und Camp
function genRoads(rng) {
  if (!W.hq) return; W.roads = [];
  const targets = W.pois.filter((p) => p.type === 'train' || p.type === 'editor' || p.id === 'camp0');
  targets.forEach((t, n) => {
    const dx = t.x - W.hq.x, dz = t.z - W.hq.z, len = Math.hypot(dx, dz); if (len < 220 || len > 2600) return; const ux = dx / len, uz = dz / len; const pts = []; const steps = Math.max(8, Math.round(len / 70)); let ok = true;
    for (let k = 0; k <= steps; k++) { const f = k / steps; const off = Math.sin(f * Math.PI) * (noise2(f * 5 + n * 3, n) * 45); const x = W.hq.x + ux * (170 + (len - 190) * f) - uz * off, z = W.hq.z + uz * (170 + (len - 190) * f) + ux * off; if (baseHeight(x, z) < 1.8) { ok = false; break; } pts.push([x, z]); }
    if (!ok || pts.length < 4) return;
    const P = buildPath(pts, { closed: false, spacing: 5, kind: 'road', region: 0, surf: S.ASPHALT, surf2: -1, smooth: 6, passes: 3, slopeMax: 0.1, hw: 3.3, bank: 1, shoulder: 5, rough: 0.0, prio: 3, name: 'Landstraße ' + (n + 1), id: 'rd' + n });
    W.stat.add(P); W.roads.push(P); addZone(pts[(pts.length / 2) | 0][0], pts[(pts.length / 2) | 0][1], 14);
  });
}

export const EDITOR_FIELD = { x: 0, z: 0, r: 330, h: 0 };
function genEditorField() {
  const rng = new RNG(SEED + 99); const c = findFlat(rng, 9, 320, 90, 6, 30) || findFlat(rng, 0, 320, 90, 6, 30);
  EDITOR_FIELD.x = c.x; EDITOR_FIELD.z = c.z; EDITOR_FIELD.h = c.h;
  W.feats.add({ k: 'plat', x: c.x, z: c.z, a: 0, L: 330, W: 330, round: true, H: c.h, e2: 80 }); addZone(c.x, c.z, 380);
  W.pois.push({ id: 'editor', type: 'editor', name: 'Bauland – Streckeneditor', x: c.x - 350, z: c.z, reg: 9 });
  obj('hall', c.x - 380, c.z + 40, Math.PI / 2, { w: 24, d: 16, h: 6, c: '#c8d0d8', n: 'Editor-Büro', roof: '#444' });
}

// ------------------------------------------------------------------ Events (kleine Rennen), Aussichtspunkte
function genEvents(rng) {
  W.events = [];
  for (let reg = 0; reg < NREG; reg++) {
    const trs = W.trails.filter((t) => t.region === reg && !t.train && t.len > 650 && !t.closed).sort((a, b) => b.len - a.len);
    for (let k = 0; k < Math.min(4, trs.length); k++) {
      const P = trs[k * 2 % trs.length]; if (!P) continue; const type = ['race', 'timetrial', 'climb', 'race'][k];
      const id = `ev${reg}_${k}`; const ev = { id, type, name: `${type === 'race' ? 'Trail-Rennen' : type === 'timetrial' ? 'Zeitfahren' : 'Bergsprint'}: ${P.name}`, trail: P.id, region: reg, reward: 400 + reg * 120 + k * 150, par: P.len / (type === 'climb' ? 17 : 21), x: P.x[0], z: P.z[0], len: P.len };
      W.events.push(ev); W.pois.push({ id, type: 'event', name: ev.name, x: ev.x, z: ev.z, reg, ev: id });
    }
  }
  for (let reg = 0; reg < NREG; reg++) {
    const rr = new RNG(SEED + 500 + reg); let best = null, bh = -1e9;
    for (let t = 0; t < 60; t++) { const a = rr.range(0, TAU), d = rr.next() * REGIONS[reg].s * 0.7; const x = REGIONS[reg].cx + Math.cos(a) * d, z = REGIONS[reg].cz + Math.sin(a) * d; if (rid(x, z) !== reg) continue; const h = baseHeight(x, z); if (h > bh) { bh = h; best = { x, z, h }; } }
    if (best) W.pois.push({ id: 'view' + reg, type: 'view', name: `Aussichtspunkt ${REGIONS[reg].name}`, x: best.x, z: best.z, reg });
  }
}

export function initWorld(opt = {}) {
  resetWorld(); zones.length = 0; W.areas.length = 0;
  const rng = new RNG(SEED);
  genTowns(rng); genEditorField(); genTraining(); genRoads(rng); genCities(); ULTRA.built = false; ULTRA.path = null; genUltra(); genCircuits(); if (ULTRA.path) W.circuits.push(ULTRA.path); genTrails(rng); genHidden(rng); genEvents(rng);
  // Boden-Areale in Grid
  W.areaGrid = new FeatureSet(64);
  for (const a of W.areas) { a.k = 'area'; a.sa = 0; a.ca = 1; a.R = a.r + a.e + 2; }
  W.ready = true; W.stats = { trails: W.trails.length, circuits: W.circuits.length, hidden: W.hidden.length, features: W.feats.list.length, pois: W.pois.length };
  return W.stats;
}
