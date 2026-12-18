// Bots: 4 Schwierigkeitsgrade × 7 Spielstrategien
import { clamp, dist, dist2, TAU, angDiff } from '../util.js';
import { T, SOLID, HAZARD, los, bfsNext, onPlatform } from './arena.js';

export const DIFFS = {
  easy: { react: 0.45, err: 0.3, lead: 0, dodge: 0, retreat: 0.18, sup: 0.45, speed: 0.92, name: 'Leicht' },
  normal: { react: 0.28, err: 0.14, lead: 0.5, dodge: 0.15, retreat: 0.28, sup: 0.8, speed: 1, name: 'Normal' },
  hard: { react: 0.16, err: 0.07, lead: 0.85, dodge: 0.5, retreat: 0.33, sup: 1, speed: 1, name: 'Schwer' },
  expert: { react: 0.09, err: 0.025, lead: 1, dodge: 0.9, retreat: 0.36, sup: 1, speed: 1.02, name: 'Experte' },
};
export const STRATEGIES = {
  aggressor: { name: 'Draufgänger', pref: 0.5, desc: 'Sucht den Nahkampf und drängt Gegner zurück.' },
  kiter: { name: 'Fernkämpfer', pref: 0.9, desc: 'Hält Abstand und zieht sich bei Nähe zurück.' },
  ambusher: { name: 'Hinterhalt', pref: 0.55, desc: 'Lauert in Büschen und schlägt aus dem Versteck zu.' },
  support: { name: 'Beschützer', pref: 0.75, desc: 'Bleibt bei Verbündeten und hilft ihnen.' },
  objective: { name: 'Zielstrebig', pref: 0.7, desc: 'Verfolgt das Missionsziel, kämpft nur nebenbei.' },
  flanker: { name: 'Flankierer', pref: 0.6, desc: 'Umkreist Gegner und greift von der Seite an.' },
  camper: { name: 'Stellungskämpfer', pref: 0.8, desc: 'Hält eine Position und verteidigt sie.' },
};
const ROLE_STRAT = { tank: 'aggressor', fighter: 'aggressor', assassin: 'flanker', sniper: 'kiter', thrower: 'kiter', support: 'support', controller: 'camper', trapper: 'ambusher', gunner: 'objective', mage: 'kiter' };
export const stratFor = (def, i = 0) => (i % 5 === 0 ? ['objective', 'aggressor', 'kiter', 'ambusher'][(i / 5) % 4 | 0] : ROLE_STRAT[def.role] || 'objective');

const TARGET_KINDS = new Set(['brawler', 'pet', 'decoy', 'turret', 'boss', 'dummy', 'minion', 'siegebot', 'safe', 'base', 'chest']);
const OFFENSIVE = new Set(['dash', 'jump', 'bomb', 'volley', 'stunblast', 'vortex', 'megabeam', 'barrage', 'chain', 'freeze', 'pull', 'decoy', 'teleport', 'mines', 'turret', 'summon']);

export function makeAI(diff = 'normal', strat = 'objective', rngSeed = 1) {
  return { diff, strat, t: 0, tgt: 0, mx: 0, my: 0, strafe: 1, strafeT: 0, fireT: 0.2, wx: 0, wy: 0, path: null, pathT: 0, stuck: 0, lx: 0, ly: 0, sup: 0 };
}

function pickTarget(sim, e, ai, maxD) {
  let best = null, bs = 1e9;
  for (const t of sim.ents) {
    if (!t.alive || t.team === e.team || t.noTarget || !TARGET_KINDS.has(t.kind) || t.spawnProt > 0) continue;
    if (t.kind === 'brawler' && !sim.visibleFor(e.team, t)) continue;
    const d = dist(t.x, t.y, e.x, e.y); if (d > maxD) continue;
    if (t.air) continue;
    let s = d;
    if (t.kind === 'brawler') s -= (1 - t.hp / t.maxHp) * 4;
    if (t.kind === 'turret' || t.kind === 'pet' || t.kind === 'decoy') s += 2.5;
    if (t.id === ai.tgt) s -= 1.5;
    if ((t.kind === 'safe' || t.kind === 'base') && sim.mode?.aiPrefersObj) s -= 5;
    if (!sim.los(e.x, e.y, t.x, t.y) && e.atk.kind !== 'lob') s += 3;
    if (s < bs) { bs = s; best = t; }
  }
  return best;
}

function goTo(sim, e, ai, gx, gy) {
  const d = Math.hypot(gx - e.x, gy - e.y);
  if (d < 0.3) return { x: 0, y: 0, d };
  let tx = gx, ty = gy;
  if (!los(sim.arena, e.x, e.y, gx, gy, SOLID) || sim.arena.at(e.x, e.y) === T.ICE) {
    const w = bfsNext(sim.arena, e.x, e.y, gx, gy, 6);
    if (w) { tx = w.x; ty = w.y; }
  }
  const dd = Math.hypot(tx - e.x, ty - e.y) || 1;
  return { x: (tx - e.x) / dd, y: (ty - e.y) / dd, d };
}

