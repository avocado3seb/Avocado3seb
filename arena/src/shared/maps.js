// Prozedurale, symmetrische Karten (deterministisch aus Seed). Wird von Client und Server gleich genutzt.
import { Rng } from './util.js';
import { THEMES } from './themes.js';

const DIRS = { px: [1, 0], nx: [-1, 0], pz: [0, 1], nz: [0, -1] };

class MB {
  constructor(def) {
    this.def = def; this.rng = new Rng(def.seed); this.boxes = []; this.spawns = []; this.props = []; this.lights = [];
    this.W = def.W; this.D = def.D; this.pts = {}; this.targets = []; this.checkpoints = [];
    this.groundDone = false; this.cover = [];
  }
  box(x, y, z, w, h, d, k = 'wall', s = 1) { const b = { x, y, z, w, h, d, k, s }; this.boxes.push(b); return b; }
  deco(x, y, z, w, h, d, k) { return this.box(x, y, z, w, h, d, k, 0); }
  /** Treppe: Start (x,z) an der Unterkante, Richtung dir (z.B. [1,0]) */
  stairs(x, z, dir, w, n, rise = 0.4, run = 0.9, y0 = 0, k = 'metal') {
    const [dx, dz] = dir;
    for (let i = 0; i < n; i++) {
      const cx = x + dx * run * (i + 0.5), cz = z + dz * run * (i + 0.5);
      const bw = dx ? run : w, bd = dx ? w : run;
      this.box(cx, y0, cz, bw, (i + 1) * rise, bd, i % 2 ? k : 'trim');
    }
    return [x + dx * run * n, z + dz * run * n];
  }
  /** Treppe, die an der Kante (x,z) einer Struktur endet; out = Richtung von der Struktur weg */
  stairsTo(x, z, out, w, n, rise = 0.4, run = 0.9, y0 = 0, k = 'metal') {
    return this.stairs(x + out[0] * run * n, z + out[1] * run * n, [-out[0], -out[1]], w, n, rise, run, y0, k);
  }
  /** Spiegelungen: 'xz' vierfach, 'rot' 180°-Drehung, 'x' Spiegel an der Z-Achse, 'z' */
  sym(mode, fn) {
    const v = mode === 'xz' ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : mode === 'rot' ? [[1, 1], [-1, -1]] : mode === 'x' ? [[1, 1], [-1, 1]] : mode === 'z' ? [[1, 1], [1, -1]] : [[1, 1]];
    v.forEach(([sx, sz], i) => fn(sx, sz, i));
  }
  free(x, z, r) {
    for (const b of this.boxes) {
      if (b.s === 0 || b.k === 'floor' || b.k === 'ground' || b.k === 'edge') continue;
      if (Math.abs(b.x - x) < b.w / 2 + r && Math.abs(b.z - z) < b.d / 2 + r) return false;
    }
    return true;
  }
  rect(x, z, w, d) { for (const b of this.boxes) { if (b.s === 0 || b.k === 'floor' || b.k === 'ground' || b.k === 'edge') continue; if (Math.abs(b.x - x) < b.w / 2 + w / 2 && Math.abs(b.z - z) < b.d / 2 + d / 2) return false; } return true; }
  perimeter(h = 9, k = 'wall', t = 1.2, y = 0) {
    const { W, D } = this; const hw = W / 2, hd = D / 2;
    this.box(0, y - 2, -hd - t / 2, W + t * 2, h + 2, t, k); this.box(0, y - 2, hd + t / 2, W + t * 2, h + 2, t, k);
    this.box(-hw - t / 2, y - 2, 0, t, h + 2, D, k); this.box(hw + t / 2, y - 2, 0, t, h + 2, D, k);
    for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // Neonband innen
      if (sx) this.deco(sx * (hw - 0.05), y + 1.2, 0, 0.1, 0.18, D - 1, 'neon'); else this.deco(0, y + 1.2, sz * (hd - 0.05), W - 1, 0.18, 0.1, 'neon2');
    }
  }
  ground(k = 'floor') { this.box(0, -2, 0, this.W + 4, 2, this.D + 4, k); this.groundDone = true; }
  /** Deckungsstücke */
  crate(x, z, s = 1.2, k = 'crate') { this.box(x, 0, z, s, s, s, k); }
  stack(x, z) { this.box(x, 0, z, 2.2, 1.2, 1.2, 'crate'); this.box(x + 0.2, 1.2, z, 1.2, 1.2, 1.2, 'crate'); }
  lowWall(x, z, vertical, len = 4.6, h = 1.15) { this.box(x, 0, z, vertical ? 0.7 : len, h, vertical ? len : 0.7, 'wall2'); this.deco(x, h, z, vertical ? 0.74 : len, 0.12, vertical ? len : 0.74, 'neon'); }
  tallWall(x, z, vertical, len = 5, h = 3.4) { this.box(x, 0, z, vertical ? 0.8 : len, h, vertical ? len : 0.8, 'wall'); }
  pillar(x, z, h = 4.5, s = 1.4) { this.box(x, 0, z, s, h, s, 'metal'); this.deco(x, h * 0.55, z, s + 0.06, 0.12, s + 0.06, 'neon'); }
  container(x, z, vertical, stackTwo) {
    const k = this.rng.pick(['crate', 'metal', 'crate']);
    this.box(x, 0, z, vertical ? 2.5 : 6, 2.6, vertical ? 6 : 2.5, k);
    if (stackTwo) this.box(x, 2.6, z, vertical ? 2.5 : 6, 2.6, vertical ? 6 : 2.5, this.rng.pick(['crate', 'metal']));
  }
  tank(x, z, h = 3.2) { this.box(x, 0, z, 3, h, 3, 'metal'); this.deco(x, h, z, 3.2, 0.2, 3.2, 'trim'); }
  /** zufällige Deckung in Quadrant (nach Spiegelung). region: [x0,x1,z0,z1] */
  scatter(mode, region, n, kinds, minGap = 5) {
    const [x0, x1, z0, z1] = region; let tries = 0, placed = 0; const own = [];
    while (placed < n && tries++ < 400) {
      const x = this.rng.range(x0, x1), z = this.rng.range(z0, z1);
      if (own.some((p) => Math.hypot(p.x - x, p.z - z) < minGap)) continue;
      if (!this.free(x, z, 2.6)) continue;
      const kind = this.rng.pick(kinds), vert = this.rng.chance(0.5);
      const ok = [];
      this.sym(mode, (sx, sz) => ok.push(this.free(sx * x, sz * z, 2.6)));
      if (!ok.every(Boolean)) continue;
      own.push({ x, z }); placed++;
      this.sym(mode, (sx, sz) => {
        const X = sx * x, Z = sz * z;
        const vv = sx * sz < 0 ? !vert : vert; // symmetrisch drehen
        if (kind === 'crate') this.crate(X, Z, this.rng.chance(0.4) ? 1.6 : 1.2);
        else if (kind === 'stack') this.stack(X, Z);
        else if (kind === 'low') this.lowWall(X, Z, vv);
        else if (kind === 'tall') this.tallWall(X, Z, vv);
        else if (kind === 'pillar') this.pillar(X, Z);
        else if (kind === 'container') this.container(X, Z, vv, false);
        else if (kind === 'tank') this.tank(X, Z);
        else if (kind === 'rock') this.box(X, 0, Z, 3.4, 2.2, 3, 'rock');
      });
    }
  }
  spawnLine(team, cx, cz, yaw, n, gap, axis = 'x', y = 0) {
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * gap;
      this.spawns.push({ x: axis === 'x' ? cx + o : cx, y, z: axis === 'x' ? cz : cz + o, yaw, t: team });
    }
  }
  light(x, y, z, c, i = 1.5, d = 18) { this.lights.push({ x, y, z, c, i, d }); }
  prop(t, x, z, o = {}) { this.props.push({ t, x, z, y: o.y || 0, s: o.s || 1, ry: o.ry ?? this.rng.range(0, 6.28) }); }
}

