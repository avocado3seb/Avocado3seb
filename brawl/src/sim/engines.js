// Spielmodus-Engines (Teil 1): Showdown, Team-Deathmatch-Varianten, Juwelenjagd, Kopfgeld, Knockout, Zonen, Flagge, Schatzsuche, Teamaufgaben
import { clamp, dist, dist2, TAU, hashStr } from '../util.js';
import { T, SOLID, HAZARD, nearestFree, clearCircle, clearRect, collides } from './arena.js';
import { DT, ev, heal, respawn, makeBrawler, dealDamage, makeObjEnt, applyStatus } from './core.js';
import { ENGINES_B } from './engines2.js';
import { BRAWLERS } from '../data/brawlers.js';

import { freeSpot, dropPickup, teamAlive, teamIds, reassign, timer, scoreHud } from './engines_util.js';
const POWERUPS = ['heal', 'speed', 'power', 'shield', 'ammo', 'super'];
const RULES = [
  { name: 'Doppelter Schaden', dmg: 2 }, { name: 'Turbo-Tempo', spd: 1.4 }, { name: 'Panzerhaut (halber Schaden)', taken: 0.5 }, { name: 'Sofort-Nachladen', reload: 0.2 },
  { name: 'Super-Flut (3× Aufladung)', superRate: 3 }, { name: 'Glaskanonen (3× Schaden)', dmg: 3, taken: 1.6 }, { name: 'Normale Regeln' },
];

// Standard-Hilfen für Teammodi
function teamMode(sim, o) {
  sim.timeLeft = o.time ?? 120; sim.score = [0, 0];
}
function pointAI(sim, e) { // allgemeines Ziel: Gegner suchen
  return null;
}

