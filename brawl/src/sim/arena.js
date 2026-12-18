// Arena-Raster, Layout-Generatoren (11 Stile), Hindernisse, Hazards, Teleporter, Plattformen
import { RNG, hashStr } from '../util.js';
import { THEME, SIZES, ARENA_BY_ID } from '../data/world.js';

export const T = { FLOOR: 0, WALL: 1, BREAK: 2, BUSH: 3, WATER: 4, LAVA: 5, ICE: 6, CRATE: 7, PAD: 8, TELE: 9, SECRET: 10, VOID: 11, BOOST: 12, RAISED: 13, NET: 14 };
const mk = (...ids) => { const a = new Uint8Array(32); ids.forEach((i) => (a[i] = 1)); return a; };
export const SOLID = mk(T.WALL, T.BREAK, T.CRATE, T.WATER, T.NET);
export const SHOT_BLOCK = mk(T.WALL, T.BREAK, T.CRATE);
export const HAZARD = mk(T.LAVA, T.VOID);
export const TILE_HP = { [T.BREAK]: 3200, [T.CRATE]: 3600, [T.BUSH]: 1800 };
const CHARS = '.#xb~^icpts' + 'v>rn';
export const charOf = (t) => CHARS[t] || '.';

export class Arena {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.t = new Uint8Array(w * h);
    this.hp = new Float32Array(w * h);
    this.ver = 0;
    this.spawnTeam = [[], []]; this.spawnFFA = [];
    this.marks = {}; this.teles = []; this.plats = [];
    this.theme = null; this.name = ''; this.themeId = 'city'; this.breakBush = false; this.sym = 'x';
  }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? T.WALL : this.t[y * this.w + x]; }
  set(x, y, v) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) { this.t[y * this.w + x] = v; this.hp[y * this.w + x] = TILE_HP[v] || 0; this.ver++; } }
  at(fx, fy) { return this.get(Math.floor(fx), Math.floor(fy)); }
}

export const solidAt = (a, fx, fy) => SOLID[a.at(fx, fy)] === 1;
export const shotBlockedAt = (a, fx, fy) => SHOT_BLOCK[a.at(fx, fy)] === 1;

// Kreis gegen Raster
export function collides(a, x, y, r) {
  const x0 = Math.floor(x - r), x1 = Math.floor(x + r), y0 = Math.floor(y - r), y1 = Math.floor(y + r);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    if (!SOLID[a.get(cx, cy)]) continue;
    const nx = Math.max(cx, Math.min(x, cx + 1)), ny = Math.max(cy, Math.min(y, cy + 1));
    const dx = x - nx, dy = y - ny;
    if (dx * dx + dy * dy < r * r) return true;
  }
  return false;
}

export function los(a, x1, y1, x2, y2, blockers = SHOT_BLOCK) {
  const d = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.ceil(d / 0.4);
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (blockers[a.at(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)]) return false;
  }
  return true;
}

export function nearestFree(a, x, y, r = 0.45) {
  if (!collides(a, x, y, r)) return { x, y };
  for (let ring = 1; ring < 12; ring++) {
    for (let k = 0; k < 16; k++) {
      const an = (k / 16) * Math.PI * 2;
      const nx = x + Math.cos(an) * ring * 0.6, ny = y + Math.sin(an) * ring * 0.6;
      if (!collides(a, nx, ny, r) && !HAZARD[a.at(nx, ny)]) return { x: nx, y: ny };
    }
  }
  return { x: a.w / 2, y: a.h / 2 };
}

// Zerstörbare Felder beschädigen. Gibt den Typ zurück, wenn zerstört.
export function damageTile(a, cx, cy, dmg) {
  const t = a.get(cx, cy);
  if (t !== T.BREAK && t !== T.CRATE && !(t === T.BUSH && a.breakBush)) return 0;
  const i = cy * a.w + cx;
  a.hp[i] -= dmg;
  if (a.hp[i] <= 0) { a.t[i] = T.FLOOR; a.ver++; return t; }
  return -1; // beschädigt
}

export function platPos(p, t) {
  const k = (Math.sin((t / p.period + p.phase) * Math.PI * 2) + 1) / 2;
  return { x: p.ax + (p.bx - p.ax) * k, y: p.ay + (p.by - p.ay) * k };
}
export function onPlatform(a, x, y, t) {
  for (const p of a.plats) { const q = platPos(p, t); if (Math.abs(x - q.x) < p.w / 2 && Math.abs(y - q.y) < p.h / 2) return p; }
  return null;
}