// ---------------------------------------------------------------- Layouts
const A = {};

A.courtyard = (mb, def) => {
  const hw = mb.W / 2, hd = mb.D / 2; mb.ground(); mb.perimeter(9);
  mb.spawnLine(0, 0, hd - 5, 0, 12, 2.6); mb.spawnLine(1, 0, -(hd - 5), Math.PI, 12, 2.6);
  // zentrale Plattform mit Treppen
  const ph = 2.8;
  mb.box(0, 0, 0, 11, ph, 11, 'metal'); mb.deco(0, ph, 0, 4, 0.1, 4, 'neon');
  for (const d of Object.values(DIRS)) mb.stairsTo(d[0] * 5.5, d[1] * 5.5, d, 4, 7, 0.4, 0.95);
  mb.sym('xz', (sx, sz) => { mb.box(sx * 4.6, ph, sz * 4.6, 1.2, 1.1, 3.4, 'wall2'); mb.box(sx * 3.6, ph, sz * 4.6, 3.4, 1.1, 1.2, 'wall2'); });
  // Seitenplattformen
  const sxp = hw - 9;
  mb.sym('x', (sx) => {
    mb.box(sx * sxp, 0, 0, 8, 2.2, 14, 'wall2'); mb.deco(sx * sxp, 2.2, 0, 7, 0.1, 13, 'neon2');
    mb.stairsTo(sx * (sxp - 4), 3.5, [-sx, 0], 3.4, 6, 0.37, 0.9);
    mb.box(sx * (sxp + 3.6), 2.2, 0, 0.8, 1.1, 14, 'wall2');
  });
  mb.scatter('xz', [4, hw - 6, 5, hd - 12], def.cover ?? 7, def.kinds || ['crate', 'stack', 'low', 'tall', 'pillar'], 6);
  mb.light(0, 6, 0, mb.theme.accent, 3, 36); mb.light(hw - 8, 5, hd - 8, mb.theme.accent2, 2, 26); mb.light(-(hw - 8), 5, -(hd - 8), mb.theme.accent2, 2, 26);
  mb.pts.hill = { x: 0, z: 0, r: 6, y: ph };
  mb.pts.flags = [{ x: 0, z: hd - 9, t: 0 }, { x: 0, z: -(hd - 9), t: 1 }];
  decorate(mb, def, hw, hd);
};