// ---- Showdown (Solo/Duo/Massenschlacht/Überleben) ---------------------------------------
function showdown(sim, o) {
  const m = {
    id: 'showdown', deathOrder: [], zone: null,
    init() {
      sim.cfg.spawnMode = 'ffa';
      const per = o.duo ? 2 : 1;
      sim.players.forEach((e, i) => { e.team = Math.floor(i / per); e.noMove = false; });
      sim.timeLeft = o.time ?? 240;
      const a = sim.arena;
      const R = Math.hypot(a.w, a.h) / 2 * 0.98;
      sim.zone = { cx: a.w / 2, cy: a.h / 2, r: R, r0: R, rMin: o.fast ? 2.5 : 3.8, t: 0, start: o.fast ? 12 : 22, dur: o.fast ? 70 : (o.big ? 170 : 130) };
      sim.hud = {};
      // Kisten zählen
      sim.crates = [];
    },
    respawnTime: () => Infinity,
    onTile(sim, cx, cy, type) {
      if (type === T.CRATE) {
        const r = sim.rng.next();
        dropPickup(sim, r < 0.78 ? 'cube' : r < 0.88 ? 'heal' : r < 0.94 ? 'speed' : 'shield', cx + 0.5, cy + 0.5, { pop: 2.2 });
      }
    },
    onKill(sim, v) {
      if (v.kind !== 'brawler') return;
      for (let i = 0; i < v.cubes; i++) dropPickup(sim, 'cube', v.x, v.y, { pop: 3 });
      if (!teamAlive(sim, v.team) && !this.deathOrder.includes(v.team)) this.deathOrder.push(v.team);
    },
    update(sim, dt) {
      const z = sim.zone; z.t += dt;
      if (z.t > z.start) { const k = clamp((z.t - z.start) / z.dur, 0, 1); z.r = z.r0 + (z.rMin - z.r0) * k; }
      for (const e of sim.ents) {
        if (!e.alive || e.kind !== 'brawler') continue;
        if (dist(e.x, e.y, z.cx, z.cy) > z.r) { e.zoneAcc = (e.zoneAcc || 0) + (700 + z.t * 8) * dt; if (e.zoneAcc > 120) { dealDamage(sim, null, e, e.zoneAcc, { noCharge: true, noCrit: true }); ev(sim, { k: 'burnfx', x: e.x, y: e.y, zone: true }); e.zoneAcc = 0; } }
      }
      const alive = new Set(sim.players.filter((e) => e.alive).map((e) => e.team));
      const humansAlive = sim.players.some((e) => e.alive && e.isHuman);
      if (alive.size <= 1 || timer(sim, dt)) {
        const wt = alive.size === 1 ? [...alive][0] : null;
        const order = [...this.deathOrder]; const teams = teamIds(sim);
        const rest = teams.filter((t) => !order.includes(t));
        // Überlebende nach Leben sortieren
        rest.sort((a, b) => sim.players.filter((e) => e.team === b).reduce((s, e) => s + e.hp, 0) - sim.players.filter((e) => e.team === a).reduce((s, e) => s + e.hp, 0));
        const rank = [...rest, ...order.reverse()];
        for (const e of sim.players) e.place = rank.indexOf(e.team) + 1;
        sim.finish(rest[0] ?? null, { placements: rank, teams: teams.length });
        return;
      }
      sim.hud = { timer: Math.max(0, sim.timeLeft), alive: alive.size, zone: z.r < z.r0 - 0.5, mode: 'showdown', teamsLeft: alive.size };
    },
    aiGoal(sim, e, ai) {
      const z = sim.zone, d = dist(e.x, e.y, z.cx, z.cy);
      if (d > z.r - 2.2) return { x: z.cx, y: z.cy, r: 1.5, prio: 3 };
      let best = null, bd = 100;
      for (const p of sim.pickups) { const dd = dist2(p.x, p.y, e.x, e.y); if (dd < bd) { bd = dd; best = p; } }
      if (best && bd < 80) return { x: best.x, y: best.y, r: 0.3, prio: 1.2 };
      if (!ai.wp || sim.t > (ai.wpT || 0) || dist(e.x, e.y, ai.wp.x, ai.wp.y) < 1.5) {
        const a = sim.arena; const r = sim.rng.next() * z.r * 0.8, an = sim.rng.next() * TAU;
        ai.wp = nearestFree(a, z.cx + Math.cos(an) * r, z.cy + Math.sin(an) * r); ai.wpT = sim.t + 8;
      }
      return { x: ai.wp.x, y: ai.wp.y, r: 1.2, prio: 0.4 };
    },
    aiAvoid(sim, x, y) { const z = sim.zone; return dist(x, y, z.cx, z.cy) > z.r - 0.3; },
  };
  return m;
}