// ---- Wegfindung (BFS) -------------------------------------------------------
let _seen = null, _par = null, _q = null;
export function bfsNext(a, sx, sy, tx, ty, maxLook = 5) {
  const w = a.w, h = a.h, n = w * h;
  if (!_seen || _seen.length < n) { _seen = new Int32Array(n); _par = new Int32Array(n); _q = new Int32Array(n); }
  const si = Math.floor(sy) * w + Math.floor(sx);
  let ti = Math.floor(ty) * w + Math.floor(tx);
  if (si === ti) return { x: tx, y: ty };
  _seen.fill(0, 0, n);
  let qh = 0, qt = 0; _q[qt++] = si; _seen[si] = 1; _par[si] = -1;
  let found = false;
  const walk = (c) => !SOLID[a.t[c]] && !HAZARD[a.t[c]];
  while (qh < qt) {
    const c = _q[qh++];
    if (c === ti) { found = true; break; }
    const cx = c % w, cy = (c / w) | 0;
    for (let d = 0; d < 8; d++) {
      const dx = DX[d], dy = DY[d]; const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (_seen[ni]) continue;
      if (!walk(ni) && ni !== ti) continue;
      if (dx && dy && (!walk(cy * w + nx) || !walk(ny * w + cx))) continue;
      _seen[ni] = 1; _par[ni] = c; _q[qt++] = ni;
    }
  }
  if (!found) return null;
  // Pfad zurückverfolgen, ersten Wegpunkt (maxLook Felder weit) wählen
  const path = [];
  for (let c = ti; c !== -1; c = _par[c]) path.push(c);
  path.reverse();
  let pick = Math.min(path.length - 1, maxLook);
  // so weit gehen, wie freie Sicht besteht
  while (pick > 1) { const c = path[pick]; if (los(a, sx, sy, (c % w) + 0.5, ((c / w) | 0) + 0.5, SOLID)) break; pick--; }
  const c = path[pick];
  return { x: (c % w) + 0.5, y: ((c / w) | 0) + 0.5 };
}
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

export function reachable(a, sx, sy) {
  const w = a.w, h = a.h, seen = new Uint8Array(w * h), q = [Math.floor(sy) * w + Math.floor(sx)];
  seen[q[0]] = 1;
  for (let i = 0; i < q.length; i++) {
    const c = q[i], cx = c % w, cy = (c / w) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = cx + DX[d], ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (seen[ni] || SOLID[a.t[ni]] || HAZARD[a.t[ni]]) continue;
      seen[ni] = 1; q.push(ni);
    }
  }
  return seen;
}

// ---- Generator --------------------------------------------------------------
export function buildArena(spec) {
  if (spec.custom) return fromCustom(spec);
  const base = spec.arenaId && ARENA_BY_ID[spec.arenaId] ? ARENA_BY_ID[spec.arenaId] : null;
  const themeId = spec.theme || base?.theme || 'city';
  const th = THEME[themeId] || THEME.city;
  const style = spec.style || base?.style || 'scatter';
  const seed = spec.seed ?? base?.seed ?? 1;
  const kind = spec.kind || 'team';
  const rng = new RNG(seed + (spec.variant || 0) * 7919);
  const sz = SIZES[spec.size || base?.size || 'M'];
  const w = spec.w || sz.w, h = spec.h || sz.h;
  let a;
  if (kind === 'track') a = genTrack(w, h, th, rng, spec);
  else a = genStd(w, h, th, style, rng, spec, kind);
  a.theme = th; a.themeId = th.id; a.breakBush = th.breakBush; a.name = spec.name || base?.name || th.name;
  a.kind = kind;
  return a;
}