A.facility = (mb, def) => {
  const n = def.n || 3, cs = mb.W / n, hw = mb.W / 2, wallH = 5.6;
  mb.ground(); mb.perimeter(wallH + 1.5);
  const rotCell = (i, j) => [n - 1 - i, n - 1 - j];
  // Türen: Spannbaum + Symmetrie
  const doorsH = new Set(), doorsV = new Set(); // H: Wand zwischen (i,j) und (i+1,j)
  const key = (a, b, c, d) => `${a},${b}-${c},${d}`;
  const seen = new Set(['0,0']); const stack = [[0, 0]];
  const addDoor = (i, j, i2, j2) => { if (i2 !== i) doorsH.add(key(Math.min(i, i2), j, Math.min(i, i2) + 1, j)); else doorsV.add(key(i, Math.min(j, j2), i, Math.min(j, j2) + 1)); };
  while (stack.length) {
    const [i, j] = stack[stack.length - 1];
    const nb = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !seen.has(`${a},${b}`));
    if (!nb.length) { stack.pop(); continue; }
    const [a, b] = mb.rng.pick(nb); seen.add(`${a},${b}`); addDoor(i, j, a, b); stack.push([a, b]);
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { // Extra-Türen
    if (i + 1 < n && mb.rng.chance(0.4)) addDoor(i, j, i + 1, j); if (j + 1 < n && mb.rng.chance(0.4)) addDoor(i, j, i, j + 1);
  }
  const sym = (set, horizontal) => { for (const k of [...set]) { const [p, q] = k.split('-').map((s) => s.split(',').map(Number)); const [a, b] = rotCell(...p), [c, d] = rotCell(...q); set.add(key(Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d))); } };
  sym(doorsH); sym(doorsV);
  const cx = (i) => -hw + cs * (i + 0.5), cz = (j) => -hw + cs * (j + 0.5), door = 4.6;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (i + 1 < n) { // Wand bei x = Grenze, entlang z
      const x = -hw + cs * (i + 1), z = cz(j);
      if (doorsH.has(key(i, j, i + 1, j))) { const seg = (cs - door) / 2; mb.box(x, 0, z - (door / 2 + seg / 2), 1, wallH, seg, 'wall'); mb.box(x, 0, z + (door / 2 + seg / 2), 1, wallH, seg, 'wall'); mb.box(x, 3.6, z, 1, wallH - 3.6, door, 'trim'); mb.deco(x, 3.5, z, 1.05, 0.12, door, 'neon'); }
      else mb.box(x, 0, z, 1, wallH, cs, 'wall');
    }
    if (j + 1 < n) {
      const z = -hw + cs * (j + 1), x = cx(i);
      if (doorsV.has(key(i, j, i, j + 1))) { const seg = (cs - door) / 2; mb.box(x - (door / 2 + seg / 2), 0, z, seg, wallH, 1, 'wall'); mb.box(x + (door / 2 + seg / 2), 0, z, seg, wallH, 1, 'wall'); mb.box(x, 3.6, z, door, wallH - 3.6, 1, 'trim'); mb.deco(x, 3.5, z, door, 0.12, 1.05, 'neon'); }
      else mb.box(x, 0, z, cs, wallH, 1, 'wall');
    }
  }
  // Raum-Deckung (rotationssymmetrisch)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const [ri, rj] = rotCell(i, j); if (ri < i || (ri === i && rj < j)) continue;
    const kinds = ['crate', 'stack', 'low', 'tall', 'pillar', 'tank'];
    const k1 = mb.rng.pick(kinds), k2 = mb.rng.pick(kinds), q = cs * 0.24, vert = mb.rng.chance(0.5);
    const place = (kind, X, Z, v) => { if (!mb.free(X, Z, 1.8)) return; if (kind === 'crate') mb.crate(X, Z, 1.4); else if (kind === 'stack') mb.stack(X, Z); else if (kind === 'low') mb.lowWall(X, Z, v); else if (kind === 'tall') mb.tallWall(X, Z, v, 4.4, 3); else if (kind === 'pillar') mb.pillar(X, Z, wallH, 1.6); else mb.tank(X, Z); };
    const pts = [[cx(i) + q, cz(j) + q, k1], [cx(i) - q, cz(j) - q, k2]];
    for (const [X, Z, kind] of pts) { place(kind, X, Z, vert); place(kind, -X, -Z, vert); }
  }
  if (def.ceil ?? mb.theme.ceil) { // Decke mit Oberlichtern
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const X = cx(i), Z = cz(j), hole = 9, c = (cs - hole) / 2, y = wallH;
      mb.box(X, y, Z - (hole / 2 + c / 2), cs, 0.6, c, 'trim'); mb.box(X, y, Z + (hole / 2 + c / 2), cs, 0.6, c, 'trim');
      mb.box(X - (hole / 2 + c / 2), y, Z, c, 0.6, hole, 'trim'); mb.box(X + (hole / 2 + c / 2), y, Z, c, 0.6, hole, 'trim');
      mb.deco(X, y - 0.05, Z - hole / 2 - 0.1, hole, 0.1, 0.2, 'neon'); mb.deco(X, y - 0.05, Z + hole / 2 + 0.1, hole, 0.1, 0.2, 'neon2');
      if ((i + j) % 2 === 0) mb.light(X, 4.2, Z, (i + j) % 4 === 0 ? mb.theme.accent : mb.theme.accent2, 1.6, 20);
    }
  } else for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j) % 2 === 0) mb.light(cx(i), 5, cz(j), mb.theme.accent, 1.4, 22);
  // Spawns: Eckzellen
  const sp = (team, i, j, yaw) => { const X = cx(i), Z = cz(j); for (let a = 0; a < 12; a++) mb.spawns.push({ x: X + ((a % 4) - 1.5) * 2.8, y: 0, z: Z + (Math.floor(a / 4) - 1) * 2.8, yaw, t: team }); };
  sp(0, 0, n - 1, Math.PI * 0.75); sp(1, n - 1, 0, -Math.PI * 0.25);
  mb.pts.hill = { x: 0, z: 0, r: 6, y: 0 };
  mb.pts.flags = [{ x: cx(0), z: cz(n - 1), t: 0 }, { x: cx(n - 1), z: cz(0), t: 1 }];
};

A.towers = (mb, def) => {
  const hw = mb.W / 2, hd = mb.D / 2, H = 4.8, n = 12; mb.ground(); mb.perimeter(12);
  mb.spawnLine(0, 0, hd - 5, 0, 12, 2.6); mb.spawnLine(1, 0, -(hd - 5), Math.PI, 12, 2.6);
  const tw = (x, z, w, d, dirs) => { mb.box(x, 0, z, w, H, d, 'metal'); mb.deco(x, H, z, w - 3, 0.1, d - 3, 'neon'); for (const dr of dirs) mb.stairsTo(x + dr[0] * w / 2, z + dr[1] * d / 2, dr, 3.6, n, 0.4, 0.9); };
  tw(0, 0, 14, 14, [[0, 1], [0, -1]]);
  mb.sym('x', (sx) => {
    tw(sx * 27, 0, 10, 10, [[0, 1], [0, -1]]);
    // Brücke (nur Oberseite, darunter frei)
    mb.box(sx * 16, H - 0.6, 0, 10, 0.6, 3.6, 'trim'); mb.box(sx * 16, H, 1.7, 10, 1.1, 0.4, 'wall2'); mb.box(sx * 16, H, -1.7, 10, 1.1, 0.4, 'wall2');
    mb.deco(sx * 16, H - 0.65, 0, 10, 0.06, 3.7, 'neon2');
  });
  mb.sym('xz', (sx, sz) => { mb.box(sx * 6, H, sz * 6, 2, 1.1, 2, 'wall2'); });
  mb.scatter('xz', [6, hw - 5, 8, hd - 11], def.cover ?? 6, ['crate', 'stack', 'low', 'pillar', 'container'], 6);
  mb.light(0, 8, 0, mb.theme.accent, 3, 40);
  mb.pts.hill = { x: 0, z: 0, r: 5.5, y: H };
  mb.pts.flags = [{ x: 0, z: hd - 8, t: 0 }, { x: 0, z: -(hd - 8), t: 1 }];
  decorate(mb, def, hw, hd);
};

