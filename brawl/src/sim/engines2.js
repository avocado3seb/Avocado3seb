// Spielmodus-Engines (Teil 2): Ballspiele, Tresor, Belagerung, Rennen/Parkour, PvE (Wellen, Bosse, Missionen), Training
import { clamp, dist, dist2, TAU, lerp } from '../util.js';
import { T, SOLID, HAZARD, nearestFree, clearCircle, clearRect, collides, bfsNext, los, SHOT_BLOCK } from './arena.js';
import { ev, heal, dealDamage, makeObjEnt, applyStatus, knock, nearestEnemy } from './core.js';
import { spawnProj, explode, beam } from './abilities.js';
import { freeSpot, dropPickup, teamAlive, timer, scoreHud } from './engines_util.js';
import { BOSSES } from '../data/bosses.js';

const rankInTeam = (sim, e) => { let k = 0; for (const o of sim.players) { if (o === e) break; if (o.team === e.team) k++; } return k; };

// =============================================================================
// Ballspiele
// =============================================================================
function ballMode(sim, o) {
  const sport = o.sport || 'soccer';
  const G = 14;
  const m = {
    id: 'ball',
    init() {
      const a = sim.arena; const cx = a.w / 2, cy = a.h / 2;
      sim.timeLeft = o.time ?? (sport === 'volley' ? 150 : 120); sim.score = [0, 0]; sim.target = o.target ?? (sport === 'soccer' ? 3 : sport === 'basket' ? 11 : 7);
      // Spielfeld einzäunen: Ränder oberhalb/unterhalb des Platzes werden zu Tribünen-Wänden
      if (sport !== 'volley' && a.h > 19) {
        const half = Math.min(7, Math.floor(a.h / 2) - 3);
        for (let y = 1; y < a.h - 1; y++) if (Math.abs(y + 0.5 - cy) > half + 0.5) for (let x = 1; x < a.w - 1; x++) { a.t[y * a.w + x] = T.WALL; a.hp[y * a.w + x] = 0; }
        a.ver++;
      }
      clearRect(a, 2, cy - 4, a.w - 3, cy + 4); clearCircle(a, cx, cy, 5);
      this.goals = [];
      if (sport === 'soccer') {
        clearRect(a, 1, cy - 3, 3, cy + 3); clearRect(a, a.w - 4, cy - 3, a.w - 2, cy + 3);
        this.goals = [{ type: 'goal', team: 0, x: 1.1, y: cy, hw: 2.8 }, { type: 'goal', team: 1, x: a.w - 1.1, y: cy, hw: 2.8 }];
      } else if (sport === 'basket') {
        this.goals = [{ type: 'hoop', team: 0, x: 3.2, y: cy, r: 1.1 }, { type: 'hoop', team: 1, x: a.w - 3.2, y: cy, r: 1.1 }];
        for (const g of this.goals) clearCircle(a, g.x, g.y, 2);
      } else {
        for (let y = 1; y < a.h - 1; y++) { a.t[y * a.w + Math.floor(cx)] = T.NET; a.hp[y * a.w + Math.floor(cx)] = 0; }
        a.ver++;
      }
      for (const g of this.goals) sim.objs.push(g);
      const B = { type: 'ball', x: cx, y: cy, vx: 0, vy: 0, z: 0.5, vz: 0, r: sport === 'volley' ? 0.55 : 0.5, owner: null, state: 'loose', fl: null, sport, last: null, spin: 0, pickCd: 0 };
      sim.ball = B; sim.objs.push(B); this.B = B; this.servers = 0;
      if (sport === 'volley') this.serve(0);
      sim.ballKick = (x, y, r, power, dx, dy) => {
        if (B.state === 'carried' || B.state === 'flight' || sim.frozen) return;
        const d = Math.hypot(B.x - x, B.y - y); if (d > r + B.r) return;
        let nx = dx, ny = dy; if (nx == null) { nx = (B.x - x) / (d || 1); ny = (B.y - y) / (d || 1); }
        const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        if (sport === 'volley') { B.vx = nx * (power + 3); B.vy = ny * (power + 3); B.vz = 7.5; B.z = Math.max(B.z, 0.6); }
        else { B.vx += nx * power; B.vy += ny * power; }
        ev(sim, { k: 'ballhit', x: B.x, y: B.y });
      };
      sim.ballHitProj = (p) => {
        if (p.ballHit || p.lob || B.state === 'carried' || B.state === 'flight') return;
        if (dist2(p.x, p.y, B.x, B.y) < (p.r + B.r) ** 2 && (sport !== 'volley' || B.z < 2.2)) { p.ballHit = true; const l = Math.hypot(p.vx, p.vy) || 1; sim.ballKick(B.x, B.y, 9, 3 + Math.min(7, p.dmg / 380), p.vx / l, p.vy / l); }
      };
    },
    respawnTime: () => (sport === 'volley' ? 2 : 3),
    attackOverride(sim, e, ang, d) {
      if (sport !== 'basket' || !e.hasBall) return false;
      const B = this.B; const a = sim.arena;
      const hoop = this.goals[e.team === 0 ? 1 : 0];
      let tx = e.x + Math.cos(ang) * Math.max(3, Math.min(12, d)), ty = e.y + Math.sin(ang) * Math.max(3, Math.min(12, d));
      const hd = dist(e.x, e.y, hoop.x, hoop.y); const ha = Math.atan2(hoop.y - e.y, hoop.x - e.x);
      if (hd < 13 && Math.abs(((ha - ang + Math.PI * 3) % TAU) - Math.PI) < 0.45) { tx = hoop.x; ty = hoop.y; }
      B.state = 'flight'; B.owner = null; e.hasBall = false; B.last = e.id; B.pickCd = 0.8;
      const D = Math.hypot(tx - e.x, ty - e.y);
      B.fl = { sx: e.x, sy: e.y, tx, ty, t: 0, T: Math.max(0.45, D / 13), h: 1.8 + D * 0.18, long: hd > 8, team: e.team };
      ev(sim, { k: 'shoot', x: e.x, y: e.y, id: e.id, ang, kind: 'ball', b: e.brawlerId });
      return true;
    },
    onDamage(sim, src, tgt, dealt) {
      if (sport === 'basket' && tgt.hasBall && dealt > tgt.maxHp * 0.08) this.drop(tgt, true);
    },
    onKill(sim, v) { if (v.hasBall) this.drop(v, false); v.hasBall = false; },
    drop(e, pop) { const B = this.B; if (B.owner !== e.id) return; B.owner = null; B.state = 'loose'; e.hasBall = false; B.pickCd = 0.6; const an = sim.rng.next() * TAU; B.vx = Math.cos(an) * (pop ? 4 : 1); B.vy = Math.sin(an) * (pop ? 4 : 1); B.x = e.x; B.y = e.y; },
    serve(team) {
      const a = sim.arena, B = this.B; const side = team === 0 ? 0.25 : 0.75;
      B.x = a.w * side; B.y = a.h / 2; B.vx = B.vy = 0; B.z = 4; B.vz = 0; B.state = 'loose'; B.owner = null;
    },
    goalScored(team, pts) {
      sim.score[team] += pts; sim.frozen = true; ev(sim, { k: 'goal', team, x: this.B.x, y: this.B.y }); ev(sim, { k: 'banner', text: (team === 0 ? 'Team Blau' : 'Team Rot') + ' punktet!' });
      const B = this.B;
      if (B.last != null) { const s = sim.byId(B.last); if (s) { s.stats.goals++; s.stats.score += 1.5; } }
      if (sim.score[team] >= sim.target) { sim.frozen = false; sim.finish(team); return; }
      sim.timers.push({ t: 2.2, fn: () => {
        if (sim.over) return; sim.frozen = false;
        for (const e of sim.players) { const p = sim.spawnFor(e); e.x = p.x; e.y = p.y; e.alive = true; e.hp = e.maxHp; e.hasBall = false; e.vx = e.vy = 0; }
        B.x = sim.arena.w / 2; B.y = sim.arena.h / 2; B.vx = B.vy = 0; B.state = 'loose'; B.owner = null; B.z = 0.5;
        if (sport === 'volley') this.serve(team === 0 ? 1 : 0);
      } });
    },
    update(sim, dt) {
      const B = this.B, a = sim.arena; const cx = a.w / 2, cy = a.h / 2;
      B.pickCd -= dt;
      if (!sim.frozen) {
        if (B.state === 'carried') {
          const c = sim.byId(B.owner);
          if (!c || !c.alive) { B.state = 'loose'; B.owner = null; } else { B.x = c.x + Math.cos(c.face) * 0.6; B.y = c.y + Math.sin(c.face) * 0.6; B.z = 1.3; B.vx = B.vy = 0; }
        } else if (B.state === 'flight') {
          const F = B.fl; F.t += dt; const k = Math.min(1, F.t / F.T);
          B.x = lerp(F.sx, F.tx, k); B.y = lerp(F.sy, F.ty, k); B.z = 1.2 + F.h * 4 * k * (1 - k);
          if (k >= 1) {
            const hoop = this.goals[F.team === 0 ? 1 : 0];
            if (dist(F.tx, F.ty, hoop.x, hoop.y) < hoop.r + 0.6) { B.state = 'loose'; B.z = 0.5; this.goalScored(F.team, F.long ? 3 : 2); }
            else { B.state = 'loose'; B.z = 0.5; B.vx = (sim.rng.next() - 0.5) * 6; B.vy = (sim.rng.next() - 0.5) * 6; }
          }
        } else {
          // lose: Physik
          if (sport === 'volley') {
            B.vz -= G * dt; B.z += B.vz * dt;
            if (B.z <= 0) { B.z = 0; // Bodenkontakt = Punkt für die Gegenseite
              const side = B.x < cx ? 1 : 0; this.goalScored(side, 1); B.vz = 0; B.vx = B.vy = 0; return; }
          } else { B.z = 0.5; }
          // Ball steckt fest (Ecke/Wand)? Dann sanft zur Mitte schubsen.
          if (sport !== 'volley') {
            if (Math.hypot(B.vx, B.vy) < 0.4) B.idle = (B.idle || 0) + dt; else B.idle = 0;
            if (B.idle > 3) { const dxm = cx - B.x, dym = cy - B.y, lm = Math.hypot(dxm, dym) || 1; B.vx = dxm / lm * 6; B.vy = dym / lm * 6; B.idle = 0; }
          }
          const fr = sport === 'volley' ? 0.995 : 0.972;
          B.vx *= Math.pow(fr, dt * 30); B.vy *= Math.pow(fr, dt * 30);
          const nx = B.x + B.vx * dt, ny = B.y + B.vy * dt;
          const solid = (x, y) => collides(a, x, y, B.r * 0.9) && !(sport === 'volley' && a.at(x, y) === T.NET && B.z > 1.4);
          if (solid(nx, B.y)) { B.vx *= -0.75; } else B.x = nx;
          if (solid(B.x, ny)) { B.vy *= -0.75; } else B.y = ny;
          if (sport === 'volley' && Math.abs(B.x - cx) < 0.6 && B.z <= 1.4) { B.vx *= -0.6; B.x += Math.sign(B.x - cx) * 0.2; }
          // Kontakt mit Spielern
          for (const e of sim.players) {
            if (!e.alive || e.air || B.pickCd > 0) continue;
            const d = Math.hypot(e.x - B.x, e.y - B.y);
            if (d < e.r + B.r) {
              if (sport === 'basket') { if (B.state === 'loose') { B.state = 'carried'; B.owner = e.id; e.hasBall = true; B.last = e.id; B.pickCd = 0.4; } }
              else if (sport === 'soccer') { const nx2 = (B.x - e.x) / (d || 1), ny2 = (B.y - e.y) / (d || 1); const sp = Math.hypot(e.vx, e.vy); B.vx = nx2 * Math.max(5.5, sp * 1.5) + e.vx * 0.6; B.vy = ny2 * Math.max(5.5, sp * 1.5) + e.vy * 0.6; B.last = e.id; ev(sim, { k: 'ballhit', x: B.x, y: B.y }); B.pickCd = 0.12; }
            }
          }
          if (sport === 'soccer') {
            for (const g of this.goals) {
              if (Math.abs(B.y - g.y) < g.hw && ((g.team === 0 && B.x < 1.8) || (g.team === 1 && B.x > a.w - 1.8))) { this.goalScored(g.team === 0 ? 1 : 0, 1); return; }
            }
          }
        }
      }
      if (timer(sim, dt)) {
        if (sim.score[0] === sim.score[1]) {
          if (!this.ot) { this.ot = true; sim.timeLeft = 40; sim.target = sim.score[0] + 1; ev(sim, { k: 'banner', text: 'Verlängerung – Golden Goal!' }); return; }
          sim.finish(null); return; // Unentschieden
        }
        sim.finish(sim.score[0] > sim.score[1] ? 0 : 1); return;
      }
      scoreHud(sim, { target: sim.target, mode: 'ball', sport });
    },
    aiGoal(sim, e) {
      const B = this.B, a = sim.arena, cx = a.w / 2, cy = a.h / 2;
      const goalX = e.team === 0 ? a.w - 1.2 : 1.2, ownX = e.team === 0 ? 1.2 : a.w - 1.2;
      const slot = rankInTeam(sim, e);
      if (sport === 'volley') {
        const side = e.team === 0 ? B.x < cx : B.x > cx;
        if (!side) return { x: cx + (e.team === 0 ? -4 : 4), y: cy + (slot - 1) * 3, r: 1, prio: 2 };
        const tl = (B.vz + Math.sqrt(Math.max(0, B.vz * B.vz + 2 * G * B.z))) / G;
        const lx = clamp(B.x + B.vx * tl, 1.5, a.w - 1.5), ly = clamp(B.y + B.vy * tl, 1.5, a.h - 1.5);
        return { x: lx, y: ly, r: 0.4, prio: 2 };
      }
      if (sport === 'basket') {
        const hoop = this.goals[e.team === 0 ? 1 : 0];
        if (e.hasBall) return { x: hoop.x + (e.team === 0 ? -6 : 6), y: hoop.y + (slot - 1) * 2, r: 1.5, prio: 2 };
        if (B.state === 'carried') { const c = sim.byId(B.owner); if (c && c.team !== e.team) return { x: c.x, y: c.y, r: 0.8, prio: 2 }; if (c) return { x: hoop.x + (e.team === 0 ? -5 : 5), y: hoop.y + (slot - 1) * 3.5, r: 1.5, prio: 1 }; }
        return { x: B.x, y: B.y, r: 0.3, prio: 2 };
      }
      // Fußball
      const gx = goalX, gy = cy;
      if (slot === 0 && Math.abs(B.x - ownX) > 9) return { x: ownX + (e.team === 0 ? 3 : -3), y: clamp(B.y, cy - 2, cy + 2), r: 0.8, prio: 1.6 };
      const dx = gx - B.x, dy = gy - B.y, l = Math.hypot(dx, dy) || 1; const ux = dx / l, uy = dy / l;
      const rx = e.x - B.x, ry = e.y - B.y; const behind = rx * -ux + ry * -uy;
      const dBall = Math.hypot(rx, ry);
      if (behind > 0.2 && dBall < 2.6) return { x: B.x + ux * 2.2, y: B.y + uy * 2.2, r: 0.2, prio: 2.5 };
      return { x: B.x - ux * 1.5, y: B.y - uy * 1.5, r: 0.2, prio: 2 };
    },
    aiAct(sim, e) {
      const B = this.B; if (sim.frozen) return;
      const inp = e.input;
      if (sport === 'basket' && e.hasBall) {
        const hoop = this.goals[e.team === 0 ? 1 : 0]; const hd = dist(e.x, e.y, hoop.x, hoop.y);
        inp.aimAng = Math.atan2(hoop.y - e.y, hoop.x - e.x) + (sim.rng.next() - 0.5) * 0.1; inp.aimDist = hd;
        if (hd < 9.5 && e.atkCd <= 0 && e.ai.fireT <= 0) { inp.atk = 1; e.ai.fireT = 0.5; }
      } else if (sport === 'soccer') {
        // Schuss aufs Tor, wenn der Ball in Schussrichtung liegt
        const gx = e.team === 0 ? sim.arena.w - 1 : 1, gy = sim.arena.h / 2;
        const dB = dist(e.x, e.y, B.x, B.y);
        if (dB < 7.5) {
          const toBall = Math.atan2(B.y - e.y, B.x - e.x), toGoal = Math.atan2(gy - B.y, gx - B.x);
          const dif = Math.abs(((toBall - toGoal + Math.PI * 3) % TAU) - Math.PI);
          if (dif < 0.7 && e.ammo >= 1 && e.atkCd <= 0 && e.ai.fireT <= 0) { inp.aimAng = toBall; inp.aimDist = dB; inp.atk = 1; e.ai.fireT = 0.4; }
        }
      } else if (sport === 'volley') {
        const near = dist(e.x, e.y, B.x, B.y) < 2.2 && B.z < 2.4 && (e.team === 0 ? B.x < sim.arena.w / 2 : B.x > sim.arena.w / 2);
        if (near) { const ty = sim.arena.h / 2 + (sim.rng.next() - 0.5) * 8; inp.aimAng = Math.atan2(ty - e.y, (e.team === 0 ? sim.arena.w * 0.8 : sim.arena.w * 0.2) - e.x); inp.aimDist = 6; if (e.ammo >= 1 && e.atkCd <= 0) inp.atk = 1; }
      }
    },
    aiPrefersObj: true,
    spawnPos: undefined,
  };
  return m;
}