// ---- Team-Deathmatch + Varianten ----------------------------------------------------------
function deathmatch(sim, o) {
  const m = {
    id: 'deathmatch', rulesT: 0,
    init() {
      teamMode(sim, { time: o.time ?? 120 });
      sim.target = o.target ?? 15;
      if (o.shuffle) { const idx = sim.players.map((_, i) => i); sim.rng.shuffle(idx); const n = idx.length; idx.forEach((pi, k) => { sim.players[pi].team = k < n / 2 ? 0 : 1; }); }
      this.pwT = 5; this.morphT = 30;
      if (o.randomAbilities) for (const e of sim.players) if (!e.isHuman || o.randomHuman) reassign(sim, e, sim.rng.int(BRAWLERS.length));
    },
    respawnTime: () => 3,
    onRespawn(sim, e) { if (o.randomAbilities) reassign(sim, e, sim.rng.int(BRAWLERS.length)); },
    onKill(sim, v, k) { if (v.kind === 'brawler') { const kt = k && k.kind === 'brawler' && k.team !== v.team ? k.team : (v.team === 0 ? 1 : 0); sim.score[kt]++; if (k) k.stats.score += 0.5; } },
    update(sim, dt) {
      if (o.powerups && (this.pwT -= dt) <= 0) { this.pwT = 7; if (sim.pickups.length < 6) { const p = freeSpot(sim, { far: 3 }); dropPickup(sim, sim.rng.pick(POWERUPS), p.x, p.y, { pop: 0, life: 25, delay: 0 }); } }
      if (o.rules && (this.rulesT -= dt) <= 0) { this.rulesT = 25; const r = sim.rng.pick(RULES); sim.rules = r.name === 'Normale Regeln' ? null : r; sim.ruleName = r.name; ev(sim, { k: 'banner', text: 'Neue Regel: ' + r.name }); }
      if (o.morph && (this.morphT -= dt) <= 0) { this.morphT = 28; morph(sim); }
      const t0 = sim.score[0] >= sim.target, t1 = sim.score[1] >= sim.target;
      if (t0 || t1 || timer(sim, dt)) { sim.finish(sim.score[0] === sim.score[1] ? null : sim.score[0] > sim.score[1] ? 0 : 1); return; }
      scoreHud(sim, { target: sim.target, rule: sim.ruleName });
    },
    aiGoal() { return null; },
  };
  return m;
}
export function morph(sim) {
  const a = sim.arena; const rng = sim.rng;
  ev(sim, { k: 'banner', text: 'Die Arena verändert sich!' });
  const solid = []; const free = [];
  for (let y = 2; y < a.h - 2; y++) for (let x = 2; x < a.w - 2; x++) { const t = a.t[y * a.w + x]; if (t === T.WALL || t === T.BREAK) solid.push([x, y]); else if (t === T.FLOOR) free.push([x, y]); }
  const near = (x, y) => sim.ents.some((e) => e.alive && dist2(e.x, e.y, x + 0.5, y + 0.5) < 9) || a.spawnTeam.flat().some((s) => dist2(s.x, s.y, x, y) < 16) || a.spawnFFA.some((s) => dist2(s.x, s.y, x, y) < 16);
  for (let i = 0; i < 6 && solid.length; i++) { const [x, y] = solid.splice(rng.int(solid.length), 1)[0]; if (!near(x, y)) { a.set(x, y, T.FLOOR); ev(sim, { k: 'tile', x: x + 0.5, y: y + 0.5, type: T.WALL }); } }
  for (let i = 0; i < 6 && free.length; i++) { const [x, y] = free.splice(rng.int(free.length), 1)[0]; if (!near(x, y)) { a.set(x, y, rng.chance(0.6) ? T.WALL : T.BUSH); ev(sim, { k: 'spawnTile', x: x + 0.5, y: y + 0.5 }); } }
}