function think(sim, e, ai, dif) {
  const range = e.atk.range, isMelee = e.atk.kind === 'melee';
  const aware = Math.max(9, range + 3);
  const tgt = pickTarget(sim, e, ai, aware);
  ai.tgt = tgt ? tgt.id : 0;
  const goal = sim.mode?.aiGoal ? sim.mode.aiGoal(sim, e, ai) : null;
  const hpR = e.hp / e.maxHp;
  let mx = 0, my = 0;
  const strat = ai.strat;
  ai.strafeT -= 0.2; if (ai.strafeT <= 0) { ai.strafe = sim.rng.next() < 0.5 ? 1 : -1; ai.strafeT = 1 + sim.rng.next() * 1.8; }
  let fightWeight = 1;
  if (tgt) {
    const dx = tgt.x - e.x, dy = tgt.y - e.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    let pref = isMelee ? 1.3 : range * STRATEGIES[strat].pref;
    if (tgt.kind === 'boss') pref = Math.max(pref, tgt.r + range * 0.5);
    let towards = 0;
    const retreat = hpR < dif.retreat && tgt.kind === 'brawler' && !(goal && goal.hold);
    if (retreat) towards = -1;
    else if (d > pref * 1.12) towards = 1;
    else if (d < pref * 0.72 && !isMelee) towards = strat === 'aggressor' ? 0.2 : -0.9;
    if (strat === 'ambusher' && sim.arena.at(e.x, e.y) === T.BUSH && d > range * 0.6 && !retreat) towards = 0;
    const sFac = strat === 'flanker' ? 0.9 : strat === 'kiter' ? 0.6 : 0.4;
    let tx = ux * towards, ty = uy * towards;
    if (towards > 0 && !los(sim.arena, e.x, e.y, tgt.x, tgt.y, SOLID)) { const g = goTo(sim, e, ai, tgt.x, tgt.y); tx = g.x; ty = g.y; }
    mx = tx - uy * ai.strafe * sFac * (Math.abs(towards) < 0.5 ? 1.2 : 0.5);
    my = ty + ux * ai.strafe * sFac * (Math.abs(towards) < 0.5 ? 1.2 : 0.5);
    fightWeight = d < range + 2 ? 1 : 0.5;
  }
  if (goal && (!tgt || goal.prio > fightWeight - 0.3 || strat === 'objective')) {
    const gd = Math.hypot(goal.x - e.x, goal.y - e.y);
    if (gd > (goal.r || 1.2)) { const g = goTo(sim, e, ai, goal.x, goal.y); const w = goal.prio ?? 1; mx = tgt ? mx * (1 - w * 0.6) + g.x * w : g.x; my = tgt ? my * (1 - w * 0.6) + g.y * w : g.y; }
    else if (!tgt) { mx = my = 0; }
  } else if (!tgt && !goal) {
    // Standard: zur Mitte / gegnerischer Seite
    const tx = sim.arena.w / 2 + (e.team === 0 ? 3 : -3) * (sim.arena.kind === 'ffa' ? 0 : 1), ty = sim.arena.h / 2;
    const g = goTo(sim, e, ai, tx, ty); mx = g.x * 0.8; my = g.y * 0.8;
  }
  if (strat === 'support' && !goal) {
    let ally = null, bd = 1e9; for (const o of sim.ents) if (o !== e && o.alive && o.team === e.team && o.kind === 'brawler') { const d = dist2(o.x, o.y, e.x, e.y); if (d < bd) { bd = d; ally = o; } }
    if (ally && bd > 16) { const g = goTo(sim, e, ai, ally.x, ally.y); mx += g.x; my += g.y; }
  }
  ai.mx = mx; ai.my = my;
  ai.tgtObj = tgt;
  decideAbilities(sim, e, ai, dif, tgt, hpR);
}

function decideAbilities(sim, e, ai, dif, tgt, hpR) {
  const inp = e.input;
  const d = tgt ? dist(tgt.x, tgt.y, e.x, e.y) : 99;
  // Super
  if (e.superCh >= 1 && e.def && e.stunT <= 0) {
    const S = e.sup; const k = S.kind;
    let use = false;
    if (OFFENSIVE.has(k)) { const R = (S.range || S.radius || 6) + (k === 'stunblast' ? 0.5 : 1.2); use = !!tgt && d < R && sim.rng.next() < dif.sup; if (k === 'stunblast') use = !!tgt && d < (S.radius + 0.5); }
    else if (k === 'heal' || k === 'healzone') use = hpR < 0.6 || (tgt && hpR < 0.8);
    else if (k === 'shield' || k === 'reflect' || k === 'smoke') use = !!tgt && d < 8;
    else if (k === 'haste' || k === 'rage' || k === 'invis') use = !!tgt && d < 9;
    else if (k === 'timewarp') use = hpR < 0.4 && !!tgt;
    else use = !!tgt && d < 8;
    if (use) { inp.sup = 1; ai.supAim = true; }
  }
  // Gadget
  if (e.gadget && e.gadgetUses > 0 && e.gadgetCd <= 0) {
    const g = e.gadget.kind; let use = false;
    if (g === 'heal' || g === 'regenpad') use = hpR < 0.55;
    else if (g === 'shield' || g === 'rage' || g === 'pulse' || g === 'mine' || g === 'decoy' || g === 'slowfield') use = !!tgt && d < 6;
    else if (g === 'speed' || g === 'dash' || g === 'blink' || g === 'invis') use = (!!tgt && d > 7) || (hpR < 0.35 && !!tgt);
    else if (g === 'reload') use = e.ammo < 0.5 && !!tgt;
    else if (g === 'charge') use = e.superCh < 0.6 && !!tgt;
    if (use && sim.rng.next() < dif.sup) inp.gad = 1;
  }
  if (e.hyperOK && e.hyperCh >= 1 && tgt && d < 9) inp.hyp = 1;
}