// =============================================================================
// Tresor-Raub
// =============================================================================
function heist(sim, o) {
  return {
    id: 'heist', aiPrefersObj: true,
    init() {
      sim.timeLeft = o.time ?? 150; sim.score = [0, 0]; const a = sim.arena;
      this.safes = [0, 1].map((t) => { const x = t === 0 ? 3.8 : a.w - 3.8; clearCircle(a, x, a.h / 2, 1.8); const s = makeObjEnt(sim, { kind: 'safe', team: t, x, y: a.h / 2, hp: 52000, r: 1.0, name: 'Tresor' }); sim.addEnt(s); return s; });
    },
    respawnTime: () => 3.5,
    update(sim, dt) {
      const [s0, s1] = this.safes;
      sim.score = [Math.round(s0.hp / s0.maxHp * 100), Math.round(s1.hp / s1.maxHp * 100)];
      if (s0.hp <= 0 || s1.hp <= 0) { sim.finish(s0.hp <= 0 ? 1 : 0); return; }
      if (timer(sim, dt)) { sim.finish(s0.hp === s1.hp ? null : s0.hp > s1.hp ? 0 : 1); return; }
      sim.hud = { timer: Math.max(0, sim.timeLeft), scores: sim.score, mode: 'heist', safes: [s0.hp / s0.maxHp, s1.hp / s1.maxHp], safeHp: [s0.hp, s1.hp] };
    },
    aiGoal(sim, e) {
      const en = this.safes[1 - e.team], own = this.safes[e.team]; const slot = rankInTeam(sim, e);
      if (slot === 2 && own.hp > 0) return { x: own.x + (e.team === 0 ? 3.5 : -3.5), y: own.y + (sim.t % 6 < 3 ? 2 : -2), r: 2, prio: 1.1 };
      const d = e.atk.range * 0.8;
      return { x: en.x + (e.team === 0 ? -d : d), y: en.y + (slot - 0.5) * 2.5, r: 1.2, prio: 1.3 };
    },
  };
}