// ---- Juwelenjagd ---------------------------------------------------------------------------
function gemgrab(sim, o) {
  return {
    id: 'gemgrab',
    init() {
      teamMode(sim, { time: o.time ?? 180 });
      const a = sim.arena; clearCircle(a, a.w / 2, a.h / 2, 2.6);
      sim.objs.push({ type: 'mine', x: a.w / 2, y: a.h / 2, r: 1.2 });
      this.gemT = 3; this.cd = { team: -1, t: 15 }; sim.gems = [0, 0];
    },
    respawnTime: () => 3.5,
    onKill(sim, v) { if (v.kind === 'brawler' && v.carry > 0) { for (let i = 0; i < v.carry; i++) dropPickup(sim, 'gem', v.x, v.y, { pop: 3.5, noTeam: null }); v.carry = 0; } },
    pickup(sim, e, pk) { if (pk.kind !== 'gem') return undefined; e.carry++; e.stats.gems++; e.stats.score += 0.3; return true; },
    update(sim, dt) {
      const a = sim.arena;
      if ((this.gemT -= dt) <= 0) { this.gemT = 4.5; if (sim.pickups.filter((p) => p.kind === 'gem').length < 14) dropPickup(sim, 'gem', a.w / 2, a.h / 2, { pop: 3.2, delay: 0.5 }); ev(sim, { k: 'mineBurst', x: a.w / 2, y: a.h / 2 }); }
      sim.gems = [0, 0]; for (const e of sim.players) if (e.alive) sim.gems[e.team] += e.carry;
      sim.score = [...sim.gems];
      const holder = sim.gems[0] >= 10 && sim.gems[0] >= sim.gems[1] ? 0 : sim.gems[1] >= 10 && sim.gems[1] > sim.gems[0] ? 1 : -1;
      if (holder !== this.cd.team) { this.cd.team = holder; this.cd.t = 15; }
      if (holder >= 0) { this.cd.t -= dt; if (this.cd.t <= 0) { sim.finish(holder, { gems: sim.gems }); return; } }
      if (timer(sim, dt)) { if (sim.gems[0] === sim.gems[1]) { sim.timeLeft = 20; return; } sim.finish(sim.gems[0] > sim.gems[1] ? 0 : 1); return; }
      sim.hud = { timer: Math.max(0, sim.timeLeft), scores: [sim.gems[0], sim.gems[1]], countdown: holder >= 0 ? Math.max(0, this.cd.t) : null, holder, goal: 10, mode: 'gem' };
    },
    aiGoal(sim, e) {
      const a = sim.arena; const mine = { x: a.w / 2, y: a.h / 2 };
      const holder = sim.hud.holder;
      const own = sim.gems[e.team], enemy = sim.gems[1 - e.team];
      if (e.carry >= 4 && (own >= 10 || e.hp < e.maxHp * 0.5)) return { x: e.team === 0 ? 3.5 : a.w - 3.5, y: a.h / 2, r: 3, prio: 2, hold: true };
      if (holder === e.team) return { x: e.team === 0 ? 5 : a.w - 5, y: a.h / 2, r: 4, prio: 1.2, hold: true };
      let best = null, bd = 1e9; for (const p of sim.pickups) if (p.kind === 'gem') { const d = dist2(p.x, p.y, e.x, e.y); if (d < bd) { bd = d; best = p; } }
      if (best) return { x: best.x, y: best.y, r: 0.3, prio: 1 };
      return { x: mine.x + (e.team === 0 ? -2.5 : 2.5), y: mine.y + ((e.slotIndex % 3) - 1) * 2, r: 1.5, prio: 0.8 };
    },
  };
}

// ---- Kopfgeld ------------------------------------------------------------------------------
function bounty(sim, o) {
  return {
    id: 'bounty',
    init() { teamMode(sim, { time: o.time ?? 120 }); for (const e of sim.players) e.starVal = 1; this.sT = 20; },
    respawnTime: () => 3,
    onKill(sim, v, k) {
      if (v.kind !== 'brawler') return;
      const val = v.starVal || 1;
      if (k && k.kind === 'brawler' && k.team !== v.team) { sim.score[k.team] += val; k.stats.stars += val; k.stats.score += 0.5; k.starVal = Math.min(7, (k.starVal || 1) + 1); }
      else sim.score[1 - v.team] += val;
      v.starVal = 1;
      ev(sim, { k: 'stars', x: v.x, y: v.y, n: val });
    },
    pickup(sim, e, pk) { if (pk.kind !== 'star') return undefined; sim.score[e.team] += 2; e.stats.score += 0.3; return true; },
    update(sim, dt) {
      if ((this.sT -= dt) <= 0) { this.sT = 28; const a = sim.arena; if (!sim.pickups.some((p) => p.kind === 'star')) dropPickup(sim, 'star', a.w / 2, a.h / 2, { pop: 0, r: 1.1, delay: 0 }); }
      if (timer(sim, dt)) { sim.finish(sim.score[0] === sim.score[1] ? null : sim.score[0] > sim.score[1] ? 0 : 1); return; }
      scoreHud(sim, { mode: 'bounty' });
    },
    aiGoal(sim, e) { const s = sim.pickups.find((p) => p.kind === 'star'); return s ? { x: s.x, y: s.y, r: 0.4, prio: 0.9 } : null; },
  };
}

