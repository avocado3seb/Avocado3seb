// Kern der Simulation: Entitäten, Werte, Schaden, Heilung, Statuseffekte, Sichtbarkeit
import { clamp, dist, dist2, TAU } from '../util.js';
import { BRAWLERS, lvlMul, RARITY } from '../data/brawlers.js';
import { STARS } from '../data/abilities.js';
import { T, SOLID, HAZARD, collides, nearestFree } from './arena.js';

export const DT = 1 / 30;
export const GADGET_LVL = 4, STAR_LVL = 7, HYPER_LVL = 9;
const MULT = new Set(['dmg', 'hp', 'spd', 'reload', 'range', 'dr', 'superGain', 'hyperGain', 'bushReload', 'collector']);
const MODDEF = () => ({
  dmg: 1, hp: 1, spd: 1, reload: 1, range: 1, lifesteal: 0, regen: 0, regenDelay: 3, superGain: 1, burn: 0, slow: 0, pierce: 0, kbRes: 0, dr: 1,
  crit: 0, thorns: 0, killHeal: 0, killAmmo: 0, lowHpDmg: 0, bushSpd: 0, bushDmg: 0, bushReload: 1, shieldOnSuper: 0, healOnSuper: 0, gadgetUses: 0,
  hyperGain: 1, lonely: 0, execute: 0, dodge: 0, lowHpSpd: 0, lowLifesteal: 0, stealth: 0, collector: 1,
});
function mergeMods(m, add) {
  for (const k in add) {
    if (MULT.has(k)) m[k] *= add[k];
    else if (k === 'regenDelay') m[k] = add[k];
    else if (k === 'kbRes' || k === 'stealth') m[k] = Math.max(m[k], add[k]);
    else m[k] += add[k];
  }
}

export const atkTotal = (atk) => atk.dmg * (atk.n || 1) * (atk.kind === 'flame' ? 0.9 : 1);
export const ev = (sim, o) => { if (sim.wantEvents) sim.events.push(o); };


export function makeBrawler(sim, o) {
  const def = o.def || BRAWLERS[o.brawler % BRAWLERS.length];
  const lvl = o.level || 1;
  const all = sim.cfg.allUnlocked;
  const mod = MODDEF();
  mergeMods(mod, def.passive.mods);
  const sp = o.star != null && (lvl >= STAR_LVL || all) ? def.stars[o.star] : null;
  if (sp) mergeMods(mod, sp.mods);
  if (o.bond) { const b = def.bond.kind.k; mergeMods(mod, b === 'hp' ? { hp: 1.08 } : b === 'dmg' ? { dmg: 1.06 } : b === 'spd' ? { spd: 1.05 } : b === 'reload' ? { reload: 0.92 } : { superGain: 1.15 }); }
  if (o.mods) mergeMods(mod, o.mods);
  const lm = lvlMul(lvl);
  const e = {
    id: sim.nid++, kind: 'brawler', team: o.team ?? 0, name: o.name || def.name, isHuman: !!o.isHuman, def, lvl, skin: o.skin || null, brawlerId: def.id,
    x: o.x || 0, y: o.y || 0, z: 0, vx: 0, vy: 0, kx: 0, ky: 0, r: 0.45, face: 0, aimAng: 0,
    maxHp: Math.round(def.hp * lm * mod.hp * (o.hpMul || 1)), hp: 0, alive: true, respT: 0, spawnProt: 0,
    ammoMax: 3, ammo: 3, reloadDelay: 0, atkCd: 0, superCh: 0, hyperCh: 0, hyperT: 0,
    shield: 0, shieldT: 0, slowT: 0, slowM: 1, stunT: 0, burnT: 0, burnDps: 0, burnSrc: null, hasteT: 0, hasteM: 1, rageT: 0, rageM: 1, invisT: 0, revealT: 0, reflectT: 0,
    mod, lastDmgT: -99, lastAtkT: -99, teleCd: 0, padCd: 0, dodgeAcc: 0, air: null, dash: null, queue: [], hist: [], cubes: 0, carry: 0, flag: false, hasBall: false,
    gadget: null, gadgetUses: 0, gadgetCd: 0, hyperOK: lvl >= HYPER_LVL || all, anim: { t: 0, st: 'idle' }, emote: null,
    ai: o.ai || null, input: { mx: 0, my: 0, aimAng: 0, aimDist: 6, atk: 0, sup: 0, gad: 0, hyp: 0 },
    stats: { dmg: 0, taken: 0, heal: 0, kills: 0, deaths: 0, shots: 0, hits: 0, supers: 0, gadgets: 0, hypers: 0, score: 0, bushKills: 0, assists: 0, orbs: 0, goals: 0, gems: 0, stars: 0, captures: 0, dmgObj: 0 },
    place: 0, startSlot: o.slot ?? 0, controlled: !!o.isHuman,
    hpRegenT: 0,
  };
  e.hp = e.maxHp;
  const a = def.atk;
  e.atk = { ...a, dmg: Math.round(a.dmg * lm * mod.dmg), range: a.range * mod.range };
  e.superNeed = Math.max(1, atkTotal(e.atk) * def.superHits * 0.75);
  e.hyperNeed = e.superNeed * 1.6;
  e.sup = def.sup;
  const g = (o.gadget != null && (lvl >= GADGET_LVL || all)) ? def.gadgets[o.gadget] : null;
  if (g) { e.gadget = g; e.gadgetUses = 3 + mod.gadgetUses; }
  e.sp = sp;
  if (o.diff) e.diff = o.diff;
  if (o.hpMax) { e.maxHp = o.hpMax; e.hp = e.maxHp; }
  return e;
}