A.canyon = (mb, def) => {
  const hw = mb.W / 2, hd = mb.D / 2; mb.ground(def.groundKind || 'ground'); mb.perimeter(16, 'rock');
  mb.spawnLine(0, hw - 6, 0, Math.PI / 2, 12, 2.6, 'z'); mb.spawnLine(1, -(hw - 6), 0, -Math.PI / 2, 12, 2.6, 'z');
  // Felswände mit Nischen
  for (let x = -hw + 6; x < hw - 6; x += mb.rng.range(8, 13)) {
    const w = mb.rng.range(7, 12), dp = mb.rng.range(2.5, 6), h = mb.rng.range(8, 15);
    mb.box(x, -1, -hd + dp / 2, w, h, dp, 'rock'); mb.box(x + 1, -1, hd - dp / 2, w, h, dp, 'rock');
  }
  // Mesa in der Mitte + Felsvorsprünge
  mb.box(0, 0, 0, 20, 3.4, 9, 'rock'); mb.deco(0, 3.4, 0, 18, 0.1, 7, 'neon');
  for (const d of [DIRS.px, DIRS.nx]) mb.stairsTo(d[0] * 10, 0, d, 4, 9, 0.38, 0.95, 0, 'rock');
  mb.sym('xz', (sx, sz) => { mb.box(sx * 5.5, 3.4, sz * 3.6, 2, 1.1, 0.8, 'rock'); });
  // Seitenplateaus
  mb.sym('xz', (sx, sz) => {
    mb.box(sx * 24, 0, sz * (hd - 8), 22, 3, 8, 'rock'); mb.stairsTo(sx * 24 - sx * 11, sz * (hd - 8) - sz * 4, [-sx, 0], 4, 8, 0.38, 0.95, 0, 'rock');
  });
  mb.scatter('xz', [5, hw - 14, 4, hd - 8], def.cover ?? 8, ['rock', 'crate', 'low', 'tall', 'stack'], 6);
  mb.light(0, 6, 0, mb.theme.accent, 2.5, 40);
  mb.pts.hill = { x: 0, z: 0, r: 6, y: 3.4 };
  mb.pts.flags = [{ x: hw - 10, z: 0, t: 0 }, { x: -(hw - 10), z: 0, t: 1 }];
  decorate(mb, def, hw, hd);
};

A.ring = (mb, def) => {
  const hw = mb.W / 2, hd = mb.D / 2, hub = 20; mb.ground(); mb.perimeter(8.5);
  mb.spawnLine(0, 0, hd - 4, 0, 12, 2.6); mb.spawnLine(1, 0, -(hd - 4), Math.PI, 12, 2.6);
  const door = 5;
  // Nabe-Wände mit Türen
  for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const len = hub * 2, seg = (len - door) / 2;
    if (sx) { mb.box(sx * hub, 0, -(door / 2 + seg / 2), 1, 6, seg, 'wall'); mb.box(sx * hub, 0, door / 2 + seg / 2, 1, 6, seg, 'wall'); mb.box(sx * hub, 3.7, 0, 1, 2.3, door, 'trim'); mb.deco(sx * hub, 3.6, 0, 1.05, 0.12, door, 'neon'); }
    else { mb.box(-(door / 2 + seg / 2), 0, sz * hub, seg, 6, 1, 'wall'); mb.box(door / 2 + seg / 2, 0, sz * hub, seg, 6, 1, 'wall'); mb.box(0, 3.7, sz * hub, door, 2.3, 1, 'trim'); mb.deco(0, 3.6, sz * hub, door, 0.12, 1.05, 'neon2'); }
  }
  mb.box(0, 0, 0, 8, 6, 8, 'metal'); mb.deco(0, 6, 0, 6, 0.1, 6, 'neon');
  mb.sym('xz', (sx, sz) => { mb.crate(sx * 10, sz * 10, 1.6); mb.lowWall(sx * 13, sz * 5, true, 4); mb.lowWall(sx * 5, sz * 13, false, 4); });
  // Korridor: Schleusen und Deckung
  mb.sym('rot', (sx, sz) => {
    mb.box(0, 0, sz * 25, 9, 3.4, 0.8, 'wall2'); mb.deco(0, 3.4, sz * 25, 9, 0.1, 0.84, 'neon');
    mb.box(sx * 25, 0, 0, 0.8, 3.4, 9, 'wall2'); mb.deco(sx * 25, 3.4, 0, 0.84, 0.1, 9, 'neon2');
  });
  mb.sym('xz', (sx, sz) => { mb.pillar(sx * (hd - 4), sz * (hd - 4), 6, 2); mb.stack(sx * 24, sz * (hd - 5)); mb.crate(sx * (hd - 5), sz * 24, 1.6); mb.lowWall(sx * 12, sz * (hd - 9), false, 5); });
  mb.light(0, 6.5, 0, mb.theme.accent, 3, 30); mb.sym('xz', (sx, sz) => mb.light(sx * 28, 6, sz * 28, mb.theme.accent2, 2.2, 26));
  mb.pts.hill = { x: 0, z: 0, r: 9, y: 0 };
  mb.pts.flags = [{ x: 0, z: hd - 8, t: 0 }, { x: 0, z: -(hd - 8), t: 1 }];
  if (def.ceil ?? mb.theme.ceil) { const y = 6.6; mb.box(0, y, hd - 9.5, mb.W, 0.6, 19, 'trim'); mb.box(0, y, -(hd - 9.5), mb.W, 0.6, 19, 'trim'); mb.box(hw - 9.5, y, 0, 19, 0.6, mb.D - 38, 'trim'); mb.box(-(hw - 9.5), y, 0, 19, 0.6, mb.D - 38, 'trim'); }
};