// ---- Knockout -------------------------------------------------------------------------------
function knockout(sim, o) {
  return {
    id: 'knockout',
    init() { sim.wins = [0, 0]; sim.round = 1; sim.score = [0, 0]; sim.timeLeft = o.time ?? 90; this.next = 0; this.mark = null; },
    respawnTime: () => Infinity,
    update(sim, dt) {
      if (this.next > 0) { this.next -= dt; if (this.next <= 0) this.newRound(sim); sim.hud = { ...sim.hud, banner: 'Nächste Runde …' }; return; }
      const a0 = teamAlive(sim, 0), a1 = teamAlive(sim, 1);
      const to = timer(sim, dt);
      if (a0 === 0 || a1 === 0 || to) {
        let w;
        if (a0 === 0 && a1 === 0) w = null; else if (a0 === 0) w = 1; else if (a1 === 0) w = 0;
        else { const h0 = sim.players.filter((e) => e.team === 0).reduce((s, e) => s + Math.max(0, e.hp), 0), h1 = sim.players.filter((e) => e.team === 1).reduce((s, e) => s + Math.max(0, e.hp), 0); w = h0 === h1 ? null : h0 > h1 ? 0 : 1; }
        if (w != null) sim.wins[w]++; sim.score = [...sim.wins];
        ev(sim, { k: 'banner', text: w == null ? 'Unentschieden' : (w === 0 ? 'Team Blau' : 'Team Rot') + ' gewinnt die Runde!' });
        if (sim.wins[0] >= 2 || sim.wins[1] >= 2 || sim.round >= 3) { sim.finish(sim.wins[0] === sim.wins[1] ? null : sim.wins[0] > sim.wins[1] ? 0 : 1, { rounds: sim.round }); return; }
        this.next = 2.5; sim.round++;
      }
      sim.hud = { timer: Math.max(0, sim.timeLeft), scores: [sim.wins[0], sim.wins[1]], round: sim.round, mode: 'ko', alive: [a0, a1] };
    },
    newRound(sim) {
      sim.timeLeft = o.time ?? 90; sim.projs.length = 0; sim.areas.length = 0;
      for (const e of sim.players) {
        const p = sim.spawnFor(e); e.x = p.x; e.y = p.y; e.alive = true; e.hp = e.maxHp; e.ammo = 3; e.superCh = Math.min(e.superCh, 0.5); e.stunT = e.slowT = e.burnT = 0; e.shield = 0; e.spawnProt = 1.2; e.respT = 0; e.vx = e.vy = e.kx = e.ky = 0; e.dash = null; e.air = null;
      }
      ev(sim, { k: 'banner', text: 'Runde ' + sim.round });
    },
    aiGoal() { return null; },
  };
}

// ---- Hot Zone / Kontrollpunkte -----------------------------------------------------------------
function zoneMode(sim, o) {
  return {
    id: 'zone',
    init() {
      teamMode(sim, { time: o.time ?? 150 });
      const a = sim.arena; const cx = a.w / 2, cy = a.h / 2;
      const pos = o.capture ? [[cx - 8, cy], [cx, cy], [cx + 8, cy]] : [[cx, cy - 5], [cx, cy + 5]];
      if (!o.capture && a.h < 18) pos[0][1] = cy - 3.5, pos[1][1] = cy + 3.5;
      this.zones = pos.map(([x, y]) => { const p = nearestFree(a, x, y); clearCircle(a, p.x, p.y, 2.6); const z = { type: 'zone', x: p.x, y: p.y, r: 2.5, owner: -1, prog: 0, cnt: [0, 0] }; sim.objs.push(z); return z; });
      sim.score = [0, 0]; this.pts = [0, 0];
    },
    respawnTime: () => 3,
    update(sim, dt) {
      for (const z of this.zones) {
        z.cnt = [0, 0];
        for (const e of sim.players) if (e.alive && dist(e.x, e.y, z.x, z.y) < z.r) z.cnt[e.team]++;
        const c0 = z.cnt[0], c1 = z.cnt[1];
        if (o.capture) {
          if (c0 && !c1) z.prog = clamp(z.prog + (14 + 6 * c0) * dt, -100, 100); else if (c1 && !c0) z.prog = clamp(z.prog - (14 + 6 * c1) * dt, -100, 100);
          z.owner = z.prog >= 100 ? 0 : z.prog <= -100 ? 1 : (Math.abs(z.prog) < 20 ? -1 : z.owner);
          if (z.owner >= 0) this.pts[z.owner] += 2.2 * dt;
        } else {
          if (c0 && !c1) { this.pts[0] += (0.9 + 0.3 * c0) * dt; z.owner = 0; } else if (c1 && !c0) { this.pts[1] += (0.9 + 0.3 * c1) * dt; z.owner = 1; } else z.owner = c0 && c1 ? -2 : -1;
        }
      }
      sim.score = [Math.floor(this.pts[0]), Math.floor(this.pts[1])];
      if (sim.score[0] >= 100 || sim.score[1] >= 100 || timer(sim, dt)) { sim.finish(sim.score[0] === sim.score[1] ? null : sim.score[0] > sim.score[1] ? 0 : 1, { pts: sim.score }); return; }
      scoreHud(sim, { target: 100, mode: 'zone', zones: this.zones.map((z) => ({ owner: z.owner, prog: z.prog })) });
    },
    aiGoal(sim, e) {
      let best = null, bs = -1e9;
      this.zones.forEach((z, i) => {
        const mine = z.cnt[e.team], theirs = z.cnt[1 - e.team];
        let s = -dist(e.x, e.y, z.x, z.y) * 0.5;
        if (z.owner === e.team) s -= 4; else if (o.capture) s += 4;
        if (theirs > mine + 1) s -= 3;
        if (s > bs) { bs = s; best = z; }
      });
      return best ? { x: best.x, y: best.y, r: best.r * 0.6, prio: 1.4 } : null;
    },
  };
}

