// Angriffe, Supers, Gadgets und Hypercharge
import { clamp, dist, dist2, TAU } from '../util.js';
import { T, SHOT_BLOCK, SOLID, HAZARD, collides, nearestFree, damageTile, los, shotBlockedAt } from './arena.js';
import { dealDamage, heal, ev, dmgMul, applyStatus, knock, makeObjEnt, enemiesOf, inBush } from './core.js';

export function spawnProj(sim, e, o) {
  const ang = o.ang;
  const p = {
    id: sim.nid++, owner: e.id, team: e.team, x: o.x ?? e.x + Math.cos(ang) * 0.5, y: o.y ?? e.y + Math.sin(ang) * 0.5, z: 0.7, ang,
    speed: o.speed || 15, vx: Math.cos(ang) * (o.speed || 15), vy: Math.sin(ang) * (o.speed || 15), r: o.r || 0.3, dmg: o.dmg, range: o.range, dist: 0,
    kind: o.kind || 'bullet', pierce: o.pierce || 0, hit: new Set(), splash: o.splash || 0, eff: o.eff || null, color: o.color ?? projColor(e),
    bounce: o.bounce || 0, home: o.home || 0, back: false, lob: o.lob || null, sup: !!o.sup, knock: o.knock || 0, big: o.big || 1, dead: false, fx: e.skin?.fx?.proj || null,
    sx: 0, sy: 0, pos: null, life: o.life || 0,
  };
  sim.projs.push(p);
  return p;
}
const projColor = (e) => (e.skin?.projColor ?? e.def?.colors?.c3 ?? 0xffffff);

export function addArea(sim, o) {
  const a = { id: sim.nid++, kind: o.kind, x: o.x, y: o.y, r: o.r, t: o.dur, dur: o.dur, team: o.team, owner: o.owner, dps: o.dps || 0, hps: o.hps || 0, slow: o.slow || 0, armT: o.armT || 0, dmg: o.dmg || 0, color: o.color || 0xffffff, pull: o.pull || 0, stun: o.stun || 0, tick: 0, n: o.n || 0 };
  sim.areas.push(a);
  return a;
}

export function explode(sim, x, y, r, dmg, owner, team, o = {}) {
  ev(sim, { k: 'explode', x, y, r, c: o.color ?? 0xffa030, big: o.big || 0 });
  const eff = o.eff || null;
  for (const t of sim.ents) {
    if (!t.alive || t.team === team || t.noTarget || t.air) continue;
    const d = Math.hypot(t.x - x, t.y - y);
    if (d < r + t.r) {
      const falloff = o.flat ? 1 : 1 - 0.3 * clamp(d / (r + t.r), 0, 1);
      dealDamage(sim, owner, t, dmg * falloff, { eff, zone: 'blast', noCrit: true });
      knock(t, t.x - x, t.y - y, o.knock ?? 3);
      if (o.stun) applyStatus(t, 'stun', { t: o.stun });
    }
  }
  const rr = Math.ceil(r);
  for (let j = -rr; j <= rr; j++) for (let i = -rr; i <= rr; i++) {
    if (Math.hypot(i, j) <= r + 0.4) { const cx = Math.floor(x) + i, cy = Math.floor(y) + j; const res = damageTile(sim.arena, cx, cy, dmg * 0.7); if (res > 0) tileDestroyed(sim, cx, cy, res); }
  }
  if (sim.ball) sim.ballKick?.(x, y, r + 0.5, 6);
}
export function tileDestroyed(sim, cx, cy, type) {
  ev(sim, { k: 'tile', x: cx + 0.5, y: cy + 0.5, type });
  if (sim.mode?.onTile) sim.mode.onTile(sim, cx, cy, type);
}