function genStd(w, h, th, style, rng, spec, kind) {
  const a = new Arena(w, h);
  const ffa = kind === 'ffa' || kind === 'boss' || kind === 'training';
  const sym = kind === 'ffa' ? 'xy' : spec.sym || 'x';
  a.sym = sym;
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  // Spawns
  if (kind === 'ffa') {
    const n = spec.spawns || 10;
    for (let i = 0; i < n; i++) {
      const an = (i / n) * Math.PI * 2 + 0.3;
      a.spawnFFA.push({ x: cx + 0.5 + Math.cos(an) * (w / 2 - 4), y: cy + 0.5 + Math.sin(an) * (h / 2 - 4) });
    }
  } else {
    const per = spec.perTeam || 3; const gap = Math.min(3, (h - 6) / Math.max(1, per - 1) / 1.2);
    for (let i = 0; i < Math.max(per, 5); i++) {
      const oy = (i - (per - 1) / 2) * gap;
      a.spawnTeam[0].push({ x: 3.5, y: cy + 0.5 + oy });
      a.spawnTeam[1].push({ x: w - 3.5, y: cy + 0.5 + oy });
    }
    if (kind === 'boss' || kind === 'training') for (let i = 0; i < 5; i++) a.spawnFFA.push({ x: 3.5, y: cy + 0.5 + (i - 2) * 2 });
  }
  const allSpawns = [...a.spawnFFA, ...a.spawnTeam[0], ...a.spawnTeam[1]];
  const protect = (x, y) => allSpawns.some((s) => Math.abs(x + 0.5 - s.x) < 2.6 && Math.abs(y + 0.5 - s.y) < 2.6);
  // Rand
  for (let x = 0; x < w; x++) { a.t[x] = T.WALL; a.t[(h - 1) * w + x] = T.WALL; }
  for (let y = 0; y < h; y++) { a.t[y * w] = T.WALL; a.t[y * w + w - 1] = T.WALL; }
  const put = (x, y, t, force) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 1 || y < 1 || x > w - 2 || y > h - 2) return;
    const set1 = (px, py) => {
      if (px < 1 || py < 1 || px > w - 2 || py > h - 2) return;
      if (!force && protect(px, py)) return;
      a.t[py * w + px] = t;
    };
    set1(x, y);
    if (sym === 'x' || sym === 'xy') set1(w - 1 - x, y);
    if (sym === 'xy') { set1(x, h - 1 - y); set1(w - 1 - x, h - 1 - y); }
  };
  const rr = () => ({ x: rng.between(2, Math.floor(cx)), y: sym === 'xy' ? rng.between(2, Math.floor(cy)) : rng.between(2, h - 3) });
  const block = (x, y, bw, bh, t) => { for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) put(x + i, y + j, t); };
  const blob = (x, y, n, t) => { let px = x, py = y; for (let i = 0; i < n; i++) { put(px, py, t); px += rng.between(-1, 1); py += rng.between(-1, 1); } };
  const pickWall = () => (rng.chance(0.26) ? T.BREAK : T.WALL);
  const area = (w * h) / (sym === 'xy' ? 4 : 2);
  const dens = spec.density ?? 1;

  const STY = {
    cross() {
      for (let k = 0; k < area / 22 * dens; k++) { const { x, y } = rr(); if (Math.abs(x - cx) < 2.2 || Math.abs(y - cy) < 2.2) continue; block(x, y, rng.between(1, 3), rng.between(1, 3), pickWall()); }
      for (let k = 0; k < area / 40; k++) { const { x, y } = rr(); if (Math.abs(x - cx) < 3 || Math.abs(y - cy) < 3) blob(x, y, 7, T.BUSH); }
    },
    scatter() {
      for (let k = 0; k < area / 14 * dens; k++) { const { x, y } = rr(); blob(x, y, rng.between(1, 4), pickWall()); }
      for (let k = 0; k < area / 30; k++) { const { x, y } = rr(); blob(x, y, rng.between(5, 11), T.BUSH); }
    },
    bushfield() {
      for (let k = 0; k < area / 11; k++) { const { x, y } = rr(); blob(x, y, rng.between(8, 18), T.BUSH); }
      for (let k = 0; k < area / 30 * dens; k++) { const { x, y } = rr(); block(x, y, rng.between(1, 2), rng.between(1, 3), pickWall()); }
    },
    fortress() {
      for (let ring = 0; ring < 3; ring++) {
        const inset = 5 + ring * 4, x0 = inset, x1 = w - 1 - inset, y0 = inset, y1 = h - 1 - inset;
        if (x1 - x0 < 5 || y1 - y0 < 5) break;
        const door = (i) => (Math.abs(i - cx) < 2 || Math.abs(i - cy) < 2);
        for (let x = x0; x <= x1; x++) { if (!door(x)) { put(x, y0, ring === 1 ? T.BREAK : T.WALL, false); put(x, y1, ring === 1 ? T.BREAK : T.WALL, false); } }
        for (let y = y0; y <= y1; y++) { if (!(Math.abs(y - cy) < 2)) { put(x0, y, ring === 1 ? T.BREAK : T.WALL, false); put(x1, y, ring === 1 ? T.BREAK : T.WALL, false); } }
      }
      for (let k = 0; k < area / 40; k++) { const { x, y } = rr(); blob(x, y, 6, T.BUSH); }
    },
    river() {
      const hz = spec.hazard || th.hazard || 'water';
      const ht = hz === 'lava' ? T.LAVA : hz === 'void' ? T.VOID : T.WATER;
      const bridges = [Math.round(cy), 4, h - 5].slice(0, hz === 'void' ? 1 : 3);
      for (let y = 1; y < h - 1; y++) for (let x = Math.floor(cx) - 1; x <= Math.ceil(cx) + 1; x++) {
        if (bridges.some((b) => Math.abs(y - b) < 2)) continue;
        a.t[y * w + x] = ht;
      }
      if (sym === 'xy') for (let x = 1; x < w - 1; x++) for (let y = Math.floor(cy) - 1; y <= Math.ceil(cy) + 1; y++) { if (Math.abs(x - cx) < 2) continue; if ([5, w - 6, Math.round(cx)].some((b) => Math.abs(x - b) < 2)) continue; a.t[y * w + x] = ht; }
      for (let k = 0; k < area / 16 * dens; k++) { const { x, y } = rr(); if (Math.abs(x - cx) < 4) continue; blob(x, y, rng.between(1, 3), pickWall()); }
      for (let k = 0; k < area / 40; k++) { const { x, y } = rr(); blob(x, y, 7, T.BUSH); }
      a.river = true;
    },
    maze() {
      const cw = Math.floor((cx) / 2), ch = Math.floor((h - 2) / 2);
      const vis = new Set(), stack = [[1, Math.floor(ch / 2)]];
      const open = new Set(); const key = (i, j) => i + ',' + j;
      vis.add(key(...stack[0])); open.add(key(...stack[0]));
      while (stack.length) {
        const [i, j] = stack[stack.length - 1];
        const nb = [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]].filter(([x, y]) => x >= 0 && y >= 0 && x < cw && y < ch && !vis.has(key(x, y)));
        if (!nb.length) { stack.pop(); continue; }
        const [ni, nj] = rng.pick(nb); vis.add(key(ni, nj)); open.add(key(ni, nj)); open.add(`w${i + ni},${j + nj}`); stack.push([ni, nj]);
      }
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < cx; x++) {
        const i = (x - 1) >> 1, j = (y - 1) >> 1; const ex = (x - 1) % 2, ey = (y - 1) % 2;
        let wall;
        if (ex === 0 && ey === 0) wall = !open.has(key(i, j));
        else if (ex === 1 && ey === 1) wall = true;
        else if (ex === 1) wall = !open.has(`w${2 * i + 1},${j + j}`) && !open.has(`w${i + i + 1},${j + j}`) ? rng.chance(0.82) : false;
        else wall = rng.chance(0.78);
        if (wall && rng.chance(0.12)) put(x, y, T.BREAK); else if (wall) put(x, y, T.WALL);
      }
      for (let x = Math.floor(cx) - 1; x <= Math.ceil(cx) + 1; x++) for (let y = 1; y < h - 1; y++) put(x, y, T.FLOOR, true);
      for (let k = 0; k < area / 25; k++) { const { x, y } = rr(); if (a.t[y * w + x] === T.FLOOR) blob(x, y, 3, T.BUSH); }
      // Löcher in Wänden für Fluss (mehr Verbindungen)
      for (let k = 0; k < area / 18; k++) { const { x, y } = rr(); if (a.t[y * w + x] === T.WALL) put(x, y, T.FLOOR); }
    },
    ring() {
      const R = Math.min(w, h) * 0.3;
      for (let an = 0; an < 360; an += 4) {
        const r = (an * Math.PI) / 180;
        const gap = Math.abs(Math.sin(r * 2)) < 0.16;
        if (gap) continue;
        put(cx + Math.cos(r) * R * 1.25, cy + Math.sin(r) * R * 0.95, an % 24 < 8 ? T.BREAK : T.WALL, false);
      }
      for (let k = 0; k < area / 20; k++) { const { x, y } = rr(); if (Math.hypot((x - cx) / 1.25, y - cy) < R - 2) blob(x, y, 8, T.BUSH); else blob(x, y, rng.between(1, 3), pickWall()); }
    },
    pillars() {
      for (let y = 3; y < h - 3; y += 4) for (let x = 5; x < cx - 0.5; x += 4) {
        const off = ((y / 4) | 0) % 2 ? 2 : 0;
        block(x + off, y, 2, 2, ((x + y) >> 2) % 3 === 0 ? T.BREAK : T.WALL);
        if ((x + y) % 5 === 0) blob(x + off + 2, y + 3, 4, T.BUSH);
      }
    },
    diagonal() {
      for (let i = 0; i < Math.min(w, h) - 6; i += 1) {
        if (i % 5 === 2) continue;
        put(3 + i, 2 + i * (h / w) * 1.0, i % 7 === 0 ? T.BREAK : T.WALL, false);
        put(4 + i, 2 + i * (h / w), T.WALL, false);
      }
      for (let k = 0; k < area / 30; k++) { const { x, y } = rr(); blob(x, y, 7, T.BUSH); }
      for (let k = 0; k < area / 28 * dens; k++) { const { x, y } = rr(); blob(x, y, rng.between(1, 3), pickWall()); }
    },
    courtyards() {
      const cols = [Math.round(w * 0.3), Math.round(cx)], rows = h > 22 ? [Math.round(h * 0.34), Math.round(h * 0.66)] : [Math.round(h / 2)];
      for (const X of cols) for (let y = 1; y < h - 1; y++) if (!(((y * 7 + X) % 9) < 3)) put(X, y, y % 6 === 0 ? T.BREAK : T.WALL);
      for (const Y of rows) for (let x = 1; x < w - 1; x++) if (!(((x * 5 + Y) % 8) < 3)) put(x, Y, x % 7 === 0 ? T.BREAK : T.WALL);
      for (let k = 0; k < area / 22; k++) { const { x, y } = rr(); blob(x, y, rng.between(2, 5), rng.chance(0.5) ? T.BUSH : pickWall()); }
    },
    terraces() {
      for (let k = 0; k < area / 40 + 3; k++) {
        const { x, y } = rr(); const bw = rng.between(3, 6), bh = rng.between(3, 5);
        block(x, y, bw, bh, T.RAISED);
        put(x + (bw >> 1), y - 1, T.PAD); put(x + (bw >> 1), y + bh, T.PAD);
        if (rng.chance(0.6)) block(x + 1, y + 1, 1, 1, T.WALL);
      }
      for (let k = 0; k < area / 30 * dens; k++) { const { x, y } = rr(); blob(x, y, rng.between(1, 3), pickWall()); }
      for (let k = 0; k < area / 40; k++) { const { x, y } = rr(); blob(x, y, 6, T.BUSH); }
    },
  };
  STY[style]?.();
  if (spec.platforms && !a.river) STY.river();
  // Kisten (für Powerups)
  const nCrates = spec.crates ?? (kind === 'ffa' ? Math.round(area / 18) : Math.round(area / 45));
  for (let k = 0; k < nCrates; k++) { const { x, y } = rr(); if (a.t[y * w + x] === T.FLOOR) put(x, y, T.CRATE); }

  // Hazards
  const hz = spec.noHazard ? null : th.hazard;
  if (hz && !a.river && th.hazardAmt) {
    const ht = hz === 'lava' ? T.LAVA : hz === 'void' ? T.VOID : T.WATER;
    const cells = area * th.hazardAmt;
    let placed = 0;
    for (let tries = 0; tries < 60 && placed < cells; tries++) {
      const { x, y } = rr(); if (Math.hypot(x - cx, y - cy) < 4) continue;
      const rad = rng.range(1.2, 2.6);
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (Math.hypot(i, j * 1.0) < rad && a.t[(y + j) * w + x + i] === T.FLOOR) { put(x + i, y + j, ht); placed++; }
    }
  }
  if (th.ice) {
    const cells = area * th.ice; let placed = 0;
    for (let tries = 0; tries < 80 && placed < cells; tries++) {
      const { x, y } = rr(); const rad = rng.range(2, 5);
      for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) if (Math.hypot(i, j) < rad && a.t[(y + j) * w + x + i] === T.FLOOR) { put(x + i, y + j, T.ICE, true); placed++; }
    }
  }
  const free = (x, y) => a.get(x, y) === T.FLOOR;
  const f = th.feat || {};
  if (f.boost && !spec.noFeat) for (let k = 0; k < 3; k++) { const { x, y } = rr(); if ([0, 1, 2, 3].every((i) => free(x + i, y))) block(x, y, 4, 1, T.BOOST); }
  if (f.pad && !spec.noFeat) for (let k = 0; k < 2 + (kind === 'ffa' ? 1 : 0); k++) { const { x, y } = rr(); if (free(x, y) && Math.hypot(x - cx, y - cy) > 3) put(x, y, T.PAD); }
  if (f.secret && !spec.noFeat) {
    let n = 0;
    for (let tries = 0; tries < 200 && n < 3; tries++) {
      const { x, y } = rr(); if (a.get(x, y) !== T.WALL) continue;
      const hz2 = free(x - 1, y) && free(x + 1, y), vt = free(x, y - 1) && free(x, y + 1);
      if (hz2 || vt) { put(x, y, T.SECRET); n++; }
    }
  }
  if (f.tele && !spec.noFeat) {
    const pairs = kind === 'ffa' ? 2 : 1;
    for (let p = 0; p < pairs; p++) {
      for (let tries = 0; tries < 100; tries++) {
        const { x, y } = rr(); const x2 = w - 1 - x, y2 = sym === 'xy' ? (p ? y : h - 1 - y) : (h - 1 - y);
        if (free(x, y) && free(x2, y2) && Math.hypot(x - cx, y - cy) > 4 && !protect(x, y) && !protect(x2, y2)) {
          a.t[y * w + x] = T.TELE; a.t[y2 * w + x2] = T.TELE; a.teles.push({ a: { x: x + 0.5, y: y + 0.5 }, b: { x: x2 + 0.5, y: y2 + 0.5 } }); break;
        }
      }
    }
  }
  // Bewegliche Plattformen über Abgründen
  if (a.river || spec.platforms) {
    const hzT = a.t.some((v) => v === T.VOID) ? T.VOID : a.t.some((v) => v === T.LAVA) ? T.LAVA : 0;
    if (hzT && (spec.platforms || th.feat.plat)) {
      for (let i = 0; i < 3; i++) {
        const py = 4 + i * ((h - 8) / 2);
        a.plats.push({ w: 3, h: 3, ax: cx - 0.5 - 1.5, ay: py, bx: cx + 0.5 + 1.5, by: py, period: 7 + i, phase: i / 3 });
      }
    }
  }
  // Zerstörbare Kisten/Wände Lebenspunkte
  for (let i = 0; i < w * h; i++) a.hp[i] = TILE_HP[a.t[i]] || 0;
  // Spawn-Bereiche garantiert frei + Verbindungen
  for (const s of allSpawns) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const px = Math.floor(s.x) + i, py = Math.floor(s.y) + j; if (px > 0 && py > 0 && px < w - 1 && py < h - 1) a.t[py * w + px] = T.FLOOR; }
  ensureConnected(a, allSpawns);
  for (let i = 0; i < w * h; i++) a.hp[i] = TILE_HP[a.t[i]] || 0;
  a.marks.center = { x: w / 2, y: h / 2 };
  return a;
}