// =============================================================================
// Belagerung
// =============================================================================
function siege(sim, o) {
  return {
    id: 'siege', aiPrefersObj: true,
    init() {
      sim.timeLeft = o.time ?? 160; sim.score = [0, 0]; const a = sim.arena; this.bolts = [0, 0]; this.bT = 2;
      this.bases = [0, 1].map((t) => { const x = t === 0 ? 3.2 : a.w - 3.2; clearCircle(a, x, a.h / 2, 1.9); const s = makeObjEnt(sim, { kind: 'base', team: t, x, y: a.h / 2, hp: 30000, r: 1.1, name: 'Basis' }); sim.addEnt(s); return s; });
      clearCircle(a, a.w / 2, a.h / 2, 2.5);
    },
    respawnTime: () => 3.5,
    onKill(sim, v) { if (v.kind === 'brawler') dropPickup(sim, 'bolt', v.x, v.y, { pop: 2.5 }); },
    pickup(sim, e, pk) {
      if (pk.kind !== 'bolt') return undefined;
      this.bolts[e.team]++; e.stats.score += 0.2;
      if (this.bolts[e.team] >= 6) { this.bolts[e.team] = 0; this.spawnBot(e.team); }
      return true;
    },
    spawnBot(team) {
      const base = this.bases[team]; const q = nearestFree(sim.arena, base.x + (team === 0 ? 2 : -2), base.y, 0.6);
      const b = makeObjEnt(sim, { kind: 'siegebot', team, x: q.x, y: q.y, hp: 14000, r: 0.7, life: 45, speed: 2.1, name: 'Belagerungsroboter', big: 1.3 });
      sim.addEnt(b); ev(sim, { k: 'banner', text: (team === 0 ? 'Blauer' : 'Roter') + ' Belagerungsroboter!' });
    },
    updateBot(sim, b, dt) {
      b.cd -= dt; b.pathT = (b.pathT || 0) - dt;
      const base = this.bases[1 - b.team];
      let tgt = null, bd = 6.5;
      for (const t of sim.ents) { if (!t.alive || t.team === b.team || t.noTarget || (t.kind !== 'brawler' && t.kind !== 'base')) continue; const d = dist(t.x, t.y, b.x, b.y) - (t.kind === 'base' ? 1.5 : 0); if (d < bd) { bd = d; tgt = t; } }
      if (tgt && bd < 3.2) { if (b.cd <= 0) { b.cd = 0.8; dealDamage(sim, null, tgt, tgt.kind === 'base' ? 1500 : 900, { noCharge: true, noCrit: true }); ev(sim, { k: 'swing', x: b.x, y: b.y, ang: Math.atan2(tgt.y - b.y, tgt.x - b.x), range: 2, arc: 2, c: 0xff9a40 }); b.face = Math.atan2(tgt.y - b.y, tgt.x - b.x); } return; }
      if (b.pathT <= 0) { b.pathT = 0.5; const w = bfsNext(sim.arena, b.x, b.y, base.x, base.y, 6); b.wp = w || { x: base.x, y: base.y }; }
      if (b.wp) { const d = Math.hypot(b.wp.x - b.x, b.wp.y - b.y) || 1; const sp = b.speed * (b.slowT > 0 ? b.slowM : 1); const nx = b.x + (b.wp.x - b.x) / d * sp * dt, ny = b.y + (b.wp.y - b.y) / d * sp * dt; if (!collides(sim.arena, nx, b.y, b.r)) b.x = nx; if (!collides(sim.arena, b.x, ny, b.r)) b.y = ny; b.face = Math.atan2(b.wp.y - b.y, b.wp.x - b.x); }
    },
    update(sim, dt) {
      if ((this.bT -= dt) <= 0) { this.bT = 3.2; if (sim.pickups.filter((p) => p.kind === 'bolt').length < 8) { const a = sim.arena; const p = freeSpot(sim, { x0: a.w * 0.3, x1: a.w * 0.7 }); dropPickup(sim, 'bolt', p.x, p.y, { pop: 0, delay: 0 }); } }
      const [b0, b1] = this.bases;
      sim.score = [Math.round(b0.hp / b0.maxHp * 100), Math.round(b1.hp / b1.maxHp * 100)];
      if (b0.hp <= 0 || b1.hp <= 0) { sim.finish(b0.hp <= 0 ? 1 : 0); return; }
      if (timer(sim, dt)) { sim.finish(b0.hp === b1.hp ? null : b0.hp > b1.hp ? 0 : 1); return; }
      sim.hud = { timer: Math.max(0, sim.timeLeft), scores: sim.score, mode: 'siege', bolts: [...this.bolts], safes: [b0.hp / b0.maxHp, b1.hp / b1.maxHp] };
    },
    aiGoal(sim, e) {
      let best = null, bd = 1e9; for (const p of sim.pickups) { const d = dist2(p.x, p.y, e.x, e.y); if (d < bd) { bd = d; best = p; } }
      if (best) return { x: best.x, y: best.y, r: 0.3, prio: 1.3 };
      return { x: sim.arena.w / 2 + (e.team === 0 ? -2 : 2), y: sim.arena.h / 2, r: 3, prio: 0.8 };
    },
  };
}