// ---- Strahl -----------------------------------------------------------------
export function beam(sim, e, ang, range, width, dmg, o = {}) {
  const dx = Math.cos(ang), dy = Math.sin(ang), sx = e.x + dx * 0.3, sy = e.y + dy * 0.3;
  let L = 0;
  const step = 0.25;
  while (L < range) {
    const px = sx + dx * (L + step), py = sy + dy * (L + step);
    if (SHOT_BLOCK[sim.arena.at(px, py)]) {
      const cx = Math.floor(px), cy = Math.floor(py);
      const res = damageTile(sim.arena, cx, cy, dmg * 0.6 * (o.wallMul || 1)); if (res > 0) tileDestroyed(sim, cx, cy, res);
      L += step * 0.5; break;
    }
    L += step;
  }
  const hits = [];
  for (const t of sim.ents) {
    if (!t.alive || t.team === e.team || t.noTarget || t.air) continue;
    const rx = t.x - sx, ry = t.y - sy; const along = rx * dx + ry * dy;
    if (along < -t.r || along > L + t.r) continue;
    const perp = Math.abs(rx * dy - ry * dx);
    if (perp < width / 2 + t.r) hits.push({ t, along });
  }
  hits.sort((a, b) => a.along - b.along);
  const maxHits = o.pierce === false ? 1 : 99;
  for (let i = 0; i < Math.min(hits.length, maxHits); i++) {
    const t = hits[i].t;
    dealDamage(sim, e, t, dmg, { eff: o.eff, zone: 'beam' });
    if (o.stun) applyStatus(t, 'stun', { t: o.stun });
  }
  if (sim.ball) sim.ballKick?.(sx + dx * L * 0.5, sy + dy * L * 0.5, L * 0.5 + 0.5, 4, dx, dy);
  ev(sim, { k: 'beam', x: sx, y: sy, x2: sx + dx * L, y2: sy + dy * L, w: width, c: projColor(e), sup: !!o.sup });
  return L;
}

// ---- Nahkampf -----------------------------------------------------------------
function melee(sim, e, ang, range, arc, dmg, o = {}) {
  for (const t of sim.ents) {
    if (!t.alive || t.team === e.team || t.noTarget || t.air) continue;
    const d = Math.hypot(t.x - e.x, t.y - e.y);
    if (d > range + t.r) continue;
    const a = Math.atan2(t.y - e.y, t.x - e.x);
    let da = Math.abs(((a - ang + Math.PI * 3) % TAU) - Math.PI);
    if (da < arc / 2 || d < 0.9) {
      dealDamage(sim, e, t, dmg, { zone: 'melee', eff: o.eff });
      knock(t, Math.cos(ang), Math.sin(ang), o.knock ?? 3.5);
    }
  }
  for (let k = 1; k <= range; k++) {
    for (const off of [-0.6, 0, 0.6]) {
      const px = e.x + Math.cos(ang + off) * k, py = e.y + Math.sin(ang + off) * k;
      const cx = Math.floor(px), cy = Math.floor(py);
      const res = damageTile(sim.arena, cx, cy, dmg * 0.8); if (res > 0) tileDestroyed(sim, cx, cy, res);
    }
  }
  if (sim.ball) sim.ballKick?.(e.x + Math.cos(ang) * range * 0.7, e.y + Math.sin(ang) * range * 0.7, range * 0.7 + 0.4, 9, Math.cos(ang), Math.sin(ang));
  ev(sim, { k: 'swing', x: e.x, y: e.y, ang, range, arc, c: projColor(e), sup: !!o.sup });
}

