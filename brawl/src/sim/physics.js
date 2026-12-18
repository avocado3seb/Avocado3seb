// Bewegung, Projektile, Flächeneffekte, Begleiter (Turm/Helfer/Köder) und Aufsammel-Items
import { clamp, dist, dist2, TAU, lerp, angDiff } from '../util.js';
import { T, SOLID, SHOT_BLOCK, HAZARD, collides, nearestFree, damageTile, onPlatform, platPos } from './arena.js';
import { DT, dealDamage, heal, ev, speedOf, applyStatus, knock, enemiesOf, makeObjEnt, kill } from './core.js';
import { spawnProj, explode, tileDestroyed, tryAttack, trySuper, tryGadget, tryHyper } from './abilities.js';

const HAZ_DPS = 1300;

function tryMove(a, e, dx, dy) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.25));
  const sx = dx / n, sy = dy / n; let hit = false;
  for (let i = 0; i < n; i++) {
    if (!collides(a, e.x + sx, e.y, e.r)) e.x += sx; else { hit = true; e.vx = 0; e.kx *= 0.3; }
    if (!collides(a, e.x, e.y + sy, e.r)) e.y += sy; else { hit = true; e.vy = 0; e.ky *= 0.3; }
  }
  return hit;
}

export function updateEntity(sim, e, dt) {
  if (!e.alive) return;
  const a = sim.arena;
  if (e.kind === 'turret' || e.kind === 'pet' || e.kind === 'decoy') return updateMinion(sim, e, dt);
  if (e.kind !== 'brawler') return updateObj(sim, e, dt);
  // Timer
  e.atkCd -= dt; e.gadgetCd -= dt; e.teleCd -= dt; e.padCd -= dt; e.spawnProt -= dt;
  if (e.stunT > 0) e.stunT -= dt; if (e.slowT > 0) e.slowT -= dt; if (e.hasteT > 0) e.hasteT -= dt; if (e.rageT > 0) e.rageT -= dt;
  if (e.invisT > 0) e.invisT -= dt; if (e.revealT > 0) e.revealT -= dt; if (e.reflectT > 0) e.reflectT -= dt; if (e.hyperT > 0) e.hyperT -= dt;
  if (e.shieldT > 0) { e.shieldT -= dt; if (e.shieldT <= 0) e.shield = 0; }
  if (e.anim.atk > 0) e.anim.atk -= dt; if (e.anim.sup > 0) e.anim.sup -= dt;
  if (e.burnT > 0) { e.burnT -= dt; e.burnAcc = (e.burnAcc || 0) + e.burnDps * dt; if (e.burnAcc >= 60) { dealDamage(sim, sim.byId(e.burnSrc), e, e.burnAcc, { noCharge: true, noCrit: true, noOnHit: true }); e.burnAcc = 0; } if (!e.alive) return; }
  if (e.mod.regen && sim.t - e.lastDmgT > e.mod.regenDelay && e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.mod.regen * dt);
  // Munition
  if (e.reloadDelay > 0) e.reloadDelay -= dt;
  else if (e.ammo < e.ammoMax) {
    let rl = e.atk.reload * e.mod.reload;
    if (e.mod.bushReload < 1 && a.at(e.x, e.y) === T.BUSH) rl *= e.mod.bushReload;
    if (e.hasteT > 0) rl *= 0.8;
    if (sim.rules?.reload) rl *= sim.rules.reload;
    e.ammo = Math.min(e.ammoMax, e.ammo + dt / rl);
  }
  // Verlauf für Zeitsprung
  e.histT = (e.histT || 0) + dt;
  if (e.histT >= 0.25) { e.histT = 0; e.hist.push({ x: e.x, y: e.y, hp: e.hp }); if (e.hist.length > 12) e.hist.shift(); }
  // Burst-Warteschlange
  for (let i = e.queue.length - 1; i >= 0; i--) {
    const q = e.queue[i]; q.t -= dt;
    if (q.t <= 0) { spawnProj(sim, e, { ang: q.ang, speed: e.atk.speed, r: e.atk.r, dmg: q.d, range: e.atk.range, kind: 'bullet', pierce: q.pierce }); e.queue.splice(i, 1); ev(sim, { k: 'shoot', x: e.x, y: e.y, id: e.id, ang: q.ang, kind: 'burst', b: e.brawlerId }); }
  }
  // Aktionen
  if (sim.phase === 'play' && !sim.frozen) { tryHyper(sim, e); tryGadget(sim, e); trySuper(sim, e); tryAttack(sim, e); }
  else { e.input.atk = e.input.sup = e.input.gad = e.input.hyp = 0; }

  // Luft (Sprung/Sprungfeld)
  if (e.air) {
    const A = e.air; A.t += dt; const k = Math.min(1, A.t / A.T);
    e.x = lerp(A.sx, A.tx, k); e.y = lerp(A.sy, A.ty, k); e.z = A.h * 4 * k * (1 - k);
    if (k >= 1) {
      e.z = 0;
      if (collides(a, e.x, e.y, e.r)) { const q = nearestFree(a, e.x, e.y, e.r); e.x = q.x; e.y = q.y; }
      const L = A.land; e.air = null;
      if (L && L.kind === 'jump') { explode(sim, e.x, e.y, L.r, L.dmg, e, e.team, { stun: L.stun, color: 0xffd060, knock: 5 }); ev(sim, { k: 'land', x: e.x, y: e.y }); }
      else ev(sim, { k: 'land', x: e.x, y: e.y, soft: true });
    }
    return;
  }
  // Sturmangriff
  if (e.dash) {
    const D = e.dash; const step = Math.min(D.left, D.sp * dt);
    const n = Math.max(1, Math.ceil(step / 0.25)); let stop = false;
    for (let i = 0; i < n && !stop; i++) {
      const s = step / n; const nx = e.x + D.dx * s, ny = e.y + D.dy * s;
      if (collides(a, nx, ny, e.r)) {
        const cx = Math.floor(e.x + D.dx * (e.r + 0.3)), cy = Math.floor(e.y + D.dy * (e.r + 0.3));
        const res = damageTile(a, cx, cy, Math.max(D.dmg, 1500)); if (res > 0) tileDestroyed(sim, cx, cy, res);
        stop = true; break;
      }
      e.x = nx; e.y = ny;
      if (D.dmg > 0) for (const t of sim.ents) {
        if (!t.alive || t.team === e.team || t.noTarget || t.air || D.hit.has(t.id)) continue;
        if (dist2(t.x, t.y, e.x, e.y) < (e.r + t.r + 0.15) ** 2) { D.hit.add(t.id); dealDamage(sim, e, t, D.dmg, { zone: 'dash' }); knock(t, -D.dy, D.dx, 5); applyStatus(t, 'stun', { t: 0.3 }); }
      }
    }
    D.left -= step; if (D.left <= 0.01 || stop) e.dash = null;
    e.vx = D.dx * D.sp * 0.3; e.vy = D.dy * D.sp * 0.3;
    e.moving = true; e.anim.dashing = true;
    return;
  }
  e.anim.dashing = false;
  moveBrawler(sim, e, dt);
}

