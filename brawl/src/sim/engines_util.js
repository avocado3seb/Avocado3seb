// Gemeinsame Helfer der Spielmodus-Engines
import { clamp, dist, dist2, TAU } from '../util.js';
import { T, HAZARD, nearestFree, collides } from './arena.js';
import { makeBrawler } from './core.js';

export function freeSpot(sim, o = {}) {
  const a = sim.arena;
  for (let tries = 0; tries < 60; tries++) {
    const x = o.x0 != null ? sim.rng.range(o.x0, o.x1) : sim.rng.range(2, a.w - 2), y = o.y0 != null ? sim.rng.range(o.y0, o.y1) : sim.rng.range(2, a.h - 2);
    if (collides(a, x, y, 0.5) || HAZARD[a.at(x, y)] || a.at(x, y) === T.BUSH && o.noBush) continue;
    if (o.far && sim.ents.some((e) => e.alive && e.kind === 'brawler' && dist2(e.x, e.y, x, y) < o.far * o.far)) continue;
    return { x, y };
  }
  return nearestFree(a, a.w / 2, a.h / 2);
}
export function dropPickup(sim, kind, x, y, o = {}) {
  const an = sim.rng.next() * TAU, sp = o.pop ?? 3;
  const pk = { id: sim.nid++, kind, x, y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, r: o.r || 0.85, life: o.life || 0, age: 0, delay: o.delay ?? 0.3, noTeam: o.noTeam, team: o.team };
  sim.pickups.push(pk); return pk;
}
export const teamAlive = (sim, team) => sim.players.filter((e) => e.team === team && e.alive).length;
export const teamIds = (sim) => [...new Set(sim.players.map((e) => e.team))];
export function reassign(sim, e, brawlerId) {
  const n = makeBrawler(sim, { ...e.opts, brawler: brawlerId, team: e.team });
  sim.nid--; // IDs nicht verbrauchen
  for (const k of ['def', 'brawlerId', 'maxHp', 'atk', 'sup', 'superNeed', 'hyperNeed', 'gadget', 'gadgetUses', 'mod', 'sp', 'lvl', 'skin']) e[k] = n[k];
  e.hp = e.maxHp; e.ammo = e.ammoMax; e.superCh = 0; e.hyperCh = 0; e.name = e.isHuman ? e.name : n.def.name;
}
export function timer(sim, dt) { sim.timeLeft -= dt; return sim.timeLeft <= 0; }
export function scoreHud(sim, extra = {}) {
  sim.hud = { timer: Math.max(0, sim.timeLeft), scores: [sim.score[0], sim.score[1]], ...extra };
}