// ---- Basisangriff -----------------------------------------------------------
export function tryAttack(sim, e) {
  const inp = e.input;
  if (!inp.atk) return false;
  inp.atk = 0;
  if (e.stunT > 0 || e.dash || e.air || e.ammo < 1 || e.atkCd > 0) return false;
  const ang = inp.aimAng;
  if (sim.mode?.attackOverride && sim.mode.attackOverride(sim, e, ang, inp.aimDist)) { e.atkCd = 0.4; e.face = ang; return true; }
  e.ammo -= 1; e.atkCd = e.atk.cd; e.reloadDelay = 0.4; e.face = ang; e.aimAng = ang;
  e.stats.shots++; e.anim.atk = 0.28; e.lastAtkT = sim.t; e.revealT = Math.max(e.revealT, 0.9);
  fireAttack(sim, e, ang, inp.aimDist);
  ev(sim, { k: 'shoot', x: e.x, y: e.y, id: e.id, ang, kind: e.atk.kind, b: e.brawlerId });
  return true;
}

export function fireAttack(sim, e, ang, dist) {
  const A = e.atk; const dm = dmgMul(sim, e); const d = A.dmg * dm;
  const pierce = e.mod.pierce;
  switch (A.kind) {
    case 'bullet': spawnProj(sim, e, { ang, speed: A.speed, r: A.r, dmg: d, range: A.range, kind: 'bullet', pierce }); break;
    case 'spread': {
      const n = A.n;
      for (let i = 0; i < n; i++) {
        const a = ang + (n === 1 ? 0 : (i / (n - 1) - 0.5) * A.spread) + (sim.rng.next() - 0.5) * 0.06;
        spawnProj(sim, e, { ang: a, speed: A.speed * (0.92 + sim.rng.next() * 0.16), r: A.r, dmg: d, range: A.range, kind: 'pellet', pierce });
      }
      break;
    }
    case 'burst':
      for (let i = 0; i < A.n; i++) { if (i === 0) spawnProj(sim, e, { ang, speed: A.speed, r: A.r, dmg: d, range: A.range, kind: 'bullet', pierce }); else e.queue.push({ t: i * A.gap, ang, d, pierce }); }
      break;
    case 'lob': {
      const dd = clamp(dist, A.minRange || 1.5, A.range);
      const tx = e.x + Math.cos(ang) * dd, ty = e.y + Math.sin(ang) * dd;
      const p = spawnProj(sim, e, { ang, speed: A.speed, r: 0.3, dmg: d, range: dd, kind: 'lob', splash: A.splash, lob: { sx: e.x, sy: e.y, tx, ty, t: 0, T: Math.max(0.25, dd / A.speed) }, flat: true });
      ev(sim, { k: 'marker', x: tx, y: ty, r: A.splash, t: p.lob.T, team: e.team });
      break;
    }
    case 'beam': beam(sim, e, ang, A.range, A.width, d, {}); break;
    case 'melee': melee(sim, e, ang, A.range, A.arc, d); break;
    case 'boomerang': spawnProj(sim, e, { ang, speed: A.speed, r: A.r, dmg: d, range: A.range, kind: 'boom', pierce: 99 }); break;
    case 'homing': spawnProj(sim, e, { ang, speed: A.speed, r: A.r, dmg: d, range: A.range, kind: 'homing', home: A.turn, pierce }); break;
    case 'ricochet': spawnProj(sim, e, { ang, speed: A.speed, r: A.r, dmg: d, range: A.range, kind: 'bullet', bounce: A.bounces, pierce }); break;
    case 'flame':
      for (let i = 0; i < A.n; i++) spawnProj(sim, e, { ang: ang + (sim.rng.next() - 0.5) * 0.28, speed: A.speed * (0.8 + sim.rng.next() * 0.4), r: A.r, dmg: d, range: A.range * (0.7 + 0.3 * (i / A.n)), kind: 'flame', pierce: 99, eff: { burn: A.burn.dps, burnT: A.burn.t } });
      break;
    case 'orb': {
      const eff = A.eff === 'slow' ? { slow: 0.4, slowT: 1.8 } : A.eff === 'burn' ? { burn: 240, burnT: 2.5 } : A.eff === 'poison' ? { burn: 180, burnT: 3.5 } : { stun: 0.45 };
      spawnProj(sim, e, { ang, speed: A.speed, r: A.r, dmg: d, range: A.range, kind: 'orb', eff, pierce });
      break;
    }
  }
}