function carve(a, x1, y1, x2, y2) {
  let x = Math.floor(x1), y = Math.floor(y1);
  const tx = Math.floor(x2), ty = Math.floor(y2);
  const clr = (px, py) => { for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const cx = px + i, cy = py + j; if (cx > 0 && cy > 0 && cx < a.w - 1 && cy < a.h - 1) { const t = a.t[cy * a.w + cx]; if (SOLID[t] || HAZARD[t]) a.t[cy * a.w + cx] = T.FLOOR; } } };
  while (x !== tx) { clr(x, y); x += Math.sign(tx - x); }
  while (y !== ty) { clr(x, y); y += Math.sign(ty - y); }
  clr(x, y);
}
export function ensureConnected(a, spawns) {
  if (!spawns.length) return;
  const seen = reachable(a, spawns[0].x, spawns[0].y);
  for (let i = 1; i < spawns.length; i++) {
    const s = spawns[i];
    if (!seen[Math.floor(s.y) * a.w + Math.floor(s.x)]) carve(a, spawns[0].x, spawns[0].y, s.x, s.y);
  }
  const cx = Math.floor(a.w / 2), cy = Math.floor(a.h / 2);
  const s2 = reachable(a, spawns[0].x, spawns[0].y);
  if (!s2[cy * a.w + cx]) carve(a, spawns[0].x, spawns[0].y, cx, cy);
}

