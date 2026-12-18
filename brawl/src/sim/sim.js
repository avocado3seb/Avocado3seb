// Simulationsklasse: baut Arena + Spieler, führt feste Zeitschritte aus. Läuft ohne DOM (Node-Tests, Replays, Bots).
import { RNG } from '../util.js';
import { buildArena, nearestFree, los as arenaLos, SOLID, T } from './arena.js';
import { DT, makeBrawler, makeObjEnt, visibleTo, ev } from './core.js';
import { updateEntity, updateProjectiles, updateAreas, updatePickups } from './physics.js';
import { aiUpdate, makeAI } from './ai.js';
import { ENGINES } from './engines.js';
import { BRAWLERS } from '../data/brawlers.js';

export { DT };
export const INTRO_TIME = 2.6;

export class Sim {
  constructor(cfg) {
    this.cfg = cfg;
    this.seed = cfg.seed ?? 1;
    this.rng = new RNG(this.seed * 2654435761);
    this.nid = 1; this.tick = 0; this.t = 0;
    this.phase = 'intro'; this.introT = cfg.noIntro ? 0 : INTRO_TIME; this.overT = 0; this.over = false; this.done = false; this.frozen = false;
    this.ents = []; this.projs = []; this.areas = []; this.pickups = []; this.objs = []; this.events = []; this.timers = []; this.feed = [];
    this.wantEvents = cfg.wantEvents !== false;
    this.rules = null; this.bossDmgMul = cfg.bossDmgMul || 1; this.stats = { kills: {} };
    this.map = new Map();
    this.arena = buildArena({ ...cfg.arena, kind: cfg.arena?.kind || 'team' });
    this.result = null; this.hud = {}; this.score = [0, 0];
    this.players = [];
    this.ball = null;
    for (let i = 0; i < cfg.players.length; i++) {
      const p = cfg.players[i];
      const e = makeBrawler(this, { ...p, slot: i, ai: p.isHuman && !p.bot ? null : makeAI(p.diff || cfg.diff || 'normal', p.strat || 'objective') });
      e.opts = p; e.slotIndex = i;
      this.ents.push(e); this.players.push(e);
    }
    this.mode = (ENGINES[cfg.engine] || ENGINES.deathmatch)(this, cfg.opts || {});
    for (const e of this.players) { const pt = this.spawnFor(e); e.x = pt.x; e.y = pt.y; e.face = e.team === 1 ? Math.PI : 0; }
    this.mode.init?.(this);
    for (const e of this.ents) this.map.set(e.id, e);
    this.updateMap();
  }
  updateMap() { this.map.clear(); for (const e of this.ents) this.map.set(e.id, e); }
  byId(id) { return id == null ? null : this.map.get(id) || null; }
  addEnt(e) { this.ents.push(e); this.map.set(e.id, e); return e; }
  visibleFor(team, e) { return visibleTo(this, team, e); }
  los(x1, y1, x2, y2) { return arenaLos(this.arena, x1, y1, x2, y2); }
  spawnFor(e) {
    const a = this.arena;
    const idx = e.slotIndex ?? 0;
    if (this.cfg.spawnMode === 'ffa' || a.kind === 'ffa' || a.kind === 'track') { const s = a.spawnFFA[idx % a.spawnFFA.length]; return nearestFree(a, s.x, s.y); }
    const list = a.spawnTeam[e.team % 2];
    // Teammitglieder verteilen
    let k = 0; for (const o of this.players) { if (o === e) break; if (o.team === e.team) k++; }
    const s = list[k % list.length];
    return nearestFree(a, s.x, s.y);
  }

  setInput(i, inp) {
    const e = this.players[i]; if (!e) return;
    const t = e.input;
    t.mx = inp.mx ?? t.mx; t.my = inp.my ?? t.my;
    if (inp.aimAng != null) t.aimAng = inp.aimAng;
    if (inp.aimDist != null) t.aimDist = inp.aimDist;
    if (inp.atk) t.atk = 1; if (inp.sup) t.sup = 1; if (inp.gad) t.gad = 1; if (inp.hyp) t.hyp = 1;
    if (inp.emote) e.emote = { id: inp.emote, t: 0 };
  }