export function aiUpdate(sim, e, dt) {
  const ai = e.ai, inp = e.input;
  if (!e.alive || sim.phase !== 'play') { inp.mx = inp.my = 0; return; }
  const dif = DIFFS[ai.diff] || DIFFS.normal;
  ai.t -= dt;
  if (ai.t <= 0) { ai.t = dif.react * (0.7 + sim.rng.next() * 0.6) * 0.7; think(sim, e, ai, dif); }
  let mx = ai.mx, my = ai.my;
  const tgt = ai.tgtObj && ai.tgtObj.alive ? ai.tgtObj : null;
  // Projektile ausweichen
  if (dif.dodge > 0 && sim.rng.next() < dif.dodge * 0.25) {
    for (const p of sim.projs) {
      if (p.team === e.team || p.lob || p.dead) continue;
      const rx = e.x - p.x, ry = e.y - p.y; const d = Math.hypot(rx, ry);
      if (d > 4.5 || d < 0.5) continue;
      const dot = (rx * p.vx + ry * p.vy) / (d * p.speed);
      if (dot > 0.85) { const side = (rx * p.vy - ry * p.vx) > 0 ? 1 : -1; mx += (-p.vy / p.speed) * side * -1.5; my += (p.vx / p.speed) * side * -1.5; break; }
    }
  }
  // Gefahren umgehen
  const m0 = Math.hypot(mx, my);
  if (m0 > 0.01) {
    const ang = Math.atan2(my, mx);
    for (const off of [0, 0.7, -0.7, 1.4, -1.4]) {
      const a2 = ang + off; const px = e.x + Math.cos(a2) * 1.1, py = e.y + Math.sin(a2) * 1.1;
      const tt = sim.arena.at(px, py);
      const bad = (HAZARD[tt] && !onPlatform(sim.arena, px, py, sim.t)) || (sim.mode?.aiAvoid && sim.mode.aiAvoid(sim, px, py));
      if (!bad) { mx = Math.cos(a2) * m0; my = Math.sin(a2) * m0; break; }
    }
  }
  // Festhängen lösen
  ai.stuck += dt; if (ai.stuck > 0.6) { ai.stuck = 0; if (dist(e.x, e.y, ai.lx, ai.ly) < 0.25 && m0 > 0.3) { ai.strafe = -ai.strafe; ai.t = 0; ai.nudge = 0.5; } ai.lx = e.x; ai.ly = e.y; }
  if (ai.nudge > 0) { ai.nudge -= dt; const a3 = Math.atan2(my, mx) + 1.2 * ai.strafe; mx = Math.cos(a3); my = Math.sin(a3); }
  const mm = Math.hypot(mx, my);
  if (mm > 1) { mx /= mm; my /= mm; }
  inp.mx = mx * dif.speed; inp.my = my * dif.speed;
  // Zielen und Schießen
  if (tgt) {
    const A = e.atk; const d = dist(tgt.x, tgt.y, e.x, e.y);
    const spd = A.speed || 30; const tf = d / spd * dif.lead;
    let px = tgt.x + (tgt.vx || 0) * tf, py = tgt.y + (tgt.vy || 0) * tf;
    const dx = px - e.x, dy = py - e.y;
    let ang = Math.atan2(dy, dx) + (sim.rng.next() - 0.5) * 2 * dif.err;
    inp.aimAng = ang; inp.aimDist = Math.hypot(dx, dy);
    if (e.sup && e.sup.aim === 'dir' && e.superCh >= 1) inp.aimAng = ang;
    ai.fireT -= dt;
    const inRange = d < A.range * (A.kind === 'lob' ? 1.0 : 0.98) + tgt.r * 0.5;
    const clear = A.kind === 'lob' || sim.los(e.x, e.y, tgt.x, tgt.y);
    if (inRange && clear && e.ammo >= 1 && ai.fireT <= 0 && e.atkCd <= 0) {
      inp.atk = 1; ai.fireT = dif.react * (0.4 + sim.rng.next() * 0.8);
    }
  }
  if (sim.mode?.aiAct) sim.mode.aiAct(sim, e);
}