export function clearCircle(a, x, y, r, to = T.FLOOR) {
  for (let j = Math.floor(y - r); j <= Math.ceil(y + r); j++) for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) {
    if (i > 0 && j > 0 && i < a.w - 1 && j < a.h - 1 && Math.hypot(i + 0.5 - x, j + 0.5 - y) <= r) { a.t[j * a.w + i] = to; a.hp[j * a.w + i] = 0; }
  }
  a.ver++;
}
export function clearRect(a, x0, y0, x1, y1, to = T.FLOOR) {
  for (let j = Math.floor(y0); j <= Math.floor(y1); j++) for (let i = Math.floor(x0); i <= Math.floor(x1); i++) if (i > 0 && j > 0 && i < a.w - 1 && j < a.h - 1) { a.t[j * a.w + i] = to; a.hp[j * a.w + i] = 0; }
  a.ver++;
}

// Rennstrecke / Parkour
function genTrack(w, h, th, rng, spec) {
  const a = new Arena(w, h); a.sym = 'none';
  for (let x = 0; x < w; x++) { a.t[x] = T.WALL; a.t[(h - 1) * w + x] = T.WALL; }
  for (let y = 0; y < h; y++) { a.t[y * w] = T.WALL; a.t[y * w + w - 1] = T.WALL; }
  const cy = Math.floor(h / 2);
  const parkour = !!spec.parkour;
  const ht = parkour ? (th.hazard === 'lava' ? T.LAVA : T.VOID) : T.LAVA;
  a.marks.cps = []; a.marks.start = { x: 3, y: cy + 0.5 };
  for (let i = 0; i < 5; i++) a.spawnFFA.push({ x: 2.5 + (i % 2) * 1.2, y: cy + 0.5 + (i - 2) * 1.8 });
  const seg = 9;
  for (let sx = 9, n = 0; sx < w - 8; sx += seg, n++) {
    const kind = rng.int(parkour ? 3 : 5);
    if (parkour) {
      // Abgrund mit Plattformen: Sprungfeld davor
      if (kind === 0) { for (let y = 1; y < h - 1; y++) for (let x = sx + 2; x < sx + 6; x++) a.t[y * w + x] = ht; a.t[cy * w + sx + 1] = T.PAD; a.t[(cy - 1) * w + sx + 1] = T.PAD; a.t[(cy + 1) * w + sx + 1] = T.PAD; for (let k = 0; k < 2; k++) a.plats.push({ w: 3, h: 3, ax: sx + 4, ay: 3 + k * (h - 7), bx: sx + 4, by: 3 + k * (h - 7) + (k ? -1 : 1) * (h - 8) / 1.2, period: 4 + k, phase: k * 0.5 }); }
      else if (kind === 1) { for (let y = 1; y < h - 1; y++) if (Math.abs(y - cy) > 1) { a.t[y * w + sx + 3] = T.WALL; a.t[y * w + sx + 4] = T.WALL; } for (let y = cy - 1; y <= cy + 1; y++) a.t[y * w + sx + 3] = T.BREAK; }
      else { for (let k = 0; k < 6; k++) { const y = rng.between(2, h - 3); a.t[y * w + sx + 2 + (k % 4)] = T.WALL; } for (let x = sx + 1; x < sx + 7; x++) a.t[(cy) * w + x] = T.BOOST; }
    } else {
      if (kind === 0) { for (let k = 0; k < 4; k++) { const y = rng.between(2, h - 3); a.t[y * w + sx + 3] = T.WALL; a.t[(y + 1) * w + sx + 3] = T.WALL; } }
      else if (kind === 1) { for (let y = 2; y < h - 2; y++) for (let x = sx + 3; x < sx + 5; x++) if (Math.abs(y - cy) > 2 && rng.chance(0.85)) a.t[y * w + x] = T.BUSH; }
      else if (kind === 2) { const y0 = rng.between(3, h - 8); for (let y = y0; y < y0 + 5; y++) for (let x = sx + 2; x < sx + 6; x++) a.t[y * w + x] = ht; }
      else if (kind === 3) { for (let x = sx; x < sx + 8; x++) for (let y = cy - 2; y <= cy + 2; y++) a.t[y * w + x] = T.BOOST; for (let k = 0; k < 3; k++) a.t[rng.between(2, h - 3) * w + sx + 3 + k] = T.WALL; }
      else { for (let k = 0; k < 5; k++) a.t[rng.between(2, h - 3) * w + sx + 2 + k] = T.CRATE; }
    }
    a.marks.cps.push({ x: sx + 7, y: cy + 0.5, r: h / 2 });
  }
  a.marks.finish = { x: w - 4, y: cy + 0.5 };
  a.marks.cps.push({ x: w - 4, y: cy + 0.5, r: h / 2, finish: true });
  for (let y = cy - 1; y <= cy + 1; y++) for (let x = 1; x < 7; x++) a.t[y * w + x] = T.FLOOR;
  for (let i = 0; i < w * h; i++) a.hp[i] = TILE_HP[a.t[i]] || 0;
  a.marks.center = { x: w / 2, y: h / 2 };
  return a;
}