A.docks = (mb, def) => {
  const hw = mb.W / 2, hd = mb.D / 2; mb.ground(); mb.perimeter(9);
  mb.spawnLine(0, hw - 6, 0, Math.PI / 2, 12, 2.6, 'z'); mb.spawnLine(1, -(hw - 6), 0, -Math.PI / 2, 12, 2.6, 'z');
  // Container-Reihen
  const used = [];
  for (let i = 0; i < 40 && used.length < (def.cover ?? 9); i++) {
    const x = mb.rng.range(6, hw - 16), z = mb.rng.range(3, hd - 5), vert = mb.rng.chance(0.5), two = mb.rng.chance(0.35);
    if (used.some((p) => Math.hypot(p.x - x, p.z - z) < 11)) continue; if (!mb.free(x, z, 5)) continue;
    const ok = []; mb.sym('xz', (sx, sz) => ok.push(mb.free(sx * x, sz * z, 5))); if (!ok.every(Boolean)) continue;
    used.push({ x, z }); mb.sym('xz', (sx, sz) => { mb.container(sx * x, sz * z, sx * sz < 0 ? !vert : vert, two); if (!two) { mb.crate(sx * (x + (vert ? 2.6 : 0.2)), sz * (z + (vert ? 0.2 : 2.6)), 1.2); } });
  }
  // Lagerhallen mit Dachzugang
  mb.sym('rot', (sx, sz) => {
    const X = sx * 22, Z = sz * 27;
    mb.box(X, 0, Z, 18, 5.6, 9, 'wall'); mb.deco(X, 5.6, Z, 16, 0.1, 7, 'neon');
    mb.stairsTo(X - sx * 9, Z - sz * 2, [-sx, 0], 3.4, 12, 0.4667, 0.9);
    mb.box(X, 5.6, Z + sz * 4.2, 18, 1.1, 0.5, 'wall2');
  });
  mb.light(0, 8, 0, mb.theme.accent, 3, 36); mb.sym('xz', (sx, sz) => mb.light(sx * 28, 8, sz * 15, mb.theme.accent2, 2.2, 28));
  mb.pts.hill = { x: 0, z: 0, r: 6, y: 0 };
  mb.pts.flags = [{ x: hw - 10, z: 0, t: 0 }, { x: -(hw - 10), z: 0, t: 1 }];
  decorate(mb, def, hw, hd);
};

A.town = (mb, def) => {
  const hw = mb.W / 2, hd = mb.D / 2; mb.ground(); mb.perimeter(10);
  mb.spawnLine(0, 0, hd - 3, 0, 12, 2.8); mb.spawnLine(1, 0, -(hd - 3), Math.PI, 12, 2.8);
  const pos = [-32, 0, 32]; const types = ['tower', 'compound', 'roof', 'compound', 'plaza', 'compound', 'roof', 'compound', 'tower'];
  const pick = mb.rng.shuffle(['tower', 'compound', 'roof', 'compound']);
  let idx = 0;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const X = pos[i], Z = pos[j], ri = 2 - i, rj = 2 - j; const k = j * 3 + i; if (i === 1 && j === 1) { // Mitte: Plaza
      mb.box(0, 0, 0, 9, 1.2, 9, 'wall2'); mb.deco(0, 1.2, 0, 7, 0.1, 7, 'neon'); for (const d of Object.values(DIRS)) mb.stairsTo(d[0] * 4.5, d[1] * 4.5, d, 3.6, 3, 0.4, 0.9); mb.sym('xz', (sx, sz) => mb.pillar(sx * 8, sz * 8, 5, 1.4)); continue;
    }
    if (ri * 3 + rj < i * 3 + j) continue; // nur eine Hälfte, dann gedreht
    const type = pick[idx++ % pick.length];
    mb.sym('rot', (sx, sz) => {
      const x = sx * X, z = sz * Z, fl = sx < 0;
      if (type === 'tower') { const h = mb.rng.range(9, 15); mb.box(x, 0, z, 14, h, 14, 'wall'); mb.deco(x, h * 0.5, z, 14.1, 0.25, 14.1, 'neon'); mb.deco(x, h * 0.78, z, 14.1, 0.25, 14.1, 'neon2'); }
      else if (type === 'compound') {
        const s = 18, t = 0.9, h = 4.6, d = 4;
        mb.box(x, 0, z - s / 2, s, h, t, 'wall'); mb.box(x, 0, z + s / 2, s, h, t, 'wall');
        mb.box(x - s / 2, 0, z - (s / 2 + d / 2) / 2 - d / 4 + 0, t, h, (s - d) / 2, 'wall'); mb.box(x - s / 2, 0, z + (s - d) / 4 + d / 2, t, h, (s - d) / 2, 'wall');
        mb.box(x + s / 2, 0, z - (s - d) / 4 - d / 2, t, h, (s - d) / 2, 'wall'); mb.box(x + s / 2, 0, z + (s - d) / 4 + d / 2, t, h, (s - d) / 2, 'wall');
        mb.box(x, 0, z, 3, 1.2, 3, 'crate'); mb.crate(x + 4, z - 3, 1.4); mb.crate(x - 4, z + 3, 1.4); mb.deco(x, h, z - s / 2, s, 0.2, 0.2, 'neon');
        mb.box(x - s / 2, 3.2, z, t, h - 3.2, d + 0.2, 'trim');
      } else if (type === 'roof') {
        mb.box(x, 0, z, 16, 4.4, 12, 'wall2'); mb.deco(x, 4.4, z, 14, 0.1, 10, 'neon2'); mb.box(x, 4.4, z - 5.8, 16, 1.1, 0.4, 'wall'); mb.box(x, 4.4, z + 5.8, 16, 1.1, 0.4, 'wall');
        mb.stairsTo(x + sx * 8, z + sz * 3, [sx, 0], 3.4, 11, 0.4, 0.95);
      } else { mb.box(x, 0, z, 12, 0.8, 12, 'wall2'); mb.sym('xz', (a, b) => mb.pillar(x + a * 4, z + b * 4, 3.4, 1.2)); }
    });
  }
  // Straßendeckung
  mb.scatter('rot', [-8, 8, 14, 22], 3, ['crate', 'low', 'stack'], 6);
  mb.sym('xz', (sx, sz) => { mb.box(sx * 16, 0, sz * 21, 4.2, 1.3, 1.9, 'metal'); mb.box(sx * 21, 0, sz * 16, 1.9, 1.3, 4.2, 'metal'); mb.crate(sx * 14, sz * 38, 1.5); });
  mb.sym('xz', (sx, sz) => mb.light(sx * 16, 6, sz * 16, (sx * sz > 0) ? mb.theme.accent : mb.theme.accent2, 3, 34));
  mb.pts.hill = { x: 0, z: 0, r: 6.5, y: 1.2 };
  mb.pts.flags = [{ x: 0, z: hd - 7, t: 0 }, { x: 0, z: -(hd - 7), t: 1 }];
};

