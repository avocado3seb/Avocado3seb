// KI-Fahrer: unterschiedliche Fahrstile, Fähigkeiten, Schwächen und Rennstrategien
import { clamp, lerp, RNG, smoothstep, angDiff, TAU } from './util.js';
import { S } from './surfaces.js';

export const STYLES = {
  smooth: { name: 'Flüssig', desc: 'Saubere Linie, wenige Fehler, verliert Zeit bei Zweikämpfen', corner: 0.93, jump: 0.9, aggr: 0.3, wob: 0.2 },
  attacker: { name: 'Angreifer', desc: 'Spät bremsen, aggressive Überholmanöver, fehleranfälliger', corner: 1.0, jump: 1.0, aggr: 0.95, wob: 0.7 },
  technical: { name: 'Techniker', desc: 'Stark in Kurven und Whoops, vorsichtig bei großen Sprüngen', corner: 1.0, jump: 0.8, aggr: 0.45, wob: 0.25 },
  jumper: { name: 'Springer', desc: 'Nimmt jeden Sprung mit Tempo, verliert in engen Kurven', corner: 0.9, jump: 1.08, aggr: 0.55, wob: 0.5 },
  defensive: { name: 'Verteidiger', desc: 'Blockt die Ideallinie, konstant, selten Stürze', corner: 0.95, jump: 0.9, aggr: 0.6, wob: 0.15 },
  racer: { name: 'Allrounder', desc: 'Ausgewogen mit klarer Renntaktik', corner: 0.97, jump: 0.97, aggr: 0.55, wob: 0.35 },
};
export const STRATEGIES = { attack: 'Von Beginn an Attacke', steady: 'Konstanter Speed, spät angreifen', conserve: 'Reifen & Kraft sparen', holeshot: 'Holeshot um jeden Preis' };
export const SURF_NAMES = { sand: 'Sand', mud: 'Schlamm', hard: 'Hartboden', rock: 'Fels/Schotter', snow: 'Schnee' };

export function makeProfile(rng, cls, name, nat, bias = 0) {
  const styleKeys = Object.keys(STYLES); const style = rng.pick(styleKeys); const base = [0.66, 0.77, 0.87, 0.95][cls]; const spread = [0.1, 0.09, 0.07, 0.06][cls];
  const skill = clamp(base + rng.range(-spread, spread) + bias, 0.5, 1.06);
  const specialty = rng.pick(['sand', 'mud', 'hard', 'rock', 'snow']); let weak = rng.pick(['sand', 'mud', 'hard', 'rock', 'snow']); if (weak === specialty) weak = 'none';
  return { name, nat, style, skill, consistency: clamp(0.55 + skill * 0.35 + rng.range(-0.15, 0.1), 0.3, 0.98), aggression: clamp(STYLES[style].aggr + rng.range(-0.2, 0.2), 0.05, 1), startSkill: clamp(0.5 + rng.range(-0.3, 0.45), 0.1, 1), jumpSkill: clamp(STYLES[style].jump * (0.7 + skill * 0.35) + rng.range(-0.08, 0.08), 0.55, 1.1), stamina: clamp(rng.range(0.6, 1), 0.4, 1), specialty, weak, strategy: rng.pick(Object.keys(STRATEGIES)), risk: clamp(rng.range(0.1, 0.9) * (STYLES[style].wob + 0.4), 0.05, 1), rating: Math.round(skill * 100) };
}