function moveBrawler(sim, e, dt) {
  const a = sim.arena, inp = e.input;
  let mx = inp.mx, my = inp.my; const mag = Math.hypot(mx, my);
  if (mag > 1) { mx /= mag; my /= mag; }
  const tile = a.at(e.x, e.y);
  let spd = speedOf(sim, e) * (tile === T.BOOST ? 1.55 : 1);
  const lock = e.stunT > 0 || sim.phase !== 'play' || sim.frozen || e.noMove;
  const tvx = lock ? 0 : mx * spd, tvy = lock ? 0 : my * spd;
  const k = tile === T.ICE ? 0.045 : 0.5;
  e.vx += (tvx - e.vx) * k; e.vy += (tvy - e.vy) * k;
  if (tile === T.ICE && !lock && mag < 0.05) { e.vx *= 0.985; e.vy *= 0.985; }
  e.kx *= 0.8; e.ky *= 0.8;
  let dx = (e.vx + e.kx) * dt, dy = (e.vy + e.ky) * dt;
  const plat = a.plats.length ? onPlatform(a, e.x, e.y, sim.t) : null;
  if (plat) { const p0 = platPos(plat, sim.t - dt), p1 = platPos(plat, sim.t); dx += p1.x - p0.x; dy += p1.y - p0.y; }
  tryMove(a, e, dx, dy);
  e.x = clamp(e.x, 0.5, a.w - 0.5); e.y = clamp(e.y, 0.5, a.h - 0.5);
  const sp = Math.hypot(e.vx, e.vy);
  e.moving = sp > 0.6;
  if (!lock && sp > 0.8 && sim.t - e.lastAtkT > 0.45) e.face = Math.atan2(e.vy, e.vx);
  // Bodenfelder
  if (tile === T.PAD && e.padCd <= 0) {
    const ang = sp > 0.6 ? Math.atan2(e.vy, e.vx) : e.face;
    let d = 5.5, q;
    do { q = { x: clamp(e.x + Math.cos(ang) * d, 1.5, a.w - 1.5), y: clamp(e.y + Math.sin(ang) * d, 1.5, a.h - 1.5) }; d -= 0.5; } while (d > 1.5 && collides(a, q.x, q.y, e.r) && false);
    const f = nearestFree(a, q.x, q.y, e.r);
    e.air = { t: 0, T: 0.7, sx: e.x, sy: e.y, tx: f.x, ty: f.y, h: 3, land: { kind: 'plain' } }; e.padCd = 1.2;
    ev(sim, { k: 'pad', x: e.x, y: e.y });
  } else if (tile === T.TELE && e.teleCd <= 0) {
    for (const tp of a.teles) {
      const da = dist(e.x, e.y, tp.a.x, tp.a.y), db = dist(e.x, e.y, tp.b.x, tp.b.y);
      if (da < 0.9 || db < 0.9) { const to = da < db ? tp.b : tp.a; ev(sim, { k: 'vanish', x: e.x, y: e.y, c: 0x66ccff }); e.x = to.x; e.y = to.y; e.teleCd = 1.5; ev(sim, { k: 'vanish', x: e.x, y: e.y, c: 0x66ccff, arrive: true }); break; }
    }
  }
  // Gefahrenfelder
  if (HAZARD[tile] && !e.flying) {
    const safe = tile === T.VOID && onPlatform(a, e.x, e.y, sim.t);
    if (!safe) {
      if (sim.mode?.onHazard) sim.mode.onHazard(sim, e, dt);
      else { e.hazAcc = (e.hazAcc || 0) + HAZ_DPS * dt; if (e.hazAcc >= 100) { dealDamage(sim, null, e, e.hazAcc, { noCharge: true, noCrit: true }); e.hazAcc = 0; ev(sim, { k: 'burnfx', x: e.x, y: e.y, void: tile === T.VOID }); } }
    }
  }
  e.anim.t += dt * (e.moving ? 1 : 0.3);
}