A.stadium = (mb, def) => {
  const hw = mb.W / 2, hd = mb.D / 2, pit = 22, pd = -2.4;
  mb.groundDone = true;
  // Boden: Ring auf 0, Grube auf -2.4
  mb.box(0, -2, -(pit + (hd - pit) / 2) - 0, mb.W + 4, 2, hd - pit + 2, 'floor'); mb.box(0, -2, pit + (hd - pit) / 2, mb.W + 4, 2, hd - pit + 2, 'floor');
  mb.box(-(pit + (hw - pit) / 2), -2, 0, hw - pit + 2, 2, pit * 2, 'floor'); mb.box(pit + (hw - pit) / 2, -2, 0, hw - pit + 2, 2, pit * 2, 'floor');
  mb.box(0, pd - 2, 0, pit * 2 + 0.2, 2, pit * 2 + 0.2, 'ground'); mb.perimeter(12);
  // Grubenränder (Wände) mit Treppeneingängen
  const t = 1, sd = 6;
  for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const len = pit * 2, seg = (len - sd) / 2;
    if (sx) { mb.box(sx * (pit + t / 2), pd - 0.2, -(sd / 2 + seg / 2), t, -pd + 0.2, seg, 'wall2'); mb.box(sx * (pit + t / 2), pd - 0.2, sd / 2 + seg / 2, t, -pd + 0.2, seg, 'wall2'); mb.stairsTo(sx * pit, 0, [-sx, 0], sd - 0.4, 7, 0.34, 0.95, pd, 'metal'); }
    else { mb.box(-(sd / 2 + seg / 2), pd - 0.2, sz * (pit + t / 2), seg, -pd + 0.2, t, 'wall2'); mb.box(sd / 2 + seg / 2, pd - 0.2, sz * (pit + t / 2), seg, -pd + 0.2, t, 'wall2'); mb.stairsTo(0, sz * pit, [0, -sz], sd - 0.4, 7, 0.34, 0.95, pd, 'metal'); }
  }
  // Tribünen (Stufen) an den Seiten
  mb.sym('x', (sx) => { mb.stairsTo(sx * (hw - 0.4), 0, [-sx, 0], 56, 8, 0.5, 1.4, 0, 'wall2'); });
  mb.sym('xz', (sx, sz) => { mb.pillar(sx * 12, sz * 12, 5, 2); mb.box(sx * 6, pd, sz * 15, 5, 1.2, 0.8, 'wall2'); mb.box(sx * 15, pd, sz * 6, 0.8, 1.2, 5, 'wall2'); });
  mb.sym('xz', (sx, sz) => { mb.crate(sx * 25, sz * 28, 1.6); mb.lowWall(sx * 26, sz * 15, true, 5); });
  mb.spawnLine(0, 0, hd - 5, 0, 12, 2.8); mb.spawnLine(1, 0, -(hd - 5), Math.PI, 12, 2.8);
  mb.light(0, 8, 0, mb.theme.accent, 3, 44); mb.sym('xz', (sx, sz) => mb.light(sx * 34, 9, sz * 34, mb.theme.accent2, 2.5, 34));
  mb.pts.hill = { x: 0, z: 0, r: 7, y: pd };
  mb.pts.flags = [{ x: 0, z: hd - 9, t: 0 }, { x: 0, z: -(hd - 9), t: 1 }];
};

A.range = (mb) => {
  const hw = mb.W / 2, hd = mb.D / 2; mb.ground(); mb.perimeter(8);
  mb.spawnLine(0, 0, hd - 6, 0, 12, 2.4);
  mb.spawnLine(1, 0, -(hd - 6), Math.PI, 12, 2.4);
  // Schusslinie mit Pulten
  mb.box(0, 0, hd - 11, mb.W - 6, 1.05, 0.5, 'metal'); mb.deco(0, 1.05, hd - 11, mb.W - 6, 0.08, 0.55, 'neon');
  for (const x of [-16, -8, 0, 8, 16]) mb.box(x + 4, 0, hd - 11, 0.4, 2.2, 0.4, 'trim');
  // Bahntrenner + Ziele
  for (let i = -2; i <= 2; i++) { const x = i * 8; mb.deco(x, 0.02, -2, 0.1, 0.05, 56, 'neon2'); }
  const dist = [10, 18, 28, 40, 52];
  [-16, -8, 0, 8, 16].forEach((x, i) => { const z = hd - 11 - dist[i]; mb.targets.push({ x, z, kind: i % 2 ? 'strafe' : 'static', range: 5 }); mb.box(x, 0, z + 3, 2, 0.2, 0.2, 'trim', 0); });
  mb.targets.push({ x: -22, z: -14, kind: 'pop' }, { x: 22, z: -14, kind: 'pop' }, { x: -4, z: -22, kind: 'static' }, { x: 4, z: -22, kind: 'static' });
  mb.sym('x', (sx) => { mb.crate(sx * 12, 5, 1.4); mb.lowWall(sx * 22, 0, true, 5); mb.pillar(sx * 12, -10, 4, 1.4); });
  mb.light(0, 7, 0, mb.theme.accent, 3, 40);
  mb.pts.hill = { x: 0, z: 0, r: 5, y: 0 }; mb.pts.flags = [{ x: 0, z: hd - 9, t: 0 }, { x: 0, z: -(hd - 9), t: 1 }];
};