// ---- Text-Format (Karteneditor / Community) -------------------------------------
export function arenaToRows(a) {
  const rows = [];
  for (let y = 0; y < a.h; y++) { let s = ''; for (let x = 0; x < a.w; x++) s += charOf(a.t[y * a.w + x]); rows.push(s); }
  const put = (p, c) => { if (!p) return; const x = Math.floor(p.x), y = Math.floor(p.y); rows[y] = rows[y].slice(0, x) + c + rows[y].slice(x + 1); };
  a.spawnTeam[0].slice(0, 3).forEach((p) => put(p, 'A')); a.spawnTeam[1].slice(0, 3).forEach((p) => put(p, 'Z'));
  return rows;
}
function fromCustom(spec) {
  const { rows, theme } = spec.custom;
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const a = new Arena(w, h);
  const th = THEME[theme || spec.theme] || THEME.city;
  const tele = [];
  rows.forEach((r, y) => { for (let x = 0; x < w; x++) {
    const c = r[x] || '#';
    if (c === 'A') { a.spawnTeam[0].push({ x: x + 0.5, y: y + 0.5 }); continue; }
    if (c === 'Z') { a.spawnTeam[1].push({ x: x + 0.5, y: y + 0.5 }); continue; }
    if (c === 'S') { a.spawnFFA.push({ x: x + 0.5, y: y + 0.5 }); continue; }
    const t = CHARS.indexOf(c);
    a.t[y * w + x] = t < 0 ? T.FLOOR : t;
    if (t === T.TELE) tele.push({ x: x + 0.5, y: y + 0.5 });
  } });
  for (let i = 0; i + 1 < tele.length; i += 2) a.teles.push({ a: tele[i], b: tele[i + 1] });
  for (let x = 0; x < w; x++) { a.t[x] = T.WALL; a.t[(h - 1) * w + x] = T.WALL; }
  for (let y = 0; y < h; y++) { a.t[y * w] = T.WALL; a.t[y * w + w - 1] = T.WALL; }
  for (let i = 0; i < w * h; i++) a.hp[i] = TILE_HP[a.t[i]] || 0;
  while (a.spawnTeam[0].length < 3) a.spawnTeam[0].push({ x: 3.5, y: h / 2 + a.spawnTeam[0].length });
  while (a.spawnTeam[1].length < 3) a.spawnTeam[1].push({ x: w - 3.5, y: h / 2 + a.spawnTeam[1].length });
  if (!a.spawnFFA.length) { const n = 10; for (let i = 0; i < n; i++) { const an = (i / n) * Math.PI * 2; a.spawnFFA.push({ x: w / 2 + Math.cos(an) * (w / 2 - 3), y: h / 2 + Math.sin(an) * (h / 2 - 3) }); } }
  a.spawnFFA.forEach((s) => { const p = nearestFree(a, s.x, s.y); s.x = p.x; s.y = p.y; });
  a.theme = th; a.themeId = th.id; a.breakBush = th.breakBush; a.name = spec.name || 'Eigene Karte'; a.kind = spec.kind || 'team'; a.sym = 'none';
  a.marks.center = { x: w / 2, y: h / 2 };
  return a;
}
export { hashStr };