function updateObj(sim, e, dt) {
  e.atkCd -= dt; if (e.stunT > 0) e.stunT -= dt; if (e.slowT > 0) e.slowT -= dt; if (e.burnT > 0) { e.burnT -= dt; dealDamage(sim, null, e, e.burnDps * dt, { noCharge: true }); }
  if (e.life > 0) { e.life -= dt; }
  if (e.anim.atk > 0) e.anim.atk -= dt;
  if (e.shieldT > 0) { e.shieldT -= dt; if (e.shieldT <= 0) e.shield = 0; }
  if (e.kind === 'siegebot' && sim.mode?.updateBot) sim.mode.updateBot(sim, e, dt);
  if (e.kind === 'boss' && sim.mode?.updateBoss) sim.mode.updateBoss(sim, e, dt);
  if (e.kind === 'minion' && sim.mode?.updateMinion) sim.mode.updateMinion(sim, e, dt);
  if (e.kind === 'dummy' && e.path) { e.t0 += dt; const k = Math.sin(e.t0 * e.pathSp) * e.pathAmp; e.x = e.path.x + e.path.dx * k; e.y = e.path.y + e.path.dy * k; }
  e.anim.t += dt;
}

function updateMinion(sim, e, dt) {
  const a = sim.arena;
  e.life -= dt; e.cd -= dt; e.atkCd -= dt; if (e.stunT > 0) e.stunT -= dt;
  const owner = sim.byId(e.owner);
  if (e.life <= 0) {
    if (e.kind === 'decoy') explode(sim, e.x, e.y, 2.0, e.dmg, owner || e, e.team, { color: 0xffd060 });
    e.alive = false; ev(sim, { k: 'vanish', x: e.x, y: e.y, c: 0xffffff }); return;
  }
  const rng = e.range;
  let tgt = null, bd = rng * rng;
  if (e.kind !== 'decoy') for (const t of sim.ents) {
    if (!t.alive || t.team === e.team || t.noTarget || t.air || t.spawnProt > 0) continue;
    if (t.kind === 'brawler' && !sim.visibleFor(e.team, t)) continue;
    const d = dist2(t.x, t.y, e.x, e.y); if (d < bd) { if (e.kind === 'turret' && !sim.los(e.x, e.y, t.x, t.y)) continue; bd = d; tgt = t; }
  }
  if (e.kind === 'turret') {
    if (tgt && e.cd <= 0 && e.stunT <= 0) {
      e.cd = e.rate; const ang = Math.atan2(tgt.y - e.y, tgt.x - e.x); e.face = ang;
      spawnProj(sim, e, { ang, x: e.x, y: e.y, speed: 17, r: 0.28, dmg: e.dmg, range: e.range + 1, kind: 'bullet', color: e.color });
      ev(sim, { k: 'shoot', x: e.x, y: e.y, id: e.id, ang, kind: 'bullet', b: owner?.brawlerId ?? 0, turret: true });
    }
  } else if (e.kind === 'pet') {
    let gx, gy;
    if (tgt) { gx = tgt.x; gy = tgt.y; } else if (owner && owner.alive) { gx = owner.x; gy = owner.y; } else { gx = e.x; gy = e.y; }
    const d = Math.hypot(gx - e.x, gy - e.y);
    if (d > (tgt ? 0.9 : 2.2) && e.stunT <= 0) { const ang = Math.atan2(gy - e.y, gx - e.x); e.face = ang; tryMoveObj(a, e, Math.cos(ang) * e.speed * dt, Math.sin(ang) * e.speed * dt); }
    if (tgt && d < e.r + tgt.r + 0.6 && e.cd <= 0) { e.cd = e.rate; dealDamage(sim, owner, tgt, e.dmg, { zone: 'pet', noCharge: true }); knock(tgt, tgt.x - e.x, tgt.y - e.y, 2); ev(sim, { k: 'swing', x: e.x, y: e.y, ang: e.face, range: 1, arc: 2, c: 0xffffff }); }
  } else if (e.kind === 'decoy') {
    const sp = e.speed * 0.7;
    const nx = e.x + Math.cos(e.dir) * sp * dt, ny = e.y + Math.sin(e.dir) * sp * dt;
    if (collides(a, nx, ny, e.r)) e.dir += 1.6 + sim.rng.next(); else { e.x = nx; e.y = ny; }
    e.face = e.dir;
  }
  e.anim.t += dt;
}
function tryMoveObj(a, e, dx, dy) {
  if (!collides(a, e.x + dx, e.y, e.r)) e.x += dx;
  if (!collides(a, e.x, e.y + dy, e.r)) e.y += dy;
}