A.parkour = (mb) => {
  // Hindernisparcours: Plattformen, Lücken, Stufen, Duck-Tunnel
  mb.groundDone = true; const W = mb.W, D = mb.D; mb.box(0, -14, 0, W + 4, 2, D + 4, 'lava');
  let x = -W / 2 + 8, z = D / 2 - 10, y = 0, dir = [1, 0]; const pl = (len, w = 5, dy = 0, k = 'metal') => {
    y += dy; const [dx, dz] = dir; const cx = x + dx * len / 2, cz = z + dz * len / 2; const bw = dx ? len : w, bd = dx ? w : len;
    mb.box(cx, y - 1, cz, bw, 1, bd, k); mb.deco(cx, y, cz, bw - 0.4, 0.06, bd - 0.4, 'neon'); x += dx * len; z += dz * len; return { cx, cz };
  };
  const gap = (g) => { x += dir[0] * g; z += dir[1] * g; };
  const turn = (d) => { dir = d; };
  const cp = () => { mb.checkpoints.push({ x: x - dir[0] * 2, y: y + 0.1, z: z - dir[1] * 2 }); };
  mb.spawns.push({ x, y: 0.05, z, yaw: -Math.PI / 2, t: 0 }); for (let i = 1; i < 12; i++) mb.spawns.push({ x: x + 0.5 * (i % 3), y: 0.05, z: z + (i % 4) - 1.5, yaw: -Math.PI / 2, t: i % 2 }); mb.spawns.forEach((s) => (s.t = 0));
  mb.checkpoints.push({ x: x + 2, y: 0.1, z, yaw: -Math.PI / 2 });
  pl(8, 6); gap(2.4); pl(5, 4); gap(3); pl(4, 3, 0.6); gap(3.4); pl(4, 3); cp();
  // Treppe aufwärts
  for (let i = 0; i < 5; i++) { pl(1.6, 4, 0.5, i % 2 ? 'trim' : 'metal'); }
  pl(6, 5); gap(3.6); pl(3, 2.4); gap(3.6); pl(3, 2.4); gap(3.6); pl(5, 5); cp();
  turn([0, -1]); pl(2, 5); // Ecke
  pl(10, 4); // Duck-Tunnel
  mb.box(x - 0 + 0, y + 1.25, z + 5 * 1, 4.4, 0.8, 8, 'wall2'); // Decke ab etwas oberhalb (Duck-Tunnel)
  gap(3.2); pl(4, 3, -0.5); gap(3.4); pl(3, 3); gap(3.4); pl(6, 3); cp();
  turn([-1, 0]); pl(4, 5); gap(3.2); pl(3.5, 3, 0.9); gap(3.2); pl(3.5, 3, 0.9); gap(3.4); pl(8, 5, -0.5); cp();
  // Schmale Balken
  gap(3); pl(10, 1.4); gap(3); pl(10, 1.4); gap(3); pl(6, 5); cp();
  turn([0, -1]); pl(3, 5); gap(3.8); pl(3, 3, 0.8); gap(3.6); pl(3, 3, 0.8); gap(3.4); pl(8, 5); cp();
  turn([1, 0]); pl(5, 5); gap(4); pl(3, 3); gap(4.2); pl(3, 3, 0.6); gap(4.2); pl(3, 3); gap(3.6); pl(10, 6);
  mb.pts.finish = { x: x - 4, z, y: y, r: 4 };
  mb.deco(x - 4, y, z, 6, 6, 6, 'neon');
  mb.light(0, 20, 0, 0xffffff, 1, 200);
  mb.pts.hill = { x: -999, z: -999, r: 1, y: 0 };
};

function decorate(mb, def, hw, hd) {
  const th = def.deco; if (!th) return; const r = mb.rng;
  for (let i = 0; i < (def.decoN ?? 14); i++) {
    const x = r.range(-hw + 3, hw - 3), z = r.range(-hd + 3, hd - 3);
    if (!mb.free(x, z, 2.2)) continue;
    if (Math.abs(z) > hd - 11 && Math.abs(x) < 20 && def.arch !== 'canyon' && def.arch !== 'docks') continue;
    if (def.arch === 'canyon' || def.arch === 'docks') { if (Math.abs(x) > hw - 12) continue; }
    mb.prop(th, x, z, { s: r.range(0.9, 1.4) });
    if (th === 'palm' || th === 'pine' || th === 'tree' || th === 'cactus') mb.box(x, 0, z, 0.7, 4, 0.7, 'inv');
    if (th === 'rubble' || th === 'iceSpike') mb.box(x, 0, z, 1.4, 1.4, 1.4, 'inv');
  }
}