// ---- Super ------------------------------------------------------------------
const SH = () => 1; // Platzhalter
function hy(e) { return e.hyperT > 0 ? 1.25 : 1; }
function spot(sim, e, S, ang, aimD, minD = 1) {
  const d = clamp(Number.isFinite(aimD) ? aimD : (S.range || 6), minD, S.range || 6);
  let x = e.x + Math.cos(ang) * d, y = e.y + Math.sin(ang) * d;
  x = clamp(x, 1.2, sim.arena.w - 1.2); y = clamp(y, 1.2, sim.arena.h - 1.2);
  return { x, y };
}
function nearbyAllies(sim, e, r) { return sim.ents.filter((o) => o.alive && o.team === e.team && o.kind === 'brawler' && dist(o.x, o.y, e.x, e.y) <= r); }

const SUPER_IMPL = {
  dash(sim, e, S, ang) { e.dash = { dx: Math.cos(ang), dy: Math.sin(ang), sp: S.speed, left: S.range * e.mod.range * hy(e), dmg: e.atk.dmg * S.mul * dmgMul(sim, e) * hy(e), hit: new Set() }; e.face = ang; },
  jump(sim, e, S, ang, aimD) {
    const p = spot(sim, e, S, ang, aimD, 1.5);
    e.air = { t: 0, T: 0.6, sx: e.x, sy: e.y, tx: p.x, ty: p.y, h: 2.6, land: { kind: 'jump', r: S.radius * hy(e), dmg: e.atk.dmg * S.mul * dmgMul(sim, e) * hy(e), stun: S.stun } };
    ev(sim, { k: 'marker', x: p.x, y: p.y, r: S.radius, t: 0.6, team: e.team });
  },
  teleport(sim, e, S, ang, aimD) {
    const p = spot(sim, e, S, ang, aimD, 1.5); const q = nearestFree(sim.arena, p.x, p.y);
    ev(sim, { k: 'vanish', x: e.x, y: e.y, c: e.def?.colors?.c3 });
    e.x = q.x; e.y = q.y; e.invisT = 0.7; e.revealT = 0;
    ev(sim, { k: 'vanish', x: e.x, y: e.y, c: e.def?.colors?.c3, arrive: true });
    explode(sim, e.x, e.y, S.radius * hy(e), e.atk.dmg * S.mul * dmgMul(sim, e), e, e.team, { color: 0xb080ff, knock: 2 });
  },
  healzone(sim, e, S, ang, aimD) { const p = spot(sim, e, S, ang, aimD, 0); addArea(sim, { kind: 'heal', x: p.x, y: p.y, r: S.radius * hy(e), dur: S.dur, team: e.team, owner: e.id, hps: S.heal, color: 0x6cff8c }); },
  shield(sim, e, S) { for (const o of nearbyAllies(sim, e, S.radius * hy(e))) applyStatus(o, 'shield', { amount: o.maxHp * S.amount, t: S.dur }); ev(sim, { k: 'ring', x: e.x, y: e.y, r: S.radius, c: 0x66ccff }); },
  turret(sim, e, S, ang, aimD) {
    const p = spot(sim, e, S, ang, aimD, 1.2); const q = nearestFree(sim.arena, p.x, p.y, 0.55);
    const t = makeObjEnt(sim, { kind: 'turret', team: e.team, x: q.x, y: q.y, hp: e.maxHp * 0.55, r: 0.55, owner: e.id, life: S.dur * (hy(e)), dmg: e.atk.dmg * S.mul * dmgMul(sim, e), rate: 0.8, range: 8.5, color: e.def.colors.c1 });
    sim.ents.push(t); ev(sim, { k: 'spawn', x: q.x, y: q.y });
  },
  mines(sim, e, S, ang, aimD) {
    const p = spot(sim, e, S, ang, aimD, 1);
    for (let i = 0; i < S.n; i++) {
      const a = (i / S.n) * TAU, rr = i ? 1.5 : 0;
      const q = nearestFree(sim.arena, p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr, 0.3);
      addArea(sim, { kind: 'mine', x: q.x, y: q.y, r: 0.8, dur: 14, team: e.team, owner: e.id, armT: 0.7 + i * 0.1, dmg: e.atk.dmg * S.mul * dmgMul(sim, e) * hy(e), color: 0xff5a3a, n: S.radius });
    }
  },
  bomb(sim, e, S, ang, aimD) {
    const dd = clamp(aimD, 1.5, S.range); const tx = e.x + Math.cos(ang) * dd, ty = e.y + Math.sin(ang) * dd;
    const p = spawnProj(sim, e, { ang, speed: 11, r: 0.5, dmg: e.atk.dmg * S.mul * dmgMul(sim, e) * hy(e), range: dd, kind: 'lob', splash: S.radius * hy(e), lob: { sx: e.x, sy: e.y, tx, ty, t: 0, T: Math.max(0.35, dd / 11) }, sup: true, big: 2 });
    ev(sim, { k: 'marker', x: tx, y: ty, r: S.radius, t: p.lob.T, team: e.team });
  },
  volley(sim, e, S, ang) {
    const n = Math.round(S.n * hy(e));
    for (let i = 0; i < n; i++) { const a = ang + (i / (n - 1) - 0.5) * 1.5; spawnProj(sim, e, { ang: a, speed: 17, r: 0.3, dmg: e.atk.dmg * S.mul * dmgMul(sim, e), range: e.atk.range * 1.1, kind: 'pellet', sup: true }); }
  },
  stunblast(sim, e, S) { explode(sim, e.x, e.y, S.radius * hy(e), e.atk.dmg * S.mul * dmgMul(sim, e), e, e.team, { color: 0xfff060, stun: S.stun, knock: 5, big: 1 }); ev(sim, { k: 'ring', x: e.x, y: e.y, r: S.radius, c: 0xfff060 }); },
  haste(sim, e, S) { for (const o of nearbyAllies(sim, e, S.radius * hy(e))) { applyStatus(o, 'haste', { t: S.dur, m: S.mul }); o.ammo = Math.min(o.ammoMax, o.ammo + 1); } ev(sim, { k: 'ring', x: e.x, y: e.y, r: S.radius, c: 0xffe14a }); },
  vortex(sim, e, S, ang, aimD) { const p = spot(sim, e, S, ang, aimD, 1); addArea(sim, { kind: 'vortex', x: p.x, y: p.y, r: S.radius * hy(e), dur: S.dur, team: e.team, owner: e.id, pull: S.pull, dps: e.atk.dmg * S.mul * dmgMul(sim, e) / S.dur, color: 0x9a6bff }); },
  megabeam(sim, e, S, ang) { beam(sim, e, ang, S.range, S.width * hy(e), e.atk.dmg * S.mul * dmgMul(sim, e) * hy(e), { sup: true, wallMul: 2 }); },
  rage(sim, e, S) { e.rageT = S.dur * hy(e); e.rageM = S.dmg; heal(sim, e, e, e.maxHp * S.heal); ev(sim, { k: 'ring', x: e.x, y: e.y, r: 2, c: 0xff4a4a }); },
  invis(sim, e, S) { e.invisT = S.dur * hy(e); applyStatus(e, 'haste', { t: S.dur, m: S.spd }); e.revealT = 0; },
  summon(sim, e, S, ang, aimD) {
    const p = spot(sim, e, S, ang, aimD, 1);
    for (let i = 0; i < S.n; i++) {
      const q = nearestFree(sim.arena, p.x + (i - 0.5) * 1.2, p.y, 0.4);
      sim.ents.push(makeObjEnt(sim, { kind: 'pet', team: e.team, x: q.x, y: q.y, hp: e.maxHp * 0.3, r: 0.4, owner: e.id, life: S.dur, dmg: e.atk.dmg * S.mul * dmgMul(sim, e), rate: 0.9, speed: e.def.speed * 1.05, color: e.def.colors.c2, def: e.def }));
      ev(sim, { k: 'spawn', x: q.x, y: q.y });
    }
  },
  freeze(sim, e, S, ang, aimD) {
    const p = spot(sim, e, S, ang, aimD, 1);
    addArea(sim, { kind: 'freeze', x: p.x, y: p.y, r: S.radius * hy(e), dur: S.dur, team: e.team, owner: e.id, slow: S.slow, color: 0x9be8ff, dps: e.atk.dmg * S.mul * dmgMul(sim, e) / S.dur });
    for (const t of enemiesOf(sim, e.team)) if (dist(t.x, t.y, p.x, p.y) < S.radius + t.r) applyStatus(t, 'stun', { t: S.stun });
    ev(sim, { k: 'explode', x: p.x, y: p.y, r: S.radius, c: 0x9be8ff });
  },
  decoy(sim, e, S, ang, aimD) {
    const p = spot(sim, e, S, ang, aimD, 1); const q = nearestFree(sim.arena, p.x, p.y, 0.45);
    const d = makeObjEnt(sim, { kind: 'decoy', team: e.team, x: q.x, y: q.y, hp: e.maxHp * 0.6, r: 0.45, owner: e.id, life: S.dur, dmg: e.atk.dmg * S.mul * dmgMul(sim, e), speed: e.def.speed * 0.9, def: e.def, face: ang });
    d.dir = ang; sim.ents.push(d);
  },
  barrage(sim, e, S, ang, aimD) {
    const p = spot(sim, e, S, ang, aimD, 1);
    const n = Math.round(S.n * hy(e)); const dmg = e.atk.dmg * S.mul * dmgMul(sim, e);
    ev(sim, { k: 'marker', x: p.x, y: p.y, r: S.radius, t: S.dur, team: e.team });
    for (let i = 0; i < n; i++) {
      const a = sim.rng.next() * TAU, rr = Math.sqrt(sim.rng.next()) * S.radius;
      const tx = p.x + Math.cos(a) * rr, ty = p.y + Math.sin(a) * rr;
      sim.timers.push({ t: 0.25 + (i / n) * S.dur, fn: () => { ev(sim, { k: 'meteor', x: tx, y: ty }); explode(sim, tx, ty, 1.3, dmg, e, e.team, { color: 0xff7a30, knock: 2 }); } });
    }
  },
  chain(sim, e, S) {
    let cur = e, hit = new Set(); const pts = [{ x: e.x, y: e.y }]; const dmg = e.atk.dmg * S.mul * dmgMul(sim, e);
    for (let i = 0; i < S.n; i++) {
      let best = null, bd = (S.radius * hy(e)) ** 2;
      for (const t of sim.ents) { if (!t.alive || t.team === e.team || t.noTarget || hit.has(t.id)) continue; const d = dist2(t.x, t.y, cur.x, cur.y); if (d < bd) { bd = d; best = t; } }
      if (!best) break;
      hit.add(best.id); dealDamage(sim, e, best, dmg * (1 - i * 0.1), { zone: 'chain', noCrit: true }); applyStatus(best, 'stun', { t: 0.3 }); pts.push({ x: best.x, y: best.y }); cur = best;
    }
    ev(sim, { k: 'chain', pts, c: projColor(e) });
  },
  pull(sim, e, S, ang) {
    let best = null, bd = 1e9; const dx = Math.cos(ang), dy = Math.sin(ang);
    for (const t of enemiesOf(sim, e.team)) { const rx = t.x - e.x, ry = t.y - e.y; const al = rx * dx + ry * dy; if (al < 0 || al > S.range) continue; if (Math.abs(rx * dy - ry * dx) < 0.9 + t.r && al < bd) { bd = al; best = t; } }
    ev(sim, { k: 'beam', x: e.x, y: e.y, x2: e.x + dx * (best ? bd : S.range), y2: e.y + dy * (best ? bd : S.range), w: 0.25, c: 0xffffff });
    if (best) { dealDamage(sim, e, best, e.atk.dmg * S.mul * dmgMul(sim, e), { zone: 'pull' }); knock(best, e.x - best.x, e.y - best.y, Math.min(14, bd * 2.4)); applyStatus(best, 'stun', { t: 0.5 }); }
  },
  reflect(sim, e, S) { e.reflectT = S.dur * hy(e); ev(sim, { k: 'ring', x: e.x, y: e.y, r: S.radius, c: 0xe0f4ff }); },
  timewarp(sim, e, S) {
    const h = e.hist[0];
    if (h) { ev(sim, { k: 'vanish', x: e.x, y: e.y, c: 0x9fe8ff }); e.x = h.x; e.y = h.y; e.hp = Math.max(e.hp, Math.min(e.maxHp, h.hp)); ev(sim, { k: 'vanish', x: e.x, y: e.y, c: 0x9fe8ff, arrive: true }); }
    for (const t of enemiesOf(sim, e.team)) if (dist(t.x, t.y, e.x, e.y) < S.radius * hy(e) + t.r) applyStatus(t, 'slow', { t: S.dur, m: 1 - S.slow });
    ev(sim, { k: 'ring', x: e.x, y: e.y, r: S.radius, c: 0x9fe8ff });
  },
  smoke(sim, e, S, ang, aimD) { const p = spot(sim, e, S, ang, aimD, 0); addArea(sim, { kind: 'smoke', x: p.x, y: p.y, r: S.radius * hy(e), dur: S.dur, team: e.team, owner: e.id, color: 0xcfd8e6 }); },
};