// ---- Projektile -----------------------------------------------------------------
export function updateProjectiles(sim, dt) {
  const a = sim.arena;
  for (let pi = sim.projs.length - 1; pi >= 0; pi--) {
    const p = sim.projs[pi];
    if (p.dead) { sim.projs.splice(pi, 1); continue; }
    if (p.life > 0) { p.life -= dt; if (p.life <= 0) { p.dead = true; if (p.splash) detonate(sim, p); continue; } }
    if (p.lob) {
      const L = p.lob; L.t += dt; const k = Math.min(1, L.t / L.T);
      p.x = lerp(L.sx, L.tx, k); p.y = lerp(L.sy, L.ty, k); p.z = 0.5 + 3.2 * 4 * k * (1 - k);
      if (k >= 1) { p.dead = true; detonate(sim, p); }
      continue;
    }
    if (p.home) {
      let best = null, bd = 64;
      for (const t of sim.ents) { if (!t.alive || t.team === p.team || t.noTarget || t.air) continue; const d = dist2(t.x, t.y, p.x, p.y); if (d < bd) { const da = Math.abs(angDiff(p.ang, Math.atan2(t.y - p.y, t.x - p.x))); if (da < 1.3) { bd = d; best = t; } } }
      if (best) { const want = Math.atan2(best.y - p.y, best.x - p.x); const da = angDiff(p.ang, want); p.ang += clamp(da, -p.home * dt, p.home * dt); p.vx = Math.cos(p.ang) * p.speed; p.vy = Math.sin(p.ang) * p.speed; }
    }
    if (p.kind === 'boom' && p.back) {
      const o = sim.byId(p.owner); if (o) { const want = Math.atan2(o.y - p.y, o.x - p.x); p.vx = Math.cos(want) * p.speed * 1.1; p.vy = Math.sin(want) * p.speed * 1.1; if (dist(o.x, o.y, p.x, p.y) < 0.8) { p.dead = true; continue; } }
      else { p.dead = true; continue; }
    }
    const steps = Math.max(1, Math.ceil((p.speed * dt) / 0.3));
    const sx = (p.vx * dt) / steps, sy = (p.vy * dt) / steps, sl = Math.hypot(sx, sy);
    for (let s = 0; s < steps && !p.dead; s++) {
      p.x += sx; p.y += sy; p.dist += sl;
      const t = a.at(p.x, p.y);
      if (t === T.BUSH && a.breakBush) damageTile(a, Math.floor(p.x), Math.floor(p.y), p.dmg * 0.3);
      if (SHOT_BLOCK[t]) {
        if (p.bounce > 0) {
          p.x -= sx; p.y -= sy;
          const bx = SHOT_BLOCK[a.at(p.x + sx, p.y)] === 1, by = SHOT_BLOCK[a.at(p.x, p.y + sy)] === 1;
          if (bx || !by) p.vx = -p.vx;
          if (by || !bx) p.vy = -p.vy;
          p.ang = Math.atan2(p.vy, p.vx); p.bounce--; p.hit.clear();
          ev(sim, { k: 'spark', x: p.x, y: p.y, c: p.color });
          const wx = Math.floor(p.x + Math.sign(sx) * 0.6), wy = Math.floor(p.y + Math.sign(sy) * 0.6);
          const res = damageTile(a, wx, wy, p.dmg * 0.4); if (res > 0) tileDestroyed(sim, wx, wy, res);
          continue;
        }
        const cx = Math.floor(p.x), cy = Math.floor(p.y);
        const res = damageTile(a, cx, cy, p.dmg * (p.kind === 'flame' ? 0.5 : 1)); if (res > 0) tileDestroyed(sim, cx, cy, res);
        if (p.kind === 'boom') { p.back = true; p.hit.clear(); p.vx = -p.vx; p.vy = -p.vy; }
        else { p.dead = true; if (p.splash) detonate(sim, p); else ev(sim, { k: 'impact', x: p.x, y: p.y, c: p.color, wall: true }); }
        break;
      }
      // Spiegel
      for (const r of sim.ents) {
        if (r.reflectT > 0 && r.team !== p.team && r.alive && dist2(r.x, r.y, p.x, p.y) < 2.4 * 2.4 && !p.lob) {
          p.team = r.team; p.owner = r.id; p.vx = -p.vx; p.vy = -p.vy; p.ang += Math.PI; p.hit.clear(); ev(sim, { k: 'spark', x: p.x, y: p.y, c: 0xffffff }); break;
        }
      }
      for (const t of sim.ents) {
        if (!t.alive || t.team === p.team || t.noTarget || t.air || p.hit.has(t.id) || t.spawnProt > 0) continue;
        const rr = p.r + t.r * (t.big > 1 ? 1 : 1);
        if (dist2(t.x, t.y, p.x, p.y) < rr * rr) {
          hitEnt(sim, p, t);
          if (p.dead) break;
        }
      }
      if (sim.ball && sim.ballHitProj) sim.ballHitProj(p);
      if (p.dead) break;
      if (p.dist >= p.range) {
        if (p.kind === 'boom' && !p.back) { p.back = true; p.hit.clear(); }
        else { p.dead = true; if (p.splash) detonate(sim, p); break; }
      }
    }
  }
}