// Entitäten ohne Brawler-Definition (Boss, Dummy, Tresor, Turm …)
export function makeObjEnt(sim, o) {
  const e = {
    id: sim.nid++, kind: o.kind, team: o.team ?? 9, name: o.name || o.kind, isHuman: false, def: o.def || null, x: o.x, y: o.y, z: 0, vx: 0, vy: 0, kx: 0, ky: 0,
    r: o.r || 0.5, face: o.face || 0, aimAng: 0, maxHp: o.hp, hp: o.hp, alive: true, respT: 0, spawnProt: 0, ammo: 3, ammoMax: 3, reloadDelay: 0, atkCd: 0, superCh: 0, hyperCh: 0, hyperT: 0,
    shield: 0, shieldT: 0, slowT: 0, slowM: 1, stunT: 0, burnT: 0, burnDps: 0, burnSrc: null, hasteT: 0, hasteM: 1, rageT: 0, rageM: 1, invisT: 0, revealT: 0, reflectT: 0,
    mod: MODDEF(), lastDmgT: -99, lastAtkT: -99, teleCd: 0, padCd: 0, dodgeAcc: 0, air: null, dash: null, queue: [], hist: [], cubes: 0, carry: 0, anim: { t: 0, st: 'idle' }, emote: null,
    ai: null, input: { mx: 0, my: 0, aimAng: 0, aimDist: 6, atk: 0, sup: 0, gad: 0, hyp: 0 }, stats: { dmg: 0, taken: 0, heal: 0, kills: 0, deaths: 0, shots: 0, hits: 0, supers: 0, gadgets: 0, hypers: 0, score: 0, bushKills: 0, assists: 0, orbs: 0, goals: 0, gems: 0, stars: 0, captures: 0, dmgObj: 0 },
    life: o.life ?? 0, owner: o.owner ?? null, dmg: o.dmg || 0, rate: o.rate || 1, range: o.range || 8, speed: o.speed || 0, color: o.color, boss: o.boss || null, phase: 0, t0: 0, flying: !!o.flying, noTarget: !!o.noTarget, big: o.big || 1, cd: 0, lvl: 1, dmgMulObj: o.dmgMul || 1,
  };
  return e;
}