// ---- Capture the Flag ---------------------------------------------------------------------------------
function ctf(sim, o) {
  return {
    id: 'ctf',
    init() {
      teamMode(sim, { time: o.time ?? 180 });
      const a = sim.arena; this.flags = [];
      for (let t = 0; t < 2; t++) {
        const hx = t === 0 ? 5.5 : a.w - 5.5, hy = a.h / 2;
        clearCircle(a, hx, hy, 2.2);
        const f = { type: 'flag', team: t, hx, hy, x: hx, y: hy, state: 'home', carrier: null, dropT: 0 }; sim.objs.push(f); this.flags.push(f);
      }
      sim.target = 3;
    },
    respawnTime: () => 4,
    onKill(sim, v) { if (v.flag) { const f = this.flags.find((f) => f.carrier === v.id); if (f) { f.state = 'dropped'; f.carrier = null; f.x = v.x; f.y = v.y; f.dropT = 8; } v.flag = false; ev(sim, { k: 'banner', text: 'Flagge fallen gelassen!' }); } },
    update(sim, dt) {
      for (const f of this.flags) {
        if (f.state === 'carried') { const c = sim.byId(f.carrier); if (c && c.alive) { f.x = c.x; f.y = c.y; } else { f.state = 'dropped'; f.carrier = null; f.dropT = 8; } }
        if (f.state === 'dropped') { f.dropT -= dt; if (f.dropT <= 0) { f.state = 'home'; f.x = f.hx; f.y = f.hy; } }
        for (const e of sim.players) {
          if (!e.alive || e.air || dist(e.x, e.y, f.x, f.y) > 1.1) continue;
          if (e.team !== f.team && f.state !== 'carried' && !e.flag) { f.state = 'carried'; f.carrier = e.id; e.flag = true; ev(sim, { k: 'banner', text: (e.team === 0 ? 'Blau' : 'Rot') + ' hat die Flagge!' }); }
          else if (e.team === f.team && f.state === 'dropped') { f.state = 'home'; f.x = f.hx; f.y = f.hy; ev(sim, { k: 'banner', text: 'Flagge zurückgebracht!' }); }
        }
      }
      for (const e of sim.players) {
        if (!e.alive || !e.flag) continue;
        const own = this.flags[e.team];
        if (own.state === 'home' && dist(e.x, e.y, own.hx, own.hy) < 1.6) {
          const enemy = this.flags[1 - e.team]; enemy.state = 'home'; enemy.x = enemy.hx; enemy.y = enemy.hy; enemy.carrier = null; e.flag = false;
          sim.score[e.team]++; e.stats.captures++; e.stats.score += 1.5; ev(sim, { k: 'banner', text: 'Flagge erobert!' }); ev(sim, { k: 'goal', team: e.team, x: own.hx, y: own.hy });
        }
      }
      if (sim.score[0] >= sim.target || sim.score[1] >= sim.target || timer(sim, dt)) { sim.finish(sim.score[0] === sim.score[1] ? null : sim.score[0] > sim.score[1] ? 0 : 1); return; }
      scoreHud(sim, { target: sim.target, mode: 'ctf' });
    },
    aiGoal(sim, e) {
      const own = this.flags[e.team], en = this.flags[1 - e.team];
      if (e.flag) return { x: own.hx, y: own.hy, r: 0.8, prio: 3 };
      if (own.state === 'dropped') return { x: own.x, y: own.y, r: 0.5, prio: 2 };
      if (own.state === 'carried') { const c = sim.byId(own.carrier); if (c) return { x: c.x, y: c.y, r: 1, prio: 1.8 }; }
      if (en.state === 'carried' && sim.byId(en.carrier)?.team === e.team) { const c = sim.byId(en.carrier); return { x: c.x + (e.team === 0 ? -1 : 1), y: c.y, r: 1.5, prio: 1 }; }
      if (e.slotIndex % 3 === 0 && own.state === 'home') return { x: own.hx + (e.team === 0 ? 3 : -3), y: own.hy, r: 2.5, prio: 1.2 };
      return { x: en.x, y: en.y, r: 0.5, prio: 1.4 };
    },
  };
}