const SPEC_SURF = { sand: [S.SAND], mud: [S.MUD, S.CLAY, S.GRASS], hard: [S.HARD, S.LOOSE, S.ASPHALT], rock: [S.ROCK, S.GRAVEL], snow: [S.SNOW] };
export class AIDriver {
  constructor(ent, track, prof, opts = {}) {
    this.e = ent; this.t = track; this.p = prof; this.o = opts; this.st = STYLES[prof.style]; this.hint = -1; this.lat = 0; this.latT = 0; this.rng = new RNG((ent.id * 2654435761) >>> 0);
    this.mistakeT = 0; this.mistakeSteer = 0; this.mistakeBrake = 0; this.nextMistake = this.rng.range(8, 30) / Math.max(0.1, 1 - prof.consistency) * 0.2; this.stuckT = 0; this.crashT = 0; this.pos = {}; this.proj = {}; this.pace = 1; this.rubber = 1; this.startDelay = (1 - prof.startSkill) * 0.45 + this.rng.range(0, 0.15); this.go = false; this.goT = 0;
    this.laneOffset = 0; this.passSide = 0; this.passT = 0; this.mu = 0.9; this.s = 0; this.progress = 0; this.lapPrev = 0; this.respawnS = null; this.line = this.rng.range(-0.5, 0.5);
    ent.bike.saveMode = true; ent.bike.assist = { traction: 0.8, wheelie: 0.9, brake: 0.7, stability: 0.9 + 0.1 * prof.consistency };
  }
  update(dt, ctx) {
    const e = this.e, b = e.bike, T = this.t, c = b.c, pr = this.p;
    c.clutch = 0; const pj = T.project(b.p.x, b.p.z, this.hint, this.proj); this.hint = pj.i; this.s = pj.s; const v = b.speed;
    // Rennstart
    if (!this.go) { if (ctx.started) { this.goT += dt; if (this.goT >= this.startDelay) this.go = true; } c.thr = this.go ? 1 : (ctx.started ? 0.3 : 0.5 * (ctx.revving ? 1 : 0)); c.brake = this.go ? 0 : 0; c.steer = 0; if (!this.go) return; }
    // Sturz → Pause → Respawn
    if (b.crashed) { this.crashT += dt; c.thr = 0; c.brake = 0; c.steer = 0; if (this.crashT > 2.2 + (1 - pr.consistency) * 2) { this.respawn(ctx); } return; } this.crashT = 0;
    // Untergrund-Grip
    const w = b.front.contact ? b.front : b.rear; this.mu += ((w.mu > 0 ? w.mu : 0.85) - this.mu) * Math.min(1, dt * 2); const mu = clamp(this.mu, 0.4, 1.3);
    const prof = T.profile(0.9); // Profil auf Referenzgrip, Skalierung über Grip
    const surfK = this.surfFactor(w);
    const ahead = Math.round(clamp(v * 0.55, 6, 34) / T.sp); const iA = (pj.i + ahead) % T.N; const iB = (pj.i + Math.round(ahead * 1.9)) % T.N; let vt = Math.min(prof[iA], prof[iB] * 1.02);
    vt *= Math.sqrt(clamp(mu / 0.9, 0.5, 1.25)) * this.st.corner * pr.skill * this.pace * this.rubber * surfK * this.strategyK(ctx);
    const jn = T.jumpNear(this.s, 48); const inj = T.inJump(this.s); if (jn || inj) { const jj = (inj || jn.j); if (jj.vTarget) { const tv = jj.vTarget * pr.jumpSkill * (jj.k === 'dbl' || jj.k === 'tri' ? Math.min(1.05, 0.9 + pr.skill * 0.12) : 1); vt = Math.min(vt, tv * (inj || (jn && jn.d < 30) ? 1 : 1.2)); if (inj && (jj.k === 'dbl' || jj.k === 'tri')) vt = Math.max(vt, jj.vTarget * 0.92 * pr.jumpSkill); } }
    // Fehler
    this.nextMistake -= dt; if (this.nextMistake <= 0) { const sev = (1 - pr.consistency) * (0.6 + pr.risk); if (this.rng.next() < 0.5 + sev) { if (this.rng.next() < sev * (0.35 + pr.risk * 0.5) * (v > 12 ? 1 : 0.2)) this.pendingCrash = 0.45; this.mistakeT = this.rng.range(0.3, 0.9); this.mistakeSteer = this.rng.range(-0.4, 0.4) * sev * 2; this.mistakeBrake = this.rng.next() < 0.4 ? 0.7 : 0; } this.nextMistake = this.rng.range(10, 40) * (0.5 + pr.consistency); }
    if (this.pendingCrash > 0) { this.pendingCrash -= dt; if (this.pendingCrash <= 0) { b.crash('mistake', true); return; } }
    if (this.mistakeT > 0) { this.mistakeT -= dt; } else { this.mistakeSteer = 0; this.mistakeBrake = 0; }
    // seitliche Ziellage: Rennlinie (innen) + Überholen/Verteidigen
    const hw = pj.hw; const kk = T.P.curv[iA]; let latT = -Math.sign(kk) * Math.min(hw * 0.55, Math.abs(kk) * 55 * 1.3) * (0.7 + 0.3 * this.st.corner) * 0 + 0; // Innenlinie: bei Linkskurve (kk>0) links halten
    latT = Math.sign(kk) * Math.min(hw * 0.5, Math.abs(kk) * 40) + this.line * hw * 0.25;
    const side = this.overtake(ctx, pj, hw, v); latT += side; latT = clamp(latT, -hw + 1.2, hw - 1.2);
    this.lat += (latT - this.lat) * Math.min(1, dt * 2.4);
    // Zielpunkt
    const Ld = clamp(5 + v * 0.42, 7, 26); const tp = T.at(this.s + Ld, this.lat, this.pos);
    const dx = tp.x - b.p.x, dz = tp.z - b.p.z; const want = Math.atan2(dx, dz); const hd = Math.atan2(b.bz.x, b.bz.z); let al = angDiff(hd, want) + this.mistakeSteer * (this.mistakeT > 0 ? 1 : 0); al = clamp(al, -1.3, 1.3);
    const muE = Math.max(0.4, b.front.contact ? b.front.mu : 0.8); const aNeed = (2 * v * v * Math.sin(al)) / Math.max(5, Math.hypot(dx, dz)); let u = aNeed / (9.81 * muE * (1.12 - 0.2 * b.assist.stability)); if (v < 3) u = al * 1.2;
    c.steer += (clamp(u, -1, 1) - c.steer) * Math.min(1, dt * 14);
    // Gas/Bremse (weich, in Schräglage gedrosselt)
    const err = vt - v; let thrT = 0, brkT = 0; if (err > 0.4) { thrT = clamp(err * 0.35 + 0.15, 0, 1); } else if (err < -0.4) { brkT = clamp(-err * 0.18, 0, 0.8); } else { thrT = clamp(0.35 + err, 0, 1); }
    const lat = Math.abs(c.steer); brkT *= 1 - 0.7 * smoothstep(0.25, 0.8, lat); thrT *= 1 - 0.45 * smoothstep(0.4, 0.95, lat);
    thrT *= 1 - smoothstep(0.12, 0.4, b.pitch); c.thr += clamp(thrT - c.thr, -12 * dt, 6 * dt); c.brake += clamp(brkT - c.brake, -10 * dt, 3.2 * dt);
    if (this.mistakeT > 0 && this.mistakeBrake) { c.thr = 0; c.brake = Math.max(c.brake, this.mistakeBrake); }
    if (b.grounded === 0 && b.airT > 0.12) { // Luftlage: Hinterrad aufs Landeprofil
      const slope = this.slopeAhead(b); c.riderZ = clamp((b.pitch - slope) * 2.4 + (b.wb.x) * 0.15, -1, 1) * 1; c.riderX = clamp(-Math.asin(clamp(b.by.x * 0 + (b.by.dot({ x: b.bz.z, y: 0, z: -b.bz.x })), -1, 1)) * 2.5, -1, 1); c.thr = Math.min(c.thr, 0.4); c.crouch = 0; c.steer *= 0.2;
    } else { c.riderZ = b.pitch > 0.4 ? -0.8 : b.pitch < -0.3 ? 0.5 : 0; c.riderX = 0; c.crouch = (inj && inj.k !== 'whoops' && this.s - pj.s !== 0 && pj.i % 1 === 0 && this.jumpPreload(inj)) ? 1 : 0; }
    // Stillstand
    if (v < 1.2 && this.go) { this.stuckT += dt; if (this.stuckT > 4) { this.respawn(ctx); } } else this.stuckT = 0;
    // Abseits der Strecke
    if (pj.d > hw + 14) { this.offT = (this.offT || 0) + dt; if (this.offT > 3) { this.respawn(ctx); } } else this.offT = 0;
  }
  // Rennstrategie: Tempo über den Rennverlauf (Ausdauer, Taktik)
  strategyK(ctx) {
    const p = this.p, prog = clamp(ctx.prog || 0, 0, 1); const tired = (1 - p.stamina) * 0.05 * prog; let k = 1;
    switch (p.strategy) { case 'attack': k = 1.022 - prog * 0.012; break; case 'holeshot': k = (ctx.raceT || 0) < 25 ? 1.045 - (ctx.raceT || 0) * 0.0012 : 1.0; break; case 'conserve': k = prog < 0.55 ? 0.975 : 1.03; break; default: k = 0.995 + prog * 0.02; }
    return k - tired;
  }
  jumpPreload(j) { const d = this.t.wrapS(j.s0 - this.s); return d < 6 && d > -1; }
  slopeAhead(b) { return -0.02; }
  surfFactor(w) {
    let f = 1; if (!w.contact) return 1; const p = this.p; const sw = w.sw;
    const sum = (list) => list.reduce((a, k) => a + sw[k], 0);
    f *= 1 + (sum(SPEC_SURF[p.specialty] || []) * 0.05) - (p.weak !== 'none' ? sum(SPEC_SURF[p.weak] || []) * 0.09 : 0);
    return f;
  }
  overtake(ctx, pj, hw, v) {
    this.passT -= 0; let target = 0; const ents = ctx.ents; if (!ents) return 0; const me = this.e; const T = this.t; let best = null, bd = 1e9;
    for (const o of ents) { if (o === me || !o.progress && o.progress !== 0) continue; const d = T.wrapS(o.trackS - this.s); const lat = o.trackLat - this.lat; if (d > 0.5 && d < 14 && Math.abs(lat) < 2.2 && d < bd) { best = o; bd = d; } }
    if (best && (this.p.aggression > 0.2 || bd < 7)) { const room = hw - 1.5; const leftRoom = room - best.trackLat, rightRoom = room + best.trackLat; this.passSide = this.passSide || (leftRoom > rightRoom ? 1 : -1); target = this.passSide * Math.min(room * 0.8, 2.6 + this.p.aggression); this.pace *= 1; this.passHold = 1.2; } else { this.passHold = (this.passHold || 0) - 0.016; if (this.passHold <= 0) this.passSide = 0; }
    if (best && bd < 5 && this.p.aggression < 0.5) this.pace = Math.min(this.pace, 0.97); else this.pace += (1 - this.pace) * 0.02;
    return target;
  }
  respawn(ctx) {
    const e = this.e, T = this.t; const s = T.wrapS(this.s - 4); const p = T.at(s, 0, {}); e.spawnAt(p.x, p.z, p.ang); e.bike.v.set(Math.sin(p.ang) * 3, 0, Math.cos(p.ang) * 3); this.crashT = 0; this.stuckT = 0; this.offT = 0; this.hint = p.i; this.lat = 0; ctx.onRespawn && ctx.onRespawn(e);
  }
}