export function trySuper(sim, e) {
  const inp = e.input;
  if (!inp.sup) return false;
  inp.sup = 0;
  if (e.superCh < 1 || e.stunT > 0 || e.dash || e.air || !e.def) return false;
  const S = e.sup; const ang = inp.aimAng;
  e.superCh = 0; e.stats.supers++; e.face = ang; e.anim.sup = 0.5; e.revealT = Math.max(e.revealT, 0.9);
  SUPER_IMPL[S.kind](sim, e, S, ang, inp.aimDist);
  if (e.mod.shieldOnSuper) applyStatus(e, 'shield', { amount: e.maxHp * e.mod.shieldOnSuper, t: 4 });
  if (e.mod.healOnSuper) heal(sim, e, e, e.maxHp * e.mod.healOnSuper);
  if (e.hyperT > 0) e.hyperCh = Math.max(e.hyperCh, 0);
  ev(sim, { k: 'super', x: e.x, y: e.y, id: e.id, b: e.brawlerId, kind: S.kind, hyper: e.hyperT > 0 });
  if (sim.mode?.onSuper) sim.mode.onSuper(sim, e);
  return true;
}

// ---- Gadget -----------------------------------------------------------------
export function tryGadget(sim, e) {
  const inp = e.input;
  if (!inp.gad) return false;
  inp.gad = 0;
  const g = e.gadget;
  if (!g || e.gadgetUses <= 0 || e.gadgetCd > 0 || e.stunT > 0 || e.air) return false;
  e.gadgetUses--; e.gadgetCd = 1.2; e.stats.gadgets++;
  const dm = dmgMul(sim, e);
  switch (g.kind) {
    case 'heal': heal(sim, e, e, e.maxHp * g.amount); break;
    case 'shield': applyStatus(e, 'shield', { amount: e.maxHp * g.amount, t: g.dur }); break;
    case 'speed': applyStatus(e, 'haste', { t: g.dur, m: g.m }); break;
    case 'blink': {
      const ang = (Math.abs(inp.mx) + Math.abs(inp.my) > 0.2) ? Math.atan2(inp.my, inp.mx) : e.face;
      let d = g.dist; while (d > 0.5 && collides(sim.arena, e.x + Math.cos(ang) * d, e.y + Math.sin(ang) * d, e.r)) d -= 0.5;
      ev(sim, { k: 'vanish', x: e.x, y: e.y, c: e.def.colors.c3 }); e.x += Math.cos(ang) * d; e.y += Math.sin(ang) * d; ev(sim, { k: 'vanish', x: e.x, y: e.y, c: e.def.colors.c3, arrive: true }); break;
    }
    case 'pulse': explode(sim, e.x, e.y, g.radius, e.atk.dmg * g.mul * dm, e, e.team, { color: 0xc8f0ff, knock: 6 }); for (const t of enemiesOf(sim, e.team)) if (dist(t.x, t.y, e.x, e.y) < g.radius + t.r) applyStatus(t, 'slow', { t: 1.5, m: 1 - g.slow }); ev(sim, { k: 'ring', x: e.x, y: e.y, r: g.radius, c: 0xc8f0ff }); break;
    case 'mine': addArea(sim, { kind: 'mine', x: e.x, y: e.y, r: 0.8, dur: 14, team: e.team, owner: e.id, armT: 0.6, dmg: e.atk.dmg * g.mul * dm, color: 0xff5a3a, n: 1.6 }); break;
    case 'decoy': { const q = nearestFree(sim.arena, e.x + Math.cos(e.face) * 1.5, e.y + Math.sin(e.face) * 1.5, 0.45); const d = makeObjEnt(sim, { kind: 'decoy', team: e.team, x: q.x, y: q.y, hp: e.maxHp * 0.45, r: 0.45, owner: e.id, life: 5, dmg: e.atk.dmg * 0.8 * dm, speed: e.def.speed * 0.85, def: e.def, face: e.face }); d.dir = e.face; sim.ents.push(d); break; }
    case 'reload': e.ammo = e.ammoMax; break;
    case 'slowfield': addArea(sim, { kind: 'slow', x: e.x, y: e.y, r: g.radius, dur: g.dur, team: e.team, owner: e.id, slow: g.slow, color: 0x9be8ff }); break;
    case 'invis': e.invisT = g.dur; e.revealT = 0; break;
    case 'rage': e.rageT = g.dur; e.rageM = g.m; break;
    case 'dash': { const ang = (Math.abs(inp.mx) + Math.abs(inp.my) > 0.2) ? Math.atan2(inp.my, inp.mx) : e.face; e.dash = { dx: Math.cos(ang), dy: Math.sin(ang), sp: 18, left: g.dist, dmg: 0, hit: new Set() }; break; }
    case 'charge': e.superCh = Math.min(1, e.superCh + g.amount); break;
    case 'regenpad': addArea(sim, { kind: 'heal', x: e.x, y: e.y, r: g.radius, dur: g.dur, team: e.team, owner: e.id, hps: g.heal, color: 0x6cff8c }); break;
  }
  ev(sim, { k: 'gadget', x: e.x, y: e.y, id: e.id, kind: g.kind });
  return true;
}

export function tryHyper(sim, e) {
  const inp = e.input;
  if (!inp.hyp) return false;
  inp.hyp = 0;
  if (!e.hyperOK || e.hyperCh < 1 || e.hyperT > 0 || e.stunT > 0) return false;
  e.hyperT = 7; e.hyperCh = 0; e.stats.hypers++;
  applyStatus(e, 'shield', { amount: e.maxHp * 0.15, t: 4 });
  ev(sim, { k: 'hyper', x: e.x, y: e.y, id: e.id, b: e.brawlerId, c: e.def?.hyper?.color });
  return true;
}
