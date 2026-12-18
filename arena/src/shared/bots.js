// KI-Gegner: Wahrnehmung, Pfadsuche (Nav-Gitter), Zielen mit Fehler/Reaktionszeit, Schießen, Modus-Ziele
import { MOVE, stepBody, eyeOf } from './movement.js';
import { WEAPONS } from './weapons.js';
import { clamp, angDiff, DEG } from './util.js';

const PREF = { sg: 5, smg: 10, ar: 18, dmr: 28, sniper: 38, lmg: 20, energy: 16, pistol: 12, melee: 1.6 };

function initAI(sim, p) {
  const r = sim.rng;
  return { sense: r.next() * 0.2, tgt: 0, last: null, seen: -99, vis: false, react: 0, aimHead: false, path: [], pi: 0, goal: null, goalT: 0, repathT: 0, strafeDir: r.sign(), strafeT: 0, errY: 0, errP: 0, errT: 0, bt: 0, burstOn: false, adsT: 0, fireWait: 0, stuckT: 0, lx: p.x, lz: p.z, unstuck: 0, role: p.id % 3 === 0 ? 'defend' : 'attack', wander: null };
}

export function botThink(sim, p, dt) {
  const ai = p.ai || (p.ai = initAI(sim, p));
  const D = p.diff, t = sim.t, world = sim.world, ws = p.weapons[p.cur]; if (!ws) return;
  const w = WEAPONS[ws.id];
  const frozen = sim.phase === 'freeze' && !sim.mode.training;
  const eyeY = eyeOf(p);
  const enemies = sim.list().filter((q) => q.alive && q.id !== p.id && !q.dummy && q.prot <= 0.9 && (!sim.mode.teams || q.team !== p.team));

  // ---- Wahrnehmung
  ai.sense -= dt;
  if (ai.sense <= 0) {
    ai.sense = 0.12 + sim.rng.next() * 0.06;
    let best = null, bd = 1e9;
    for (const q of enemies) {
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d > D.sight || d >= bd) continue;
      const ang = Math.abs(angDiff(p.yaw, Math.atan2(-dx, -dz)));
      if (ang > 1.25 && d > 7) continue;
      const hq = q.crouch ? MOVE.hCrouch : MOVE.hStand;
      if (world.los(p.x, eyeY, p.z, q.x, q.y + hq * 0.62, q.z) || world.los(p.x, eyeY, p.z, q.x, q.y + hq - 0.3, q.z)) { best = q; bd = d; }
    }
    if (best) {
      if (ai.tgt !== best.id) { ai.tgt = best.id; ai.react = D.react * (0.8 + sim.rng.next() * 0.6); ai.aimHead = sim.rng.chance(D.head); ai.adsT = 0; }
      ai.seen = t; ai.last = { x: best.x, y: best.y, z: best.z }; ai.vis = true;
    } else { ai.vis = false; if (t - ai.seen > D.memory) ai.tgt = 0; }
  }
  const tq = ai.tgt ? sim.players.get(ai.tgt) : null;
  if (!tq || !tq.alive) { ai.tgt = 0; ai.vis = false; }
  const engaged = ai.vis && tq;
  if (engaged) ai.react -= dt;

  // ---- Ziel / Pfad
  ai.goalT -= dt; ai.repathT -= dt;
  if (!engaged && (ai.goalT <= 0 || !ai.goal || (ai.pi >= ai.path.length && ai.repathT <= 0))) chooseGoal(sim, p, ai, enemies);
  if (engaged) { const d = Math.hypot(tq.x - p.x, tq.z - p.z); const pref = PREF[w.cls] || 15; if (d > pref * 1.3 && ai.repathT <= 0) { setGoal(sim, p, ai, tq); ai.repathT = 0.7; } }

  // ---- Bewegung
  let mx = 0, mz = 0, jump = false, crouch = false, sprint = false, ads = false;
  const follow = () => {
    const wp = ai.path[ai.pi]; if (!wp) return false;
    const dx = wp.x - p.x, dz = wp.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.75 && Math.abs(wp.y - p.y) < 1.3) { ai.pi++; return follow(); }
    const [lx, lz] = toLocal(p.yaw, dx / (d || 1), dz / (d || 1)); mx = lx; mz = lz;
    if (wp.y - p.y > 0.5 && d < 2.2) jump = true;
    return true;
  };
  const dist = engaged ? Math.hypot(tq.x - p.x, tq.z - p.z) : 0;
  const pref = PREF[w.cls] || 15;
  if (engaged) {
    ai.strafeT -= dt; if (ai.strafeT <= 0) { ai.strafeDir = sim.rng.sign(); ai.strafeT = 0.5 + sim.rng.next() * 1.3; }
    const wantAds = (w.cls === 'sniper' || w.cls === 'dmr' || w.cls === 'ar' || w.cls === 'energy' || w.cls === 'lmg') && dist > 14;
    ads = wantAds; ai.adsT = wantAds ? ai.adsT + dt : 0;
    if (dist > pref * 1.4 || w.cls === 'melee') { // annähern
      if (!follow()) { const [lx, lz] = toLocal(p.yaw, (tq.x - p.x) / (dist || 1), (tq.z - p.z) / (dist || 1)); mx = lx; mz = lz; }
      sprint = w.cls === 'melee' || dist > pref * 2.2;
    } else {
      mx = ai.strafeDir * D.strafe * (w.cls === 'sniper' ? 0.15 : 1); mz = dist < pref * 0.45 ? -0.8 : sim.rng.chance(0.02) ? 0.5 : 0;
      if ((w.cls === 'sniper' || w.cls === 'dmr') && dist > 25) { crouch = ai.strafeDir > 0; mx = 0; }
      if (D.id >= 2 && sim.rng.chance(dt * 0.5)) jump = true;
    }
  } else if (ai.pi < ai.path.length) { follow(); sprint = true; }
  else if (!sim.mode.training) { mz = 0.4; mx = 0; }
  // stecken geblieben?
  ai.stuckT += dt;
  if (ai.stuckT > 0.8) {
    const moved = Math.hypot(p.x - ai.lx, p.z - ai.lz); ai.lx = p.x; ai.lz = p.z; ai.stuckT = 0;
    if ((mz !== 0 || mx !== 0) && moved < 0.3 && !frozen) { ai.unstuck = 0.55; ai.strafeDir = sim.rng.sign(); if (ai.repathT <= 0) { ai.goalT = 0; ai.repathT = 1; } }
  }
  if (ai.unstuck > 0) { ai.unstuck -= dt; jump = true; mx = ai.strafeDir; mz = Math.max(mz, 0.3); }

  // ---- Zielen
  let desYaw = p.yaw, desPitch = 0, hitR = 0.1, errAng = 9;
  const turn = D.turn * DEG * dt;
  if (engaged) {
    const hq = tq.crouch ? MOVE.hCrouch : MOVE.hStand, ty = ai.aimHead ? tq.y + hq - 0.26 : tq.y + hq * 0.62;
    const lead = D.id >= 3 ? 0.08 : 0; const tx = tq.x + tq.vx * lead, tz = tq.z + tq.vz * lead;
    const dx = tx - p.x, dz = tz - p.z, dy = ty - eyeY, h = Math.hypot(dx, dz);
    desYaw = Math.atan2(-dx, -dz); desPitch = Math.atan2(dy, h);
    ai.errT -= dt;
    if (ai.errT <= 0) {
      ai.errT = 0.25 + sim.rng.next() * 0.2;
      const mag = D.aim * DEG * (1 + h / 45) * (1 + Math.hypot(tq.vx, tq.vz) / 9) * (ads ? 0.75 : 1) * (p.onGround ? 1 : 1.6);
      ai.errY = (sim.rng.next() * 2 - 1) * mag; ai.errP = (sim.rng.next() * 2 - 1) * mag * 0.7;
    }
    const sy = desYaw + ai.errY, sp = desPitch + ai.errP;
    p.yaw += clamp(angDiff(p.yaw, sy), -turn, turn); p.pitch += clamp(sp - p.pitch, -turn, turn);
    errAng = Math.hypot(angDiff(p.yaw, desYaw) * Math.cos(p.pitch), p.pitch - desPitch); hitR = Math.atan(0.3 / Math.max(2, h));
  } else {
    const wp = ai.path[ai.pi] || ai.last;
    if (wp && (mx || mz)) { desYaw = Math.atan2(-(wp.x - p.x), -(wp.z - p.z)); }
    else desYaw = p.yaw + Math.sin(t * 0.7 + p.id) * 0.01;
    p.yaw += clamp(angDiff(p.yaw, desYaw), -turn * 0.6, turn * 0.6); p.pitch += clamp(-p.pitch, -turn * 0.4, turn * 0.4);
  }
  p.ads = ads;

  // ---- Feuern / Nachladen / Waffenwechsel
  if (!frozen) {
    if (engaged) {
      if (ws.mag <= 0 && p.weapons.length > 1) { const alt = p.weapons.findIndex((x, i) => i !== p.cur && x.mag > 0 && WEAPONS[x.id].slot !== 'melee'); if (alt >= 0) sim.switchWeapon(p.id, alt); }
      if (w.cls !== 'melee' && p.cur !== 0 && ws.mag <= 0) { /* bleibt */ }
      let can = ai.react <= 0 && errAng < hitR * 1.3 + 0.015 && (dist < (w.cls === 'melee' ? w.melee : w.range * 0.5 + 40));
      if (w.scope || w.cls === 'dmr') can = can && ai.adsT > w.adsTime + 0.12;
      if (can) {
        ai.bt -= dt;
        if (w.mode === 'auto') {
          if (ai.bt <= 0) { ai.burstOn = !ai.burstOn; const r = ai.burstOn ? D.burst : D.pause; ai.bt = r[0] + sim.rng.next() * (r[1] - r[0]); }
          if (ai.burstOn) shoot(sim, p, w);
        } else { ai.fireWait -= dt; if (ai.fireWait <= 0 && shoot(sim, p, w)) ai.fireWait = 0.05 + sim.rng.next() * (0.35 - D.id * 0.07); }
      }
    } else {
      if (p.cur !== 0 && p.weapons[0] && p.weapons[0].mag > 0 && sim.rng.chance(dt * 2)) sim.switchWeapon(p.id, 0);
      if (ws.mag < w.mag * 0.4 && w.slot !== 'melee') sim.reload(p.id);
    }
  }
  const speed = w.speed * D.speed * (sim.mut.speed || 1) * (sim.mode.speedMul || 1);
  stepBody(world, p, { mx, mz, jump, crouch, sprint, ads }, dt, { speed, grav: sim.mut.grav || 1, frozen });
}