export function dmgMul(sim, e) {
  const m = e.mod;
  let d = 1; // Stufen- und Passiv-Faktor stecken bereits in e.atk.dmg
  if (e.rageT > 0) d *= e.rageM;
  if (e.hyperT > 0) d *= 1.25;
  if (e.cubes) d *= 1 + 0.1 * e.cubes;
  if (e.hp < e.maxHp * 0.4 && m.lowHpDmg) d *= 1 + m.lowHpDmg;
  if (m.bushDmg && inBush(sim, e)) d *= 1 + m.bushDmg;
  if (m.lonely && !allyNear(sim, e, 6)) d *= 1 + m.lonely;
  if (sim.rules) d *= sim.rules.dmg || 1;
  if (e.boosted) d *= 1.3;
  return d;
}
export function allyNear(sim, e, r) {
  for (const o of sim.ents) if (o !== e && o.alive && o.team === e.team && o.kind === 'brawler' && dist2(o.x, o.y, e.x, e.y) < r * r) return true;
  return false;
}
export const inBush = (sim, e) => sim.arena.at(e.x, e.y) === T.BUSH;

export function speedOf(sim, e) {
  const m = e.mod;
  let s = (e.def ? e.def.speed : e.speed) * m.spd;
  if (e.slowT > 0) s *= e.slowM;
  if (e.hasteT > 0) s *= e.hasteM;
  if (e.rageT > 0) s *= 1.12;
  if (e.hyperT > 0) s *= 1.15;
  if (m.lowHpSpd && e.hp < e.maxHp * 0.4) s *= 1 + m.lowHpSpd;
  if (m.bushSpd && inBush(sim, e)) s *= 1 + m.bushSpd;
  if (e.flag || e.hasBall) s *= 0.9;
  if (sim.rules) s *= sim.rules.spd || 1;
  if (e.cubes) s *= 1 + 0.01 * e.cubes;
  return s;
}

export function applyStatus(tgt, kind, o = {}) {
  if (!tgt.alive) return;
  switch (kind) {
    case 'stun': if (tgt.kind === 'boss') return; tgt.stunT = Math.max(tgt.stunT, o.t); break;
    case 'slow': if (tgt.kind === 'boss' && !o.force) return; if (tgt.slowT <= 0 || o.m < tgt.slowM) tgt.slowM = o.m; tgt.slowT = Math.max(tgt.slowT, o.t); break;
    case 'burn': tgt.burnT = Math.max(tgt.burnT, o.t); tgt.burnDps = Math.max(tgt.burnDps, o.dps); tgt.burnSrc = o.src ?? null; break;
    case 'haste': tgt.hasteT = Math.max(tgt.hasteT, o.t); tgt.hasteM = Math.max(tgt.hasteT > o.t ? tgt.hasteM : 1, o.m); break;
    case 'invis': tgt.invisT = Math.max(tgt.invisT, o.t); break;
    case 'shield': tgt.shield = Math.max(tgt.shield, o.amount); tgt.shieldT = Math.max(tgt.shieldT, o.t); break;
  }
}
export function knock(tgt, dx, dy, s) {
  if (!tgt.alive || tgt.kind === 'boss' || tgt.kind === 'turret' || tgt.kind === 'safe' || tgt.kind === 'base') return;
  const d = Math.hypot(dx, dy) || 1;
  const k = 1 - (tgt.mod?.kbRes || 0);
  tgt.kx += (dx / d) * s * k; tgt.ky += (dy / d) * s * k;
}

export function heal(sim, src, tgt, amount, opts = {}) {
  if (!tgt.alive || amount <= 0) return 0;
  const a = Math.min(amount * (tgt.mod?.collector || 1), tgt.maxHp - tgt.hp);
  if (a <= 0) return 0;
  tgt.hp += a;
  if (src) src.stats.heal += a;
  ev(sim, { k: 'heal', x: tgt.x, y: tgt.y, a, id: tgt.id });
  return a;
}