function detonate(sim, p) {
  const o = sim.byId(p.owner);
  explode(sim, p.x, p.y, p.splash, p.dmg, o, p.team, { color: p.color, eff: p.eff, big: p.big, knock: p.sup ? 5 : 3 });
}
function hitEnt(sim, p, t) {
  const owner = sim.byId(p.owner);
  p.hit.add(t.id);
  if (p.splash) { p.dead = true; detonate(sim, p); return; }
  const off = Math.hypot(t.x - p.x, t.y - p.y) / (p.r + t.r);
  const zone = off < 0.38 ? 'center' : off > 0.88 ? 'graze' : 'body';
  const m = zone === 'center' ? 1.1 : zone === 'graze' ? 0.92 : 1;
  dealDamage(sim, owner, t, p.dmg * m, { eff: p.eff, zone });
  knock(t, p.vx, p.vy, p.knock || (p.kind === 'pellet' ? 0.8 : p.kind === 'flame' ? 0 : 1.4));
  ev(sim, { k: 'impact', x: p.x, y: p.y, c: p.color, zone });
  if (p.pierce > 0) p.pierce--; else if (p.kind !== 'boom' && p.kind !== 'flame') p.dead = true;
}

// ---- Flächen ---------------------------------------------------------------------
export function updateAreas(sim, dt) {
  for (let i = sim.areas.length - 1; i >= 0; i--) {
    const A = sim.areas[i]; A.t -= dt; A.tick += dt;
    const owner = sim.byId(A.owner);
    if (A.kind === 'mine') {
      A.armT -= dt;
      if (A.armT <= 0) for (const t of sim.ents) {
        if (!t.alive || t.team === A.team || t.noTarget || t.air || t.kind === 'safe') continue;
        if (dist2(t.x, t.y, A.x, A.y) < (A.r + t.r) ** 2) { explode(sim, A.x, A.y, A.n || 1.5, A.dmg, owner, A.team, { color: 0xff5a3a }); A.t = 0; break; }
      }
    } else if (A.kind === 'vortex' || A.kind === 'freeze' || A.kind === 'slow') {
      for (const t of sim.ents) {
        if (!t.alive || t.team === A.team || t.noTarget || t.air) continue;
        const d = Math.hypot(t.x - A.x, t.y - A.y);
        if (d < A.r + t.r) {
          if (A.kind === 'vortex' && t.kind !== 'boss') knock(t, A.x - t.x, A.y - t.y, A.pull * dt * 1.6);
          if (A.kind !== 'vortex') applyStatus(t, 'slow', { t: 0.35, m: 1 - A.slow, force: false });
        }
      }
    }
    if (A.tick >= 0.4) {
      const k = A.tick; A.tick = 0;
      if (A.kind === 'heal') { for (const t of sim.ents) if (t.alive && t.team === A.team && t.kind === 'brawler' && dist2(t.x, t.y, A.x, A.y) < (A.r + 0.2) ** 2) heal(sim, owner, t, t.maxHp * A.hps * k); }
      else if (A.dps) for (const t of sim.ents) if (t.alive && t.team !== A.team && !t.noTarget && !t.air && dist2(t.x, t.y, A.x, A.y) < (A.r + t.r) ** 2) dealDamage(sim, owner, t, A.dps * k, { zone: 'area', noCrit: true });
    }
    if (A.t <= 0) sim.areas.splice(i, 1);
  }
}