function shoot(sim, p, w) {
  const eye = eyeOf(p); const cp = Math.cos(p.pitch);
  const d = [-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp];
  return sim.tryShoot(p, [p.x, eye, p.z], d, (sim.rng.next() * 1e9) | 0, sim.t);
}
function toLocal(yaw, wx, wz) { // Welt → (rechts, vor)
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  return [wx * cy + wz * -sy, wx * -sy + wz * -cy];
}
function setGoal(sim, p, ai, g) {
  const nav = sim.rt.nav; ai.goal = { x: g.x, y: g.y ?? 0, z: g.z };
  ai.path = nav.path(p, ai.goal); ai.pi = 0; ai.repathT = 0.6;
}
function chooseGoal(sim, p, ai, enemies) {
  const m = sim.mode, r = sim.rng; ai.goalT = 3 + r.next() * 3; let g = null;
  if (ai.last && sim.t - ai.seen < p.diff.memory + 1.5) g = ai.last;
  else if (m.type === 'koth') { const h = sim.map.pts.hill; g = { x: h.x + r.range(-2.5, 2.5), y: h.y, z: h.z + r.range(-2.5, 2.5) }; if (sim.hill.owner === p.team && r.chance(0.5) && enemies.length) g = near(enemies, p, r); }
  else if (m.type === 'ctf') {
    const own = sim.flags[p.team], en = sim.flags[1 - p.team]; const base = sim.map.pts.flags[p.team];
    if (p.hasFlag >= 0) g = { x: base.x, y: 0, z: base.z };
    else if (own.state !== 'base') g = { x: own.x, y: own.y, z: own.z };
    else if (ai.role === 'defend') g = { x: base.x + r.range(-9, 9), y: 0, z: base.z + r.range(-9, 9) };
    else g = { x: en.x, y: en.y, z: en.z };
  } else if (enemies.length) g = near(enemies, p, r);
  else { const n = sim.rt.nav.randomNode(r); g = { x: n.x, y: n.y, z: n.z }; }
  if (!g) { const n = sim.rt.nav.randomNode(r); g = { x: n.x, y: n.y, z: n.z }; }
  // etwas Streuung, damit Bots nicht in einer Reihe laufen
  if (!ai.last || g !== ai.last) { g = { x: g.x + r.range(-3, 3), y: g.y, z: g.z + r.range(-3, 3) }; }
  setGoal(sim, p, ai, g);
}
function near(enemies, p, r) {
  const s = [...enemies].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
  const q = s[Math.min(s.length - 1, r.chance(0.3) ? 1 : 0)]; return { x: q.x, y: q.y, z: q.z };
}