// Hauptfunktion für Schaden. amount = bereits mit Angreifer-Multiplikatoren berechnet.
export function dealDamage(sim, src, tgt, amount, o = {}) {
  if (!tgt.alive || tgt.spawnProt > 0 || amount <= 0) return 0;
  if (tgt.noTarget || tgt.invulnerable) return 0;
  let a = amount;
  let crit = !!o.crit;
  if (src && src.mod) {
    const m = src.mod;
    if (m.crit && !o.noCrit && (sim.rng.next() < m.crit)) { a *= 1.6; crit = true; }
    if (m.execute && tgt.hp < tgt.maxHp * 0.35) a *= 1 + m.execute;
  }
  const tm = tgt.mod;
  a *= tm.dr;
  if (tgt.hyperT > 0) a *= 0.85;
  if (sim.rules) a *= sim.rules.taken || 1;
  if (tm.dodge) { tgt.dodgeAcc += tm.dodge; if (tgt.dodgeAcc >= 1) { tgt.dodgeAcc = 0; ev(sim, { k: 'dodge', x: tgt.x, y: tgt.y }); return 0; } }
  if (tgt.kind === 'boss') a *= sim.bossDmgMul || 1;
  if (sim.mode?.dmgScale) a *= sim.mode.dmgScale(sim, src, tgt);
  a = Math.round(a);
  let dealt = a;
  if (tgt.shield > 0) { const ab = Math.min(tgt.shield, a); tgt.shield -= ab; a -= ab; if (tgt.shield <= 0) tgt.shieldT = 0; }
  tgt.hp -= a;
  tgt.lastDmgT = sim.t;
  tgt.stats.taken += dealt;
  if (src) {
    src.stats.dmg += dealt; src.stats.hits++;
    if (tgt.kind === 'safe' || tgt.kind === 'base' || tgt.kind === 'boss' || tgt.kind === 'dummy') src.stats.dmgObj += dealt;
    if (src.kind === 'brawler') {
      if (!o.noCharge) {
        if (src.superCh < 1) src.superCh = Math.min(1, src.superCh + (dealt / src.superNeed) * src.mod.superGain * (sim.rules?.superRate || 1));
        if (src.hyperOK && src.hyperT <= 0 && src.hyperCh < 1) src.hyperCh = Math.min(1, src.hyperCh + (dealt / src.hyperNeed) * src.mod.hyperGain);
      }
      if (src.mod.lifesteal || (src.mod.lowLifesteal && src.hp < src.maxHp * 0.5)) heal(sim, src, src, dealt * (src.mod.lifesteal + (src.hp < src.maxHp * 0.5 ? src.mod.lowLifesteal : 0)));
      src.lastAtkT = sim.t; src.revealT = 0.9;
    }
    if (o.eff) {
      const E = o.eff;
      if (E.burn) applyStatus(tgt, 'burn', { t: E.burnT || 2, dps: E.burn, src: src.id });
      if (E.slow) applyStatus(tgt, 'slow', { t: E.slowT || 1.5, m: 1 - E.slow });
      if (E.stun) applyStatus(tgt, 'stun', { t: E.stun });
    }
    if (src.mod?.burn && !o.noOnHit) applyStatus(tgt, 'burn', { t: 2, dps: src.mod.burn, src: src.id });
    if (src.mod?.slow && !o.noOnHit) applyStatus(tgt, 'slow', { t: 1.5, m: 1 - src.mod.slow });
  }
  if (tm.thorns && src && src !== tgt && dist2(src.x, src.y, tgt.x, tgt.y) < 2.6 * 2.6 && !o.thorn) dealDamage(sim, tgt, src, dealt * tm.thorns, { thorn: true, noCharge: true, noCrit: true });
  tgt.lastAttacker = src ? src.id : null;
  if (src) { tgt.assistList = tgt.assistList || {}; tgt.assistList[src.id] = sim.t; }
  ev(sim, { k: 'hit', x: tgt.x, y: tgt.y, a: dealt, crit, zone: o.zone, id: tgt.id, team: tgt.team, sid: src?.id });
  if (sim.mode?.onDamage) sim.mode.onDamage(sim, src, tgt, dealt);
  if (tgt.hp <= 0) kill(sim, tgt, src, o);
  return dealt;
}