// ---- Items ------------------------------------------------------------------------
export function updatePickups(sim, dt) {
  for (let i = sim.pickups.length - 1; i >= 0; i--) {
    const pk = sim.pickups[i]; pk.age = (pk.age || 0) + dt;
    if (pk.life) { pk.life -= dt; if (pk.life <= 0) { sim.pickups.splice(i, 1); continue; } }
    if (pk.vx || pk.vy) { pk.x += pk.vx * dt; pk.y += pk.vy * dt; pk.vx *= 0.9; pk.vy *= 0.9; if (collides(sim.arena, pk.x, pk.y, 0.2)) { pk.vx = pk.vy = 0; const q = nearestFree(sim.arena, pk.x, pk.y, 0.3); pk.x = q.x; pk.y = q.y; } }
    for (const e of sim.ents) {
      if (!e.alive || e.kind !== 'brawler' || e.air || (pk.noTeam != null && e.team === pk.noTeam)) continue;
      if (dist2(e.x, e.y, pk.x, pk.y) < (pk.r || 0.9) ** 2) {
        if (pk.age < (pk.delay || 0)) continue;
        let taken = true;
        if (sim.mode?.pickup) taken = sim.mode.pickup(sim, e, pk) !== false;
        else taken = defaultPickup(sim, e, pk);
        if (taken) { sim.pickups.splice(i, 1); ev(sim, { k: 'pickup', x: pk.x, y: pk.y, kind: pk.kind, id: e.id }); break; }
      }
    }
  }
}
export function defaultPickup(sim, e, pk) {
  switch (pk.kind) {
    case 'cube': e.cubes++; { const f = e.hp / e.maxHp; e.maxHp = Math.round(e.maxHp * 1.1); e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.1); } e.stats.orbs++; break;
    case 'heal': heal(sim, e, e, e.maxHp * 0.3); break;
    case 'speed': applyStatus(e, 'haste', { t: 6, m: 1.4 }); break;
    case 'power': e.rageT = 8; e.rageM = 1.4; break;
    case 'shield': applyStatus(e, 'shield', { amount: e.maxHp * 0.4, t: 8 }); break;
    case 'ammo': e.ammo = e.ammoMax; e.hasteT = Math.max(e.hasteT, 3); e.hasteM = Math.max(e.hasteM, 1.15); break;
    case 'super': e.superCh = Math.min(1, e.superCh + 0.5); break;
    default: return false;
  }
  return true;
}