// =============================================================================
// Rennen / Parkour
// =============================================================================
function race(sim, o) {
  return {
    id: 'race',
    init() {
      sim.cfg.spawnMode = 'ffa';
      sim.players.forEach((e, i) => { e.team = i; e.cp = 0; e.finishT = null; });
      sim.timeLeft = o.time ?? 110; this.cps = sim.arena.marks.cps; this.firstT = null; this.order = [];
      sim.objs.push(...this.cps.map((c, i) => ({ type: 'cp', x: c.x, y: c.y, r: c.r, finish: !!c.finish, i })));
    },
    respawnTime: () => 1.8,
    spawnPos(sim, e) { const c = e.cp > 0 ? this.cps[e.cp - 1] : sim.arena.marks.start; return nearestFree(sim.arena, c.x - 1, c.y + ((e.slotIndex % 5) - 2) * 0.8, 0.45); },
    onHazard(sim, e) { const p = this.spawnPos(sim, e); ev(sim, { k: 'vanish', x: e.x, y: e.y, c: 0xff8844 }); e.x = p.x; e.y = p.y; e.stunT = 0.7; e.vx = e.vy = 0; },
    progress(e) { const c = this.cps[Math.min(e.cp, this.cps.length - 1)]; const prev = e.cp > 0 ? this.cps[e.cp - 1].x : 2; return e.cp + clamp((e.x - prev) / Math.max(1, c.x - prev), 0, 0.99); },
    update(sim, dt) {
      for (const e of sim.players) {
        if (!e.alive || e.finishT != null) continue;
        const c = this.cps[e.cp];
        if (c && e.x >= c.x) { e.cp++; e.stats.score += 0.2; if (e.cp >= this.cps.length) { e.finishT = sim.t; this.order.push(e); e.place = this.order.length; ev(sim, { k: 'banner', text: e.name + ' im Ziel!' }); if (this.firstT == null) this.firstT = sim.t; } else ev(sim, { k: 'checkpoint', x: c.x, y: c.y, id: e.id }); }
      }
      const done = sim.players.every((e) => e.finishT != null || (!e.isHuman && false));
      const humans = sim.players.filter((e) => e.isHuman);
      const humansDone = humans.length && humans.every((e) => e.finishT != null);
      if (done || timer(sim, dt) || (this.firstT != null && sim.t - this.firstT > 14) || (humansDone && sim.t - Math.max(...humans.map((h) => h.finishT)) > 4)) {
        const rest = sim.players.filter((e) => e.finishT == null).sort((a, b) => this.progress(b) - this.progress(a));
        rest.forEach((e) => { e.place = this.order.length + rest.indexOf(e) + 1; });
        const w = this.order[0] || rest[0];
        sim.finish(w ? w.team : null, { places: sim.players.map((e) => e.place) }); return;
      }
      const ranked = [...sim.players].sort((a, b) => (b.finishT != null ? 1e6 - b.finishT : this.progress(b)) - (a.finishT != null ? 1e6 - a.finishT : this.progress(a)));
      sim.hud = { timer: Math.max(0, sim.timeLeft), mode: 'race', rank: ranked.map((e) => e.id), cps: this.cps.length };
    },
    aiGoal(sim, e) { const c = this.cps[Math.min(e.cp, this.cps.length - 1)]; return { x: c.x + 1.5, y: sim.arena.marks.start.y + Math.sin(sim.t * 0.5 + e.slotIndex) * 2, r: 1, prio: 3 }; },
  };
}