// ---- Schatzsuche ------------------------------------------------------------------------------------------
function treasure(sim, o) {
  return {
    id: 'treasure',
    init() { teamMode(sim, { time: o.time ?? 150 }); sim.target = 30; this.cT = 0; sim.team9 = true; },
    respawnTime: () => 3,
    onKill(sim, v) { if (v.kind === 'chest') { const n = 4; for (let i = 0; i < n; i++) dropPickup(sim, 'coin', v.x, v.y, { pop: 3 }); if (sim.rng.next() < 0.25) dropPickup(sim, 'jewel', v.x, v.y, { pop: 2 }); } else if (v.kind === 'brawler' && v.carry) { /* nichts */ } },
    pickup(sim, e, pk) { if (pk.kind === 'coin') { sim.score[e.team] += 1; e.stats.score += 0.1; return true; } if (pk.kind === 'jewel') { sim.score[e.team] += 5; e.stats.score += 0.5; return true; } return undefined; },
    update(sim, dt) {
      if ((this.cT -= dt) <= 0) { this.cT = 5; const n = sim.ents.filter((e) => e.kind === 'chest' && e.alive).length; if (n < 8) { const p = freeSpot(sim, { x0: sim.arena.w * 0.2, x1: sim.arena.w * 0.8 }); const c = makeObjEnt(sim, { kind: 'chest', team: 9, x: p.x, y: p.y, hp: 3600, r: 0.6, name: 'Schatztruhe' }); sim.addEnt(c); ev(sim, { k: 'spawn', x: p.x, y: p.y }); } }
      if (sim.score[0] >= sim.target || sim.score[1] >= sim.target || timer(sim, dt)) { sim.finish(sim.score[0] === sim.score[1] ? null : sim.score[0] > sim.score[1] ? 0 : 1); return; }
      scoreHud(sim, { target: sim.target, mode: 'treasure' });
    },
    aiGoal(sim, e) {
      let best = null, bd = 1e9; for (const p of sim.pickups) { const d = dist2(p.x, p.y, e.x, e.y); if (d < bd) { bd = d; best = p; } }
      if (best) return { x: best.x, y: best.y, r: 0.3, prio: 1.2 };
      for (const c of sim.ents) if (c.kind === 'chest' && c.alive) { const d = dist2(c.x, c.y, e.x, e.y); if (d < bd) { bd = d; best = c; } }
      return best ? { x: best.x, y: best.y, r: 4, prio: 1 } : null;
    },
  };
}