// ---------------------------------------------------------------- Kartenliste
export const MAP_DEFS = [
  { id: 'training_yard', name: 'Übungshof', arch: 'courtyard', theme: 'lab', seed: 101, W: 60, D: 60, size: 'S', desc: 'Faire Arena mit Mittelplattform.', best: ['duel', 'ffa'] },
  { id: 'neon_district', name: 'Neon District', arch: 'town', theme: 'neon', seed: 202, W: 96, D: 96, size: 'L', desc: 'Regennasse Stadtblöcke und Dächer.' },
  { id: 'foundry', name: 'Foundry 7', arch: 'facility', theme: 'industrial', seed: 303, W: 78, D: 78, n: 3, size: 'M', desc: 'Gießerei: Räume, Türen, Oberlichter.', ceil: true },
  { id: 'skyline', name: 'Skyline Rooftops', arch: 'towers', theme: 'skyline', seed: 404, W: 72, D: 72, size: 'M', desc: 'Türme und Brücken über der Stadt.' },
  { id: 'fort_gaia', name: 'Fort Gaia', arch: 'courtyard', theme: 'military', seed: 505, W: 70, D: 66, size: 'M', desc: 'Militärstützpunkt mit Kisten-Labyrinth.' },
  { id: 'orbit', name: 'Orbit Station', arch: 'ring', theme: 'space', seed: 606, W: 76, D: 76, size: 'M', desc: 'Ringkorridore um ein Zentrum.' },
  { id: 'isla_verde', name: 'Isla Verde', arch: 'courtyard', theme: 'tropical', seed: 707, W: 74, D: 64, size: 'M', desc: 'Tropische Insel mit Palmen.', deco: 'palm', decoN: 18 },
  { id: 'glacier', name: 'Glacier Peak', arch: 'canyon', theme: 'snow', seed: 808, W: 112, D: 44, size: 'L', desc: 'Verschneite Schlucht mit Plateaus.', deco: 'pine', decoN: 16, groundKind: 'ground' },
  { id: 'dunes', name: 'Dunes', arch: 'canyon', theme: 'desert', seed: 909, W: 104, D: 46, size: 'L', desc: 'Sandsteinschlucht, offene Duelle.', deco: 'cactus', decoN: 10, groundKind: 'ground' },
  { id: 'chrome_alley', name: 'Chrome Alley', arch: 'town', theme: 'cyber', seed: 1010, W: 92, D: 92, size: 'L', desc: 'Magenta-Neon, enge Gassen.' },
  { id: 'helix_lab', name: 'Helix Lab', arch: 'facility', theme: 'lab', seed: 1111, W: 84, D: 84, n: 3, size: 'M', desc: 'Sterile Labortrakte.', ceil: true },
  { id: 'starship', name: 'Starship Deck', arch: 'ring', theme: 'starship', seed: 1212, W: 70, D: 70, size: 'M', desc: 'Raumschiff-Korridore, Hexboden.', ceil: true },
  { id: 'bunker12', name: 'Bunker 12', arch: 'facility', theme: 'bunker', seed: 1313, W: 72, D: 72, n: 3, size: 'M', desc: 'Unterirdisch, düster, nah.', ceil: true },
  { id: 'harbor9', name: 'Harbor 9', arch: 'docks', theme: 'harbor', seed: 1414, W: 98, D: 64, size: 'L', desc: 'Container, Lagerhallen, Hafenlicht.' },
  { id: 'airfield', name: 'Airfield', arch: 'docks', theme: 'military', seed: 1515, W: 104, D: 60, size: 'L', desc: 'Flugfeld mit Hangars.', cover: 7 },
  { id: 'lava_core', name: 'Lava Core', arch: 'towers', theme: 'volcano', seed: 1616, W: 70, D: 70, size: 'M', desc: 'Basaltturm über Glut.' },
  { id: 'frostbite', name: 'Frostbite', arch: 'courtyard', theme: 'ice', seed: 1717, W: 66, D: 66, size: 'M', desc: 'Eiswelt mit Schneefall.', deco: 'iceSpike', decoN: 12 },
  { id: 'jungle_ruins', name: 'Jungle Ruins', arch: 'courtyard', theme: 'jungle', seed: 1818, W: 72, D: 68, size: 'M', desc: 'Überwucherte Tempelanlage.', deco: 'tree', decoN: 20, kinds: ['crate', 'low', 'tall', 'pillar', 'rock'] },
  { id: 'castle_keep', name: 'Castle Keep', arch: 'courtyard', theme: 'castle', seed: 1919, W: 68, D: 68, size: 'M', desc: 'Burghof mit Zinnen.', kinds: ['low', 'tall', 'pillar', 'crate'] },
  { id: 'apex_stadium', name: 'Apex Stadium', arch: 'stadium', theme: 'arena', seed: 2020, W: 84, D: 84, size: 'L', desc: 'Versenkte Arena mit Tribünen.' },
  { id: 'skyscraper', name: 'Skyscraper Peak', arch: 'towers', theme: 'sunset', seed: 2121, W: 78, D: 66, size: 'M', desc: 'Dachlandschaft im Abendrot.' },
  { id: 'metro_depot', name: 'Metro Depot', arch: 'facility', theme: 'metro', seed: 2222, W: 80, D: 80, n: 4, size: 'L', desc: 'U-Bahn-Depot, vier mal vier Hallen.', ceil: true },
  { id: 'avocado_grove', name: 'Avocado Grove', arch: 'courtyard', theme: 'avocado', seed: 2323, W: 62, D: 62, size: 'S', desc: 'Der Hausplatz – grün & terracotta.', deco: 'tree', decoN: 10 },
  { id: 'rift_canyon', name: 'Rift Canyon', arch: 'canyon', theme: 'volcano', seed: 2424, W: 108, D: 48, size: 'L', desc: 'Glühende Schlucht mit Aschefall.', groundKind: 'ground' },
  // Training / Spezial
  { id: 'range', name: 'Schießstand', arch: 'range', theme: 'lab', seed: 7, W: 56, D: 72, size: 'M', special: true, desc: 'Ziele, Bahnen, Waffentests.' },
  { id: 'parkour1', name: 'Bewegungsparcours', arch: 'parkour', theme: 'cyber', seed: 8, W: 150, D: 110, size: 'L', special: true, desc: 'Springen, Rutschen, Zeitrekord.' },
];
export const PLAY_MAPS = MAP_DEFS.filter((m) => !m.special);

const cache = new Map();
export function getMap(id) {
  if (cache.has(id)) return cache.get(id);
  const def = MAP_DEFS.find((m) => m.id === id) || MAP_DEFS[0];
  const mb = new MB(def); mb.theme = THEMES[def.theme];
  A[def.arch](mb, def);
  const hw = mb.W / 2, hd = mb.D / 2;
  const bounds = def.arch === 'parkour' ? { minX: -hw - 2, maxX: hw + 2, minZ: -hd - 2, maxZ: hd + 2 } : { minX: -hw, maxX: hw, minZ: -hd, maxZ: hd };
  const map = { id: def.id, name: def.name, def, themeId: def.theme, theme: mb.theme, W: mb.W, D: mb.D, boxes: mb.boxes, spawns: mb.spawns, props: mb.props, lights: mb.lights, pts: mb.pts, targets: mb.targets, checkpoints: mb.checkpoints, bounds, killY: def.arch === 'parkour' ? -8 : -30 };
  cache.set(id, map); return map;
}