// =============================================================================
// PvE: Wellen, Bosse, Missionen, Endlos
// =============================================================================
const MINIONS = {
  grunt: { name: 'Rempler', hp: 3800, speed: 3.4, dmg: 650, rate: 0.9, r: 0.45, color: 0xd96b4a },
  shooter: { name: 'Schütze', hp: 2800, speed: 2.7, dmg: 480, rate: 1.4, r: 0.45, range: 7.5, color: 0x6b9ad9 },
  brute: { name: 'Koloss', hp: 11000, speed: 2.3, dmg: 1250, rate: 1.2, r: 0.8, color: 0x7a4ad9, big: 1.6 },
  bomber: { name: 'Bomber', hp: 2300, speed: 4.5, dmg: 1700, rate: 99, r: 0.45, color: 0xffb020 },
  mage: { name: 'Magier', hp: 3200, speed: 2.5, dmg: 850, rate: 2.4, r: 0.45, range: 8.5, color: 0xc060ff },
};
function spawnMinion(sim, type, x, y, scale, o = {}) {
  const M = MINIONS[type];
  const e = makeObjEnt(sim, { kind: 'minion', team: 1, x, y, hp: M.hp * scale, r: M.r, name: M.name, dmg: M.dmg * (0.7 + 0.3 * scale), rate: M.rate, speed: M.speed, range: M.range || 1.2, color: M.color, big: M.big || 1 });
  e.mtype = type; e.scale = scale; e.path = null; e.pathT = Math.random() * 0 + sim.rng.next() * 0.4;
  sim.addEnt(e); ev(sim, { k: 'spawn', x, y });
  return e;
}
function edgePoint(sim) {
  const a = sim.arena; const side = sim.rng.int(3);
  const p = side === 0 ? { x: a.w - 2.5, y: sim.rng.range(3, a.h - 3) } : side === 1 ? { x: sim.rng.range(a.w * 0.5, a.w - 3), y: 2.5 } : { x: sim.rng.range(a.w * 0.5, a.w - 3), y: a.h - 2.5 };
  return nearestFree(a, p.x, p.y, 0.5);
}