// ---- Teamaufgaben ---------------------------------------------------------------------------------------------
function tasks(sim, o) {
  const TASKS = [
    { text: 'Besiege 6 Gegner', key: 'kills', n: 6 },
    { text: 'Sammle 10 Kraftwürfel', key: 'orbs', n: 10 },
    { text: 'Halte die Zone 20 Sekunden', key: 'zone', n: 20 },
  ];
  return {
    id: 'tasks',
    init() {
      teamMode(sim, { time: o.time ?? 200 });
      const a = sim.arena; clearCircle(a, a.w / 2, a.h / 2, 2.6);
      this.zone = { type: 'zone', x: a.w / 2, y: a.h / 2, r: 2.6, owner: -1, prog: 0, cnt: [0, 0] }; sim.objs.push(this.zone);
      this.prog = [{ idx: 0, v: 0 }, { idx: 0, v: 0 }]; this.pwT = 2;
    },
    respawnTime: () => 3,
    onKill(sim, v, k) { if (v.kind === 'brawler' && k && k.team !== v.team) { const p = this.prog[k.team]; if (TASKS[p.idx]?.key === 'kills') p.v++; } },
    pickup(sim, e, pk) { if (pk.kind !== 'cube2') return undefined; const p = this.prog[e.team]; if (TASKS[p.idx]?.key === 'orbs') p.v++; e.stats.orbs++; return true; },
    update(sim, dt) {
      if ((this.pwT -= dt) <= 0) { this.pwT = 3; if (sim.pickups.length < 8) { const p = freeSpot(sim, { far: 3 }); dropPickup(sim, 'cube2', p.x, p.y, { pop: 0, life: 30, delay: 0 }); } }
      const z = this.zone; z.cnt = [0, 0]; for (const e of sim.players) if (e.alive && dist(e.x, e.y, z.x, z.y) < z.r) z.cnt[e.team]++;
      z.owner = z.cnt[0] && !z.cnt[1] ? 0 : z.cnt[1] && !z.cnt[0] ? 1 : -1;
      for (let t = 0; t < 2; t++) { const p = this.prog[t]; const T0 = TASKS[p.idx]; if (!T0) continue; if (T0.key === 'zone' && z.cnt[t] && !z.cnt[1 - t]) p.v += dt; if (p.v >= T0.n) { p.idx++; p.v = 0; ev(sim, { k: 'banner', text: (t === 0 ? 'Blau' : 'Rot') + ': Aufgabe geschafft!' }); sim.score[t] = p.idx; } }
      if (this.prog[0].idx >= TASKS.length || this.prog[1].idx >= TASKS.length || timer(sim, dt)) { const s = this.prog.map((p) => p.idx + p.v / 100); sim.finish(s[0] === s[1] ? null : s[0] > s[1] ? 0 : 1); return; }
      sim.hud = { timer: Math.max(0, sim.timeLeft), scores: [this.prog[0].idx, this.prog[1].idx], mode: 'tasks', tasks: TASKS.map((t) => t.text), prog: this.prog.map((p) => ({ idx: p.idx, v: Math.floor(p.v), n: TASKS[p.idx]?.n })) };
    },
    aiGoal(sim, e) {
      const p = this.prog[e.team]; const T0 = TASKS[p.idx];
      if (T0?.key === 'zone') return { x: this.zone.x, y: this.zone.y, r: 1.5, prio: 1.6 };
      if (T0?.key === 'orbs') { let best = null, bd = 1e9; for (const k of sim.pickups) { const d = dist2(k.x, k.y, e.x, e.y); if (d < bd) { bd = d; best = k; } } if (best) return { x: best.x, y: best.y, r: 0.3, prio: 1.4 }; }
      return null;
    },
  };
}

export const ENGINES = { showdown, deathmatch, gemgrab, bounty, knockout, zone: zoneMode, ctf, treasure, tasks, ...ENGINES_B };