export function kill(sim, tgt, src, o = {}) {
  if (!tgt.alive) return;
  tgt.alive = false; tgt.hp = 0; tgt.dash = null; tgt.air = null; tgt.queue.length = 0; tgt.z = 0;
  tgt.stats.deaths++;
  tgt.deathT = sim.t;
  tgt.hasBall = false;
  if (src && src !== tgt && src.kind === 'brawler') {
    src.stats.kills++;
    if (tgt.kind === 'brawler') {
      if (inBush(sim, src)) src.stats.bushKills++;
      const m = src.mod;
      if (m.killHeal) heal(sim, src, src, src.maxHp * m.killHeal);
      if (m.killAmmo) src.ammo = Math.min(src.ammoMax, src.ammo + m.killAmmo);
    }
  }
  // Assists
  if (tgt.assistList) for (const id in tgt.assistList) if (sim.t - tgt.assistList[id] < 5 && +id !== src?.id) { const a = sim.byId(+id); if (a && a.kind === 'brawler') a.stats.assists++; }
  sim.feed.push({ t: sim.t, killer: src ? src.id : null, victim: tgt.id, kn: src ? src.name : '', vn: tgt.name, kt: src ? src.team : -1, vt: tgt.team });
  if (sim.feed.length > 6) sim.feed.shift();
  ev(sim, { k: 'death', x: tgt.x, y: tgt.y, id: tgt.id, team: tgt.team, kind: tgt.kind, big: tgt.big || 1, boss: tgt.kind === 'boss' });
  if (sim.mode?.onKill) sim.mode.onKill(sim, tgt, src);
  if (tgt.kind === 'brawler') {
    tgt.respT = sim.mode?.respawnTime ? sim.mode.respawnTime(sim, tgt) : 3;
    sim.stats.kills[tgt.team] = (sim.stats.kills[tgt.team] || 0);
    if (src && src.kind === 'brawler') sim.stats.kills[src.team] = (sim.stats.kills[src.team] || 0) + 1;
  }
}

export function respawn(sim, e) {
  const p = sim.mode?.spawnPos ? sim.mode.spawnPos(sim, e) : sim.spawnFor(e);
  e.x = p.x; e.y = p.y; e.vx = e.vy = e.kx = e.ky = 0;
  e.alive = true; e.hp = e.maxHp; e.ammo = e.ammoMax; e.spawnProt = 1.6;
  e.stunT = e.slowT = e.burnT = e.invisT = e.hasteT = e.rageT = e.hyperT = 0; e.shield = e.shieldT = 0;
  e.hist.length = 0; e.hasBall = false; e.flag = false; e.carry = e.carry || 0;
  ev(sim, { k: 'spawn', x: e.x, y: e.y, id: e.id });
}

// Sichtbarkeit: darf `viewerTeam` diese Einheit sehen?
export function visibleTo(sim, viewerTeam, e) {
  if (!e.alive) return true;
  if (e.team === viewerTeam) return true;
  if (e.kind !== 'brawler' && e.kind !== 'pet' && e.kind !== 'decoy') return true;
  const near = (r) => { for (const o of sim.ents) if (o.team === viewerTeam && o.alive && (o.kind === 'brawler' || o.kind === 'pet') && dist2(o.x, o.y, e.x, e.y) < r * r) return true; return false; };
  if (e.invisT > 0 && !(e.revealT > 0)) return near(1.4);
  if (e.revealT > 0) return true;
  if (sim.arena.at(e.x, e.y) === T.BUSH) return near(2.4 - (e.mod?.stealth || 0) * 2);
  for (const a of sim.areas) if (a.kind === 'smoke' && a.team === e.team && dist2(a.x, a.y, e.x, e.y) < a.r * a.r) return near(1.5);
  return true;
}

export function enemiesOf(sim, team) { return sim.ents.filter((e) => e.alive && e.team !== team && !e.noTarget && e.kind !== 'pickup'); }
export function nearestEnemy(sim, e, maxD = 99, need = null) {
  let best = null, bd = maxD * maxD;
  for (const o of sim.ents) {
    if (!o.alive || o.team === e.team || o.noTarget || o.spawnProt > 0) continue;
    const d = dist2(o.x, o.y, e.x, e.y);
    if (d < bd && (!need || need(o))) { bd = d; best = o; }
  }
  return best;
}
export { clamp, dist, dist2, TAU, T, SOLID, HAZARD, collides, nearestFree, RARITY, STARS };