function pve(sim, o) {
  const kind = o.pve || 'waves';
  const diff = o.scale || 1;
  const m = {
    id: 'pve', aiPrefersObj: false,
    init() {
      sim.cfg.spawnMode = 'team'; const a = sim.arena;
      sim.players.forEach((e) => { e.team = 0; });
      sim.timeLeft = o.time ?? (kind === 'boss' ? 240 : kind === 'rush' ? 420 : kind === 'endless' ? 99999 : 480);
      sim.wave = 0; sim.waveRewards = []; this.breakT = 4; this.rev = new Map(); sim.score = [0, 0]; this.bossIdx = 0; this.surviveT = 0; this.spawnT = 3; sim.stats.minionKills = 0;
      sim.bossDmgMul = (kind === 'boss' || kind === 'rush' || o.boss) ? 14 : 1;
      if (kind === 'boss' || kind === 'rush' || o.boss) this.spawnBoss(o.boss || 'robot');
      if (o.objective === 'defend') { const c = makeObjEnt(sim, { kind: 'safe', team: 0, x: a.w * 0.3, y: a.h / 2, hp: 36000, r: 1, name: 'Kern' }); sim.addEnt(c); this.core = c; clearCircle(a, c.x, c.y, 2); }
      if (o.objective === 'collect') { this.need = o.need || 12; this.got = 0; for (let i = 0; i < this.need; i++) { const p = freeSpot(sim, { x0: a.w * 0.25, x1: a.w - 3 }); dropPickup(sim, 'coin', p.x, p.y, { pop: 0, delay: 0 }); } }
      if (o.objective === 'reach') { this.exit = { type: 'zone', x: a.w - 4, y: a.h / 2, r: 2.2, owner: 0, prog: 0, cnt: [0, 0] }; clearCircle(a, this.exit.x, this.exit.y, 2.4); sim.objs.push(this.exit); }
      if (kind === 'waves' || kind === 'endless' || o.objective === 'defend') { if (!sim.bossDmgMul || sim.bossDmgMul === 1) sim.bossDmgMul = 1; }
    },
    respawnTime: () => Infinity,
    attackOverride: undefined,
    spawnBoss(key) {
      const B = BOSSES[key] || BOSSES.robot; const a = sim.arena;
      const hp = Math.round(B.hp * (o.bossHp || 1));
      const e = makeObjEnt(sim, { kind: 'boss', team: 1, x: a.w * 0.72, y: a.h / 2, hp, r: B.r, name: B.name, big: B.r, color: B.color, boss: B });
      e.cdB = 3; e.phase = 0; e.charge = null; e.enraged = false; sim.addEnt(e); this.boss = e; sim.boss = e;
      ev(sim, { k: 'banner', text: 'Boss: ' + B.name });
    },
    onKill(sim, v, k) {
      if (v.kind === 'minion') { sim.stats.minionKills++; if (sim.rng.next() < 0.18) dropPickup(sim, sim.rng.pick(['heal', 'speed', 'power']), v.x, v.y, { pop: 2, life: 14 }); if (k) k.stats.score += 0.1; }
      if (v.kind === 'boss') { ev(sim, { k: 'bossdown', x: v.x, y: v.y }); }
    },
    pickup(sim, e, pk) { if (pk.kind === 'coin' && o.objective === 'collect') { this.got++; e.stats.score += 0.2; return true; } return undefined; },
    waveList(n) {
      const L = []; for (let i = 0; i < 3 + n; i++) L.push('grunt');
      if (n >= 2) for (let i = 0; i < Math.floor(n / 2) + 1; i++) L.push('shooter');
      if (n >= 3) for (let i = 0; i < Math.floor(n / 3); i++) L.push('brute');
      if (n >= 4) for (let i = 0; i < Math.floor(n / 2); i++) L.push('bomber');
      if (n >= 5) for (let i = 0; i < Math.floor((n - 2) / 3); i++) L.push('mage');
      return L;
    },
    update(sim, dt) {
      const a = sim.arena;
      // Wiederbelebung
      for (const e of sim.players) {
        if (e.alive) { this.rev.delete(e.id); continue; }
        const helper = sim.players.find((h) => h.alive && h !== e && dist(h.x, h.y, e.x, e.y) < 1.9);
        let r = this.rev.get(e.id) || 0; r = helper ? r + dt : Math.max(0, r - dt * 0.5); this.rev.set(e.id, r); e.reviveProg = r / 3;
        if (r >= 3) { e.alive = true; e.hp = e.maxHp * 0.5; e.spawnProt = 1.5; this.rev.delete(e.id); e.reviveProg = 0; ev(sim, { k: 'revive', x: e.x, y: e.y, id: e.id }); ev(sim, { k: 'banner', text: e.name + ' wurde wiederbelebt!' }); }
      }
      const alive = sim.players.filter((e) => e.alive).length;
      if (!alive) { sim.finish(1, { wave: sim.wave, fail: true, kills: sim.stats.minionKills }); return; }
      if (this.core && this.core.hp <= 0) { sim.finish(1, { wave: sim.wave, fail: true }); return; }
      const enemies = sim.ents.filter((e) => e.alive && e.team === 1 && (e.kind === 'minion' || e.kind === 'boss')).length;
      sim.timeLeft -= dt; sim.score = [sim.wave, sim.stats.minionKills];
      let win = false;
      if (kind === 'boss' || kind === 'rush') {
        const b = this.boss;
        if (b && !b.alive) {
          if (kind === 'rush' && this.bossIdx < 2) { this.bossIdx++; const keys = o.rushList || ['robot', 'dragon', 'giant']; for (const e of sim.players) if (e.alive) heal(sim, e, e, e.maxHp * 0.5); for (const e of sim.ents) if (e.kind === 'minion') e.alive = false; this.spawnBoss(keys[this.bossIdx % keys.length]); sim.wave = this.bossIdx; sim.waveRewards.push({ wave: this.bossIdx, coins: 120 * this.bossIdx }); }
          else win = true;
        }
        if (b && b.alive && b.minionsNeeded) { }
      } else if (o.objective === 'collect') { if (this.got >= this.need) win = true; this.contSpawn(sim, dt, 7, 'grunt'); }
      else if (o.objective === 'reach') { if (sim.players.some((e) => e.alive && dist(e.x, e.y, this.exit.x, this.exit.y) < this.exit.r)) win = true; this.contSpawn(sim, dt, 5.5, ['grunt', 'shooter']); }
      else if (o.objective === 'survive' || o.objective === 'defend') { this.surviveT += dt; this.contSpawn(sim, dt, 5, ['grunt', 'shooter', 'brute', 'bomber']); if (this.surviveT >= (o.surviveTime || 90)) win = true; }
      else { // Wellen
        this.waveT = (this.waveT || 0);
        if (enemies === 0 && this.pending === 0 && sim.wave > 0 && !this.waveCleared) { this.waveCleared = true; this.breakT = 5; const r = { wave: sim.wave, coins: 20 + sim.wave * 12, gems: sim.wave % 5 === 0 ? 2 : 0 }; sim.waveRewards.push(r); ev(sim, { k: 'waveclear', wave: sim.wave, reward: r }); for (const e of sim.players) if (e.alive) heal(sim, e, e, e.maxHp * 0.25); }
        if (sim.wave > 0 && !this.waveCleared && this.pending > 0) { this.sT = (this.sT || 0) - dt; if (this.sT <= 0) { this.sT = 0.45; const t = this.queue.shift(); this.pending--; const p = edgePoint(sim); spawnMinion(sim, t, p.x, p.y, (1 + 0.12 * sim.wave) * diff); } }
        if (this.waveCleared || sim.wave === 0) {
          this.breakT -= dt;
          if (this.breakT <= 0 && !(kind === 'waves' && sim.wave >= (o.maxWave || 10))) { sim.wave++; this.waveCleared = false; this.queue = this.waveList(sim.wave); this.pending = this.queue.length; this.sT = 0; ev(sim, { k: 'banner', text: 'Welle ' + sim.wave }); }
          else if (this.breakT <= 0 && kind === 'waves' && sim.wave >= (o.maxWave || 10)) win = true;
        }
      }
      if (win) { sim.finish(0, { wave: sim.wave, boss: kind === 'boss' || kind === 'rush', time: sim.t, kills: sim.stats.minionKills, deaths: sim.players.reduce((s, e) => s + e.stats.deaths, 0), hpLeft: Math.round(sim.players.reduce((s, e) => s + (e.alive ? e.hp / e.maxHp : 0), 0) / sim.players.length * 100) }); return; }
      if (sim.timeLeft <= 0) { sim.finish(kind === 'endless' ? 0 : 1, { wave: sim.wave, fail: kind !== 'endless', kills: sim.stats.minionKills }); return; }
      sim.hud = { timer: Math.max(0, sim.timeLeft), mode: 'pve', wave: sim.wave, maxWave: kind === 'waves' ? (o.maxWave || 10) : null, enemies, boss: this.boss && this.boss.alive ? { hp: this.boss.hp, max: this.boss.maxHp, name: this.boss.name, phase: this.boss.phase } : null, pve: kind, objective: o.objective, got: this.got, need: this.need, surviveLeft: o.surviveTime ? Math.max(0, o.surviveTime - this.surviveT) : null, kills: sim.stats.minionKills, core: this.core ? this.core.hp / this.core.maxHp : null, wavePending: this.pending };
    },
    pending: 0, queue: [],
    contSpawn(sim, dt, every, types) {
      this.spawnT -= dt; if (this.spawnT > 0) return; this.spawnT = every * Math.max(0.5, 1 - sim.t / 500);
      if (sim.ents.filter((e) => e.kind === 'minion' && e.alive).length > 14) return;
      const t = Array.isArray(types) ? sim.rng.pick(types) : types; const p = edgePoint(sim); spawnMinion(sim, t, p.x, p.y, (1 + sim.t / 220) * diff);
    },
    // Minion-KI
    updateMinion(sim, e, dt) {
      const M = MINIONS[e.mtype]; e.cd -= dt; e.pathT -= dt;
      let tgt = null, bd = 1e9;
      for (const p of sim.ents) { if (!p.alive || p.team !== 0 || p.noTarget || p.air) continue; if (p.kind === 'brawler' && !sim.visibleFor(1, p) && dist(p.x, p.y, e.x, e.y) > 4) continue; const d = dist(p.x, p.y, e.x, e.y) - (p.kind === 'safe' ? 1.5 : 0); if (d < bd) { bd = d; tgt = p; } }
      if (!tgt || e.stunT > 0) return;
      const ranged = M.range && M.range > 2; const hold = ranged ? M.range * 0.75 : e.r + tgt.r + 0.3;
      const sp = e.speed * (e.slowT > 0 ? e.slowM : 1);
      if (bd > hold) {
        let gx = tgt.x, gy = tgt.y;
        if (!los(sim.arena, e.x, e.y, tgt.x, tgt.y, SOLID)) { if (e.pathT <= 0 || !e.wp) { e.pathT = 0.4; e.wp = bfsNext(sim.arena, e.x, e.y, tgt.x, tgt.y, 5) || { x: tgt.x, y: tgt.y }; } gx = e.wp.x; gy = e.wp.y; }
        const d = Math.hypot(gx - e.x, gy - e.y) || 1; const nx = e.x + (gx - e.x) / d * sp * dt, ny = e.y + (gy - e.y) / d * sp * dt;
        if (!collides(sim.arena, nx, e.y, e.r)) e.x = nx; if (!collides(sim.arena, e.x, ny, e.r)) e.y = ny;
      }
      e.face = Math.atan2(tgt.y - e.y, tgt.x - e.x);
      if (e.mtype === 'bomber') { if (bd < 1.1) { explode(sim, e.x, e.y, 2.1, e.dmg, e, 1, { color: 0xffb020 }); e.alive = false; } return; }
      if (e.cd <= 0) {
        if (ranged && bd < M.range && sim.los(e.x, e.y, tgt.x, tgt.y)) {
          e.cd = M.rate; const ang = Math.atan2(tgt.y - e.y, tgt.x - e.x);
          if (e.mtype === 'mage') { const p = spawnProj(sim, e, { ang, x: e.x, y: e.y, speed: 9, r: 0.3, dmg: e.dmg, range: bd, kind: 'lob', splash: 1.5, color: 0xc060ff, lob: { sx: e.x, sy: e.y, tx: tgt.x, ty: tgt.y, t: 0, T: Math.max(0.4, bd / 9) } }); ev(sim, { k: 'marker', x: tgt.x, y: tgt.y, r: 1.5, t: p.lob.T, team: 1 }); }
          else spawnProj(sim, e, { ang, x: e.x, y: e.y, speed: 11, r: 0.28, dmg: e.dmg, range: M.range + 1, kind: 'bullet', color: M.color });
          e.anim.atk = 0.25;
        } else if (!ranged && bd < hold + 0.4) { e.cd = M.rate; dealDamage(sim, null, tgt, e.dmg, { noCharge: true, noCrit: true }); knock(tgt, tgt.x - e.x, tgt.y - e.y, 2); e.anim.atk = 0.25; ev(sim, { k: 'swing', x: e.x, y: e.y, ang: e.face, range: 1.2, arc: 2, c: M.color }); }
      }
    },
    // Boss-KI
    updateBoss(sim, b, dt) {
      const B = b.boss; const D = 900 * (o.bossDmg || 1);
      const hpR = b.hp / b.maxHp; const ph = hpR > 0.66 ? 0 : hpR > 0.33 ? 1 : 2;
      if (ph !== b.phase) { b.phase = ph; ev(sim, { k: 'banner', text: B.name + ': Phase ' + (ph + 1) + '!' }); ev(sim, { k: 'roar', x: b.x, y: b.y }); b.cdB = 1.2; for (const p of sim.players) if (p.alive) { knock(p, p.x - b.x, p.y - b.y, 9); } if (ph >= 1) this.patSummon(b, 2 + ph); }
      b.cdB -= dt;
      let tgt = null, bd = 1e9; for (const p of sim.players) if (p.alive) { const d = dist(p.x, p.y, b.x, b.y); if (d < bd) { bd = d; tgt = p; } }
      if (!tgt) return;
      if (b.charge) {
        const C = b.charge; C.t -= dt; const nx = b.x + C.dx * 10 * dt, ny = b.y + C.dy * 10 * dt;
        if (!collides(sim.arena, nx, ny, b.r * 0.55)) { b.x = nx; b.y = ny; } else C.t = 0;
        for (const p of sim.players) if (p.alive && !C.hit.has(p.id) && dist(p.x, p.y, b.x, b.y) < b.r + 0.6) { C.hit.add(p.id); dealDamage(sim, b, p, D * 2.2, { noCharge: true }); knock(p, C.dx, C.dy, 10); applyStatus(p, 'stun', { t: 0.5 }); }
        if (C.t <= 0) b.charge = null; return;
      }
      b.face = Math.atan2(tgt.y - b.y, tgt.x - b.x);
      const sp = 1.1 + ph * 0.35;
      if (bd > b.r + 3) { const nx = b.x + Math.cos(b.face) * sp * dt, ny = b.y + Math.sin(b.face) * sp * dt; if (!collides(sim.arena, nx, ny, b.r * 0.55)) { b.x = nx; b.y = ny; } }
      if (b.cdB <= 0) { const pats = B.patterns[ph]; b.patI = ((b.patI ?? -1) + 1) % pats.length; this['pat_' + pats[b.patI]]?.(b, tgt, D, ph); b.cdB = 3.1 - ph * 0.55; b.anim.atk = 0.5; }
    },
    pat_ring(b, t, D, ph) { const n = 14 + ph * 5; const off = sim.rng.next() * TAU; for (let i = 0; i < n; i++) spawnProj(sim, b, { ang: off + (i / n) * TAU, x: b.x, y: b.y, speed: 7 + ph, r: 0.34, dmg: D * 0.75, range: 15, kind: 'bullet', color: b.boss.proj }); ev(sim, { k: 'ring', x: b.x, y: b.y, r: 3, c: b.boss.proj }); },
    pat_spiral(b, t, D, ph) { const n = 26 + ph * 8; for (let i = 0; i < n; i++) sim.timers.push({ t: i * 0.09, fn: () => { if (!b.alive) return; spawnProj(sim, b, { ang: i * 0.55, x: b.x, y: b.y, speed: 7.5, r: 0.3, dmg: D * 0.6, range: 14, kind: 'bullet', color: b.boss.proj }); } }); },
    pat_slam(b, t, D, ph) { for (let k = 0; k < 1 + ph; k++) { const tx = t.x + (k ? (sim.rng.next() - 0.5) * 5 : 0), ty = t.y + (k ? (sim.rng.next() - 0.5) * 5 : 0); ev(sim, { k: 'marker', x: tx, y: ty, r: 2.8, t: 1.0, team: 1 }); sim.timers.push({ t: 1.0, fn: () => { if (b.alive) explode(sim, tx, ty, 2.8, D * 2.0, b, 1, { color: b.boss.proj, big: 1, knock: 6 }); } }); } },
    pat_meteor(b, t, D, ph) { const n = 6 + ph * 3; for (let i = 0; i < n; i++) { const tx = clamp(t.x + (sim.rng.next() - 0.5) * 10, 2, sim.arena.w - 2), ty = clamp(t.y + (sim.rng.next() - 0.5) * 10, 2, sim.arena.h - 2); ev(sim, { k: 'marker', x: tx, y: ty, r: 1.7, t: 0.9 + i * 0.12, team: 1 }); sim.timers.push({ t: 0.9 + i * 0.12, fn: () => { if (b.alive) { ev(sim, { k: 'meteor', x: tx, y: ty }); explode(sim, tx, ty, 1.7, D * 1.4, b, 1, { color: b.boss.proj, knock: 3 }); } } }); } },
    pat_charge(b, t) { const l = Math.hypot(t.x - b.x, t.y - b.y) || 1; b.charge = { dx: (t.x - b.x) / l, dy: (t.y - b.y) / l, t: 1.1, hit: new Set() }; ev(sim, { k: 'roar', x: b.x, y: b.y }); },
    pat_summon(b, t, D, ph) { this.patSummon(b, 2 + ph); },
    patSummon(b, n) { const list = b.boss.minions || ['grunt', 'shooter']; for (let i = 0; i < n; i++) { const an = (i / n) * TAU; const q = nearestFree(sim.arena, b.x + Math.cos(an) * (b.r + 1), b.y + Math.sin(an) * (b.r + 1), 0.5); spawnMinion(sim, list[i % list.length], q.x, q.y, 1.0); } },
    pat_laser(b, t, D, ph) { const ang = Math.atan2(t.y - b.y, t.x - b.x); ev(sim, { k: 'marker', x: b.x + Math.cos(ang) * 6, y: b.y + Math.sin(ang) * 6, r: 1.4, t: 1.0, team: 1, line: { x: b.x, y: b.y, a: ang } }); sim.timers.push({ t: 1.0, fn: () => { if (b.alive) beam(sim, b, ang, 22, 1.5, D * 3, { sup: true }); } }); if (ph >= 2) sim.timers.push({ t: 1.5, fn: () => { if (b.alive) beam(sim, b, ang + 0.5, 22, 1.2, D * 2, { sup: true }); } }); },
    pat_heal(b) { b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.015); ev(sim, { k: 'heal', x: b.x, y: b.y, a: 0, id: b.id }); },
    pat_roar(b, t, D) { ev(sim, { k: 'roar', x: b.x, y: b.y }); explode(sim, b.x, b.y, 6, D * 1.1, b, 1, { color: b.boss.proj, knock: 8, stun: 0.4, big: 1 }); },
    aiGoal(sim, e) {
      if (this.core && this.core.alive) { const d = dist(e.x, e.y, this.core.x, this.core.y); if (d > 6) return { x: this.core.x, y: this.core.y, r: 3, prio: 0.8 }; }
      if (o.objective === 'collect') { let best = null, bd = 1e9; for (const p of sim.pickups) { const d = dist2(p.x, p.y, e.x, e.y); if (d < bd) { bd = d; best = p; } } if (best) return { x: best.x, y: best.y, r: 0.3, prio: 1.5 }; }
      if (o.objective === 'reach' && this.exit) return { x: this.exit.x, y: this.exit.y, r: 1.2, prio: 0.9 };
      // Verbündete wiederbeleben
      const down = sim.players.find((p) => !p.alive && p.team === e.team && p !== e);
      if (down && !sim.ents.some((m) => m.kind === 'minion' && m.alive && dist(m.x, m.y, down.x, down.y) < 5)) return { x: down.x, y: down.y, r: 1, prio: 1.6 };
      const boss = this.boss; if (boss && boss.alive) return { x: boss.x - 5, y: boss.y + (rankInTeam(sim, e) - 1) * 3, r: 3, prio: 0.6 };
      return { x: sim.arena.w * 0.4, y: sim.arena.h / 2, r: 4, prio: 0.3 };
    },
    aiAvoid(sim, x, y) { return false; },
  };
  return m;
}