  step(dt = DT) {
    this.tick++;
    if (this.phase === 'intro') { this.introT -= dt; if (this.introT <= 0) { this.phase = 'play'; ev(this, { k: 'start' }); } }
    this.t += dt;
    // KI
    if (this.phase === 'play') for (const e of this.ents) if (e.ai && e.alive && e.kind === 'brawler') aiUpdate(this, e, dt);
    for (const e of this.ents) if (e.controlled && e.ai === null && this.cfg.spectate) { /* Zuschauer */ }
    // Entitäten
    const list = this.ents.slice();
    for (const e of list) {
      if (e.emote) { e.emote.t += dt; if (e.emote.t > 2.2) e.emote = null; }
      if (e.alive) updateEntity(this, e, dt);
      else if (e.kind === 'brawler' && e.respT > 0 && this.phase === 'play' && isFinite(e.respT)) {
        e.respT -= dt;
        if (e.respT <= 0) this.respawnEnt(e);
      }
    }
    if (this.phase !== 'over' || true) {
      updateProjectiles(this, dt); updateAreas(this, dt); updatePickups(this, dt);
    }
    for (let i = this.timers.length - 1; i >= 0; i--) { const tm = this.timers[i]; tm.t -= dt; if (tm.t <= 0) { this.timers.splice(i, 1); tm.fn(); } }
    if (this.phase === 'play') this.mode.update(this, dt);
    // Aufräumen toter Nicht-Brawler
    for (let i = this.ents.length - 1; i >= 0; i--) { const e = this.ents[i]; if (!e.alive && e.kind !== 'brawler' && e.kind !== 'boss' && e.kind !== 'safe' && e.kind !== 'base' && e.kind !== 'dummy') { this.ents.splice(i, 1); this.map.delete(e.id); } }
    if (this.phase === 'over') { this.overT += dt; if (this.overT > 3.4) this.done = true; }
  }

  respawnEnt(e) {
    const p = this.mode.spawnPos ? this.mode.spawnPos(this, e) : this.spawnFor(e);
    e.x = p.x; e.y = p.y; e.vx = e.vy = e.kx = e.ky = 0; e.alive = true; e.hp = e.maxHp; e.ammo = e.ammoMax; e.spawnProt = 1.6;
    e.stunT = e.slowT = e.burnT = e.invisT = e.hasteT = e.rageT = e.hyperT = 0; e.shield = e.shieldT = 0; e.hist.length = 0; e.hasBall = false; e.flag = false;
    ev(this, { k: 'spawn', x: e.x, y: e.y, id: e.id, respawn: true });
    this.mode.onRespawn?.(this, e);
  }

  // Match beenden
  finish(winTeam, extra = {}) {
    if (this.over) return;
    this.over = true; this.phase = 'over'; this.overT = 0; this.frozen = false;
    const res = { winTeam, extra, time: this.t, mode: this.cfg.modeId, players: [] };
    const bs = this.players.map((e) => ({ e, score: e.stats.kills * 2200 + e.stats.dmg * 1 + e.stats.heal * 0.8 + e.stats.score * 1800 + e.stats.dmgObj * 0.6 + e.stats.assists * 600 - e.stats.deaths * 700 }));
    const pool = bs.filter((b) => winTeam == null || b.e.team === winTeam);
    pool.sort((a, b) => b.score - a.score);
    const mvp = (pool[0] || bs[0])?.e;
    res.mvp = mvp ? mvp.slotIndex : -1;
    for (const b of bs) res.players.push({ slot: b.e.slotIndex, name: b.e.name, team: b.e.team, brawler: b.e.brawlerId, human: b.e.isHuman, score: Math.round(b.score), win: winTeam != null && b.e.team === winTeam, place: b.e.place || 0, stats: { ...b.e.stats }, skin: b.e.skin?.id || null, level: b.e.lvl });
    this.result = res;
    ev(this, { k: 'over', win: winTeam });
    return res;
  }
  humanWon() { const h = this.players.find((p) => p.isHuman); return h && this.result?.winTeam === h.team; }
}

export function simulateHeadless(cfg, seconds = 60, onTick) {
  const sim = new Sim({ ...cfg, wantEvents: false, noIntro: true });
  sim.phase = 'play';
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n && !sim.over; i++) { sim.step(DT); onTick?.(sim); }
  return sim;
}