// =============================================================================
// Training
// =============================================================================
function training(sim, o) {
  return {
    id: 'training',
    init() {
      sim.cfg.spawnMode = 'team'; sim.timeLeft = 99999; this.dummies = [];
      const a = sim.arena;
      const defs = [
        { hp: 6000, x: 0.62, y: 0.25 }, { hp: 12000, x: 0.7, y: 0.5 }, { hp: 30000, x: 0.78, y: 0.75 },
        { hp: 9000, x: 0.58, y: 0.5, path: { dx: 0, dy: 1, amp: 5, sp: 0.9 } }, { hp: 5000, x: 0.85, y: 0.5, path: { dx: 0, dy: 1, amp: 6.5, sp: 1.6 } },
      ];
      for (const d of defs) this.addDummy(d);
      sim.objs.push({ type: 'tip', text: 'Trainingsplatz' });
    },
    addDummy(d) {
      const a = sim.arena; const x = a.w * d.x, y = a.h * d.y;
      const e = makeObjEnt(sim, { kind: 'dummy', team: 1, x, y, hp: d.hp, r: 0.6 + Math.min(0.5, d.hp / 60000), name: 'Zielscheibe ' + d.hp / 1000 + 'k', big: 1 });
      e.dd = d; if (d.path) { e.path = { x, y, dx: d.path.dx, dy: d.path.dy }; e.pathAmp = d.path.amp; e.pathSp = d.path.sp; }
      sim.addEnt(e); this.dummies.push(e);
    },
    respawnTime: () => 2,
    onKill(sim, v) { if (v.kind === 'dummy') sim.timers.push({ t: 2.2, fn: () => { this.dummies.splice(this.dummies.indexOf(v), 1); this.addDummy(v.dd); } }); },
    update(sim, dt) {
      for (const e of sim.players) if (e.alive && e.isHuman) { if (o.freeSuper) e.superCh = 1; if (o.freeHyper) e.hyperCh = 1; e.ammo = Math.max(e.ammo, o.infAmmo ? 3 : e.ammo); }
      for (const d of this.dummies) if (d.alive && sim.t - d.lastDmgT > 4 && d.hp < d.maxHp) d.hp = Math.min(d.maxHp, d.hp + d.maxHp * 0.3 * dt);
      sim.hud = { mode: 'training', timer: 0, dps: this.dps(sim) };
    },
    dps(sim) { const h = sim.players.find((p) => p.isHuman); if (!h) return 0; this.dmgLog = this.dmgLog || []; const t = sim.t; if (this.lastDmg == null) this.lastDmg = h.stats.dmg; if (h.stats.dmg !== this.lastDmg) { this.dmgLog.push([t, h.stats.dmg - this.lastDmg]); this.lastDmg = h.stats.dmg; } while (this.dmgLog.length && t - this.dmgLog[0][0] > 4) this.dmgLog.shift(); return Math.round(this.dmgLog.reduce((s, x) => s + x[1], 0) / 4); },
    aiGoal() { return null; },
  };
}

export const ENGINES_B = { ball: ballMode, heist, siege, race, pve, training };
