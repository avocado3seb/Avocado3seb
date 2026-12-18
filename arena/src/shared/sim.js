// Autoritative Spielsimulation (läuft lokal im Browser, auf dem Host-Browser oder im Node-Server)
import { Rng, clamp, r2 } from './util.js';
import { getMap } from './maps.js';
import { World, rayBox, raySphere } from './collision.js';
import { Nav } from './nav.js';
import { MOVE, newBody, stepBody, eyeOf } from './movement.js';
import { WEAPONS, PRIMARIES, SECONDARIES, DEFAULT_LOADOUT, GUNGAME_ORDER, spreadDeg, pelletDir, damageAt } from './weapons.js';
import { MODES, DIFFS, MUTATORS, weeklyMutator } from './modes.js';
import { botThink } from './bots.js';

const runtimes = new Map();
export function getRuntime(id) {
  let r = runtimes.get(id);
  if (!r) {
    const map = getMap(id); const world = new World(map.boxes, map.bounds);
    r = { map, world, _nav: null, get nav() { return this._nav || (this._nav = new Nav(world)); } };
    runtimes.set(id, r);
  }
  return r;
}
export const FL = { ALIVE: 1, CROUCH: 2, SLIDE: 4, SPRINT: 8, GROUND: 16, ADS: 32, RELOAD: 64, FLAG: 128, PROT: 256 };
const BOT_NAMES = ['Rusty', 'Pixel', 'Nova', 'Echo', 'Jinx', 'Bolt', 'Mango', 'Tango', 'Blitz', 'Cobra', 'Pepper', 'Zephyr', 'Onyx', 'Ember', 'Orbit', 'Sage', 'Fable', 'Comet', 'Dash', 'Lumen', 'Kiwi', 'Rocket', 'Pesto', 'Quartz', 'Hazel', 'Turbo', 'Mochi', 'Vega'];
const REGEN_DELAY = 4.5, REGEN_RATE = 22;

export class Sim {
  /** o: {mapId, modeId, opt:{size, bots, diff, mutator, scoreLimit, timeLimit, seed, rankDiff}} */
  constructor(o) {
    this.rt = getRuntime(o.mapId); this.map = this.rt.map; this.world = this.rt.world;
    this.mode = MODES[o.modeId] || MODES.tdm; this.opt = Object.assign({ size: this.mode.size, bots: true, diff: 1, mutator: 'none', seed: (Math.random() * 1e9) | 0 }, o.opt || {});
    if (this.mode.weekly && this.opt.mutator === 'none') this.opt.mutator = weeklyMutator();
    this.mut = MUTATORS[this.opt.mutator] || MUTATORS.none;
    this.rng = new Rng(this.opt.seed);
    this.players = new Map(); this.nextId = 1; this.t = 0; this.tick = 0; this.events = [];
    this.teamScore = [0, 0]; this.roundWins = [0, 0]; this.round = 0;
    this.phase = 'freeze'; this.phaseT = this.mode.freeze || 0; this.timeLeft = this.opt.timeLimit ?? this.mode.time;
    this.scoreLimit = this.opt.scoreLimit ?? (this.mode.score ? this.mode.score(this.opt.size) : 0);
    this.roundsToWin = this.opt.rounds ?? this.mode.rounds ?? 0;
    this.over = false; this.result = null; this.botNames = this.rng.shuffle([...BOT_NAMES]);
    this.lastSpawn = new Map(); this.snapEvery = 3;
    this.flags = this.map.pts.flags ? this.map.pts.flags.map((f, i) => ({ t: i, x: f.x, z: f.z, y: 0, state: 'base', carrier: 0, drop: 0 })) : [];
    this.hill = { owner: -1, contested: false, pts: [0, 0] };
    this.wave = 0; this.waveLeft = 0; this.waveSpawned = 0; this.spawnCd = 0;
    this.aim = { score: 0, kills: 0, spawnCd: 0 };
    this.cps = this.map.checkpoints;
    this.startedAt = 0; this.dummyIds = [];
    if (this.mode.type === 'range' || this.mode.type === 'aim') this.initDummies();
    if (this.mode.type === 'elim') this.round = 1;
  }
  ev(o) { this.events.push(o); return o; }
  drain() { const e = this.events; this.events = []; return e; }
  get capacity() { return this.mode.teams ? this.opt.size * 2 : this.opt.size; }
  humans() { return [...this.players.values()].filter((p) => !p.bot); }
  list() { return [...this.players.values()]; }
  real() { return this.list().filter((p) => !p.dummy); }

  // ---------------------------------------------------------------- Spieler
  makePlayer(o) {
    const id = this.nextId++;
    const hp = this.mut.hp || 100;
    const p = Object.assign(newBody(), {
      id, name: o.name, team: o.team ?? 0, bot: !!o.bot, dummy: o.dummy || null, diff: DIFFS[clamp(o.diff ?? this.opt.diff, 0, 3)], uid: o.uid || '', loadout: o.loadout || DEFAULT_LOADOUT, cos: o.cos || {},
      alive: false, hp, maxHp: hp, weapons: [], cur: 0, nextFire: 0, reloadEnd: 0, burstN: 0, bloom: 0, ads: false, emote: 0, emoteT: 0,
      kills: 0, deaths: 0, assists: 0, pts: 0, mscore: 0, damage: 0, shots: 0, hits: 0, heads: 0, streak: 0, bestStreak: 0, respawnAt: 0, prot: 0, regenAt: 0, dmgFrom: {}, hist: [],
      lastSt: this.t, budget: 3, lvl: 0, cp: 0, flag: false, finished: 0, joinAt: this.t, lastInput: this.t, ping: 0, out: false, spawned: false, hasFlag: -1,
    });
    this.players.set(id, p);
    return p;
  }
  addPlayer(o) {
    if (o.team === undefined && this.mode.teams) o.team = this.pickTeam();
    if (!this.mode.teams && !o.dummy) o.team = 0;
    if (this.mode.type === 'survival' && !o.bot) o.team = 0;
    const p = this.makePlayer(o);
    this.ev({ t: 'join', id: p.id, name: p.name, team: p.team, bot: p.bot });
    if (this.phase === 'live' && this.mode.type !== 'elim' && this.mode.type !== 'survival') this.spawn(p);
    else if (this.phase === 'freeze') this.spawn(p);
    return p;
  }
  removePlayer(id) {
    const p = this.players.get(id); if (!p) return;
    if (p.hasFlag >= 0) this.dropFlag(p);
    this.players.delete(id); this.ev({ t: 'leave', id });
    if (this.phase === 'live') this.checkRoundEnd();
  }
  pickTeam() {
    const c = [0, 0], h = [0, 0];
    for (const p of this.players.values()) { if (p.dummy) continue; c[p.team]++; if (!p.bot) h[p.team]++; }
    if (this.mode.type === 'survival') return 0;
    if (h[0] !== h[1]) return h[0] < h[1] ? 0 : 1;
    if (c[0] !== c[1]) return c[0] < c[1] ? 0 : 1;
    return this.rng.chance(0.5) ? 0 : 1;
  }
  /** Bots auffüllen bzw. überzählige entfernen */
  fillBots() {
    const m = this.mode; if (!this.opt.bots || m.training || m.type === 'survival' || m.type === 'parkour') return;
    const cap = this.capacity;
    const real = this.list().filter((p) => !p.dummy);
    if (m.teams) {
      for (let t = 0; t < 2; t++) {
        let mine = real.filter((p) => p.team === t);
        while (mine.length > this.opt.size) { const b = mine.find((p) => p.bot); if (!b) break; this.removePlayer(b.id); mine = mine.filter((p) => p !== b); }
        for (let n = mine.length; n < this.opt.size; n++) this.addBot(t);
      }
    } else {
      let cur = real.length;
      while (cur > cap) { const b = real.find((p) => p.bot && this.players.has(p.id)); if (!b) break; this.removePlayer(b.id); cur--; }
      for (; cur < cap; cur++) this.addBot(0);
    }
  }
  addBot(team) {
    const name = this.botNames.length ? this.botNames.pop() : 'Bot' + this.nextId;
    let d = this.opt.diff; if (this.opt.rankDiff !== undefined) d = this.opt.rankDiff;
    return this.addPlayer({ name, bot: true, team, diff: d, loadout: this.botLoadout(), cos: { char: 'bot' + (this.rng.int(1, 6)), tint: this.rng.int(0, 5) } });
  }
  botLoadout() {
    const big = this.map.W * this.map.D > 7000;
    let pr = PRIMARIES.filter((w) => big || w.cls !== 'sniper');
    return { primary: this.rng.pick(pr).id, secondary: this.rng.pick(SECONDARIES).id, melee: 'knife' };
  }
  initDummies() {
    const t = this.map.targets;
    if (this.mode.type === 'range') {
      for (const tg of t) { const d = this.makePlayer({ name: tg.kind === 'strafe' ? 'Ziel (bewegt)' : tg.kind === 'pop' ? 'Ziel (Pop-up)' : 'Ziel', bot: true, team: 1, dummy: tg.kind }); d.home = { x: tg.x, z: tg.z, y: 0 }; d.sp = 1.1; d.amp = tg.range || 5; d.phase0 = this.rng.range(0, 6); this.dummyIds.push(d.id); }
    }
  }

  // ---------------------------------------------------------------- Waffen & Spawn
  weaponsFor(p) {
    const L = p.loadout || DEFAULT_LOADOUT, ok = (id) => WEAPONS[id] ? id : null, m = this.mode;
    let ids;
    switch (m.loadout) {
      case 'sniper': { const pr = WEAPONS[L.primary]; ids = [pr && (pr.cls === 'sniper' || pr.cls === 'dmr') ? pr.id : 'kestrel', 'knife']; break; }
      case 'pistol': { const s = WEAPONS[L.secondary]; ids = [s && s.slot === 'secondary' ? s.id : 'pocket9', 'knife']; break; }
      case 'melee': ids = ['knife']; break;
      case 'random': ids = [this.rng.pick(PRIMARIES).id, this.rng.pick(SECONDARIES).id, 'knife']; break;
      case 'gungame': ids = [GUNGAME_ORDER[Math.min(p.lvl, GUNGAME_ORDER.length - 1)]]; break;
      default: ids = [ok(L.primary), ok(L.secondary), ok(L.melee) || 'knife'].filter(Boolean);
    }
    if (p.dummy) ids = ['knife'];
    return ids.map((id) => ({ id, mag: WEAPONS[id].mag }));
  }
  giveWeapons(p, notify = true) {
    p.weapons = this.weaponsFor(p); p.cur = 0; p.reloadEnd = 0; p.nextFire = this.t + WEAPONS[p.weapons[0].id].equip; p.burstN = 0;
    if (notify) this.ev({ t: 'weapons', to: p.id, w: p.weapons.map((x) => x.id), cur: p.cur });
  }
  spawnPoint(p) {
    const m = this.map, teamed = this.mode.teams;
    let cands = m.spawns.filter((s) => !teamed || s.t === p.team || this.mode.type === 'parkour');
    if (!cands.length) cands = m.spawns;
    if (this.mode.type === 'survival' && p.team === 1) cands = m.spawns.filter((s) => s.t === 1);
    const enemies = this.list().filter((q) => q.alive && q.id !== p.id && (!teamed || q.team !== p.team));
    const others = this.list().filter((q) => q.alive && q.id !== p.id);
    let best = null, bs = -1e9;
    for (const s of cands) {
      let md = 60; for (const q of enemies) md = Math.min(md, Math.hypot(q.x - s.x, q.z - s.z));
      let blocked = false; for (const q of others) if (Math.abs(q.x - s.x) < 1 && Math.abs(q.z - s.z) < 1) { blocked = true; break; }
      if (blocked) continue;
      const age = this.t - (this.lastSpawn.get(s) ?? -99);
      const sc = md + this.rng.range(0, 10) - (age < 3 ? 25 : 0);
      if (sc > bs) { bs = sc; best = s; }
    }
    best = best || this.rng.pick(cands); this.lastSpawn.set(best, this.t);
    return best;
  }
  spawn(p, at) {
    const s = at || this.spawnPoint(p);
    p.x = s.x; p.y = s.y; p.z = s.z; p.yaw = s.yaw || 0; p.pitch = 0; p.vx = p.vy = p.vz = 0; p.crouch = false; p.slide = 0; p.h = MOVE.hStand; p.onGround = true; p.fall = 0;
    p.hp = p.maxHp; p.alive = true; p.spawned = true; p.prot = this.mode.training || this.mode.type === 'elim' ? 0 : 1.6; p.dmgFrom = {}; p.hist.length = 0; p.ads = false; p.out = false; p.emote = 0;
    p.budget = 3; p.lastSt = this.t; p.regenAt = this.t;
    if (p.ai) p.ai = null;
    this.giveWeapons(p);
    this.ev({ t: 'spawn', id: p.id, x: r2(p.x), y: r2(p.y), z: r2(p.z), yaw: r2(p.yaw), hp: p.hp });
  }

  // ---------------------------------------------------------------- Eingaben (Menschen)
  /** Zustand vom Client prüfen/übernehmen. s: {x,y,z,yaw,pitch,fl} */
  applyState(id, s) {
    const p = this.players.get(id); if (!p || p.bot) return;
    p.lastInput = this.t; const fl = s.fl | 0;
    if (!Number.isFinite(s.x + s.y + s.z + s.yaw + s.pitch)) return;
    p.yaw = s.yaw; p.pitch = clamp(s.pitch, -1.57, 1.57); p.ads = !!(fl & FL.ADS); p.sprint = !!(fl & FL.SPRINT);
    if (!p.alive) return;
    if (this.phase === 'freeze' && !this.mode.training) return; // eingefroren
    const dt = clamp(this.t - p.lastSt, 0.004, 0.5); p.lastSt = this.t;
    p.budget = Math.min(3.5, p.budget + dt * 15.5);
    const dx = s.x - p.x, dz = s.z - p.z, dy = s.y - p.y, dh = Math.hypot(dx, dz);
    const crouch = !!(fl & (FL.CROUCH | FL.SLIDE)); const hh = crouch ? MOVE.hCrouch : MOVE.hStand;
    const bad = dh > p.budget + 0.4 || Math.abs(dy) > 46 * dt + 1.5 || this.world.overlaps(s.x, s.y, s.z, MOVE.radius - 0.06, hh - 0.12) || s.x < this.map.bounds.minX - 1 || s.x > this.map.bounds.maxX + 1 || s.z < this.map.bounds.minZ - 1 || s.z > this.map.bounds.maxZ + 1;
    if (bad) { this.ev({ t: 'tp', to: p.id, x: r2(p.x), y: r2(p.y), z: r2(p.z) }); return; }
    p.budget -= dh;
    p.vx = dx / dt; p.vz = dz / dt; p.x = s.x; p.y = s.y; p.z = s.z; p.crouch = !!(fl & FL.CROUCH); p.slide = fl & FL.SLIDE ? 1 : 0; p.onGround = !!(fl & FL.GROUND); p.h = hh;
    p.hist.push([this.t, p.x, p.y, p.z, hh]); if (p.hist.length > 24) p.hist.shift();
    if (p.y < this.map.killY) this.fellOff(p);
  }
  fellOff(p) {
    if (this.mode.type === 'parkour') { const c = this.cps[p.cp] || this.cps[0]; p.x = c.x; p.y = c.y; p.z = c.z; p.vx = p.vy = p.vz = 0; this.ev({ t: 'tp', to: p.id, x: r2(c.x), y: r2(c.y), z: r2(c.z) }); return; }
    this.damage(p, null, 9999, null, 'body', null);
  }
  switchWeapon(id, i) {
    const p = this.players.get(id); if (!p || !p.alive || i === p.cur || !p.weapons[i]) return;
    p.cur = i; p.reloadEnd = 0; p.burstN = 0; p.nextFire = Math.max(p.nextFire, this.t) + 0.0; p.nextFire = this.t + WEAPONS[p.weapons[i].id].equip;
    this.ev({ t: 'sw', id, i });
  }
  reload(id) {
    const p = this.players.get(id); if (!p || !p.alive) return; const ws = p.weapons[p.cur]; if (!ws) return; const w = WEAPONS[ws.id];
    if (w.slot === 'melee' || ws.mag >= w.mag || p.reloadEnd > 0) return;
    p.reloadEnd = this.t + w.reload; this.ev({ t: 'reload', id, w: w.id });
  }
  emote(id, e) { const p = this.players.get(id); if (!p || !p.alive) return; p.emote = e | 0; p.emoteT = this.t + 4; this.ev({ t: 'emote', id, e: p.emote }); }
  /** Testarena: beliebige Waffe nehmen */
  give(id, wid, force = false) {
    const p = this.players.get(id); if (!p || !WEAPONS[wid] || (!force && !this.mode.training)) return; const w = WEAPONS[wid];
    const slot = w.slot === 'primary' ? 0 : w.slot === 'secondary' ? 1 : 2;
    const arr = ['primary', 'secondary', 'melee'].map((s) => p.weapons.find((x) => WEAPONS[x.id].slot === s));
    arr[slot] = { id: wid, mag: w.mag }; p.weapons = arr.filter(Boolean); p.cur = p.weapons.findIndex((x) => x.id === wid); p.reloadEnd = 0; p.nextFire = this.t + w.equip;
    this.ev({ t: 'weapons', to: id, w: p.weapons.map((x) => x.id), cur: p.cur });
  }

  // ---------------------------------------------------------------- Schießen
  /** Schuss eines Menschen (m: {seed,o,d,rt}) */
  fire(id, m) {
    const p = this.players.get(id); if (!p || !p.alive) return;
    if (this.phase === 'freeze' && !this.mode.training) return; if (this.phase !== 'live' && this.phase !== 'freeze') return;
    const eye = [p.x, eyeOf(p), p.z];
    let o = m.o && Number.isFinite(m.o[0] + m.o[1] + m.o[2]) ? m.o : eye;
    if (Math.hypot(o[0] - eye[0], o[1] - eye[1], o[2] - eye[2]) > 2.2) o = eye;
    let d = m.d; if (!d || !Number.isFinite(d[0] + d[1] + d[2])) return; const dl = Math.hypot(d[0], d[1], d[2]) || 1; d = [d[0] / dl, d[1] / dl, d[2] / dl];
    const back = this.t - clamp(typeof m.rt === 'number' ? m.rt : this.t, this.t - 0.3, this.t);
    this.tryShoot(p, o, d, m.seed | 0, this.t - back);
  }
  tryShoot(p, o, d, seed, rewind) {
    const ws = p.weapons[p.cur]; if (!ws) return false; const w = WEAPONS[ws.id];
    if (this.t < p.nextFire - 0.05) return false;
    if (p.reloadEnd > 0 && !(w.pump && ws.mag > 0)) return false;
    if (w.slot !== 'melee' && ws.mag <= 0) { this.reload(p.id); return false; }
    p.nextFire = Math.max(p.nextFire, this.t - 0.05) + w.rate;
    if (w.mode === 'burst') { p.burstN++; if (p.burstN >= w.burst) { p.burstN = 0; p.nextFire += w.burstGap; } }
    p.prot = 0; p.reloadEnd = 0; p.lastInput = this.t;
    if (w.slot === 'melee') { this.melee(p, w, o, d); return true; }
    ws.mag--; p.shots++;
    this.shoot(p, w, o, d, seed, rewind);
    if (ws.mag <= 0) this.reload(p.id);
    return true;
  }
  posAt(q, t) {
    const h = q.hist; if (!h.length || t >= h[h.length - 1][0]) return { x: q.x, y: q.y, z: q.z, h: q.crouch ? MOVE.hCrouch : MOVE.hStand };
    if (t <= h[0][0]) return { x: h[0][1], y: h[0][2], z: h[0][3], h: h[0][4] };
    for (let i = h.length - 1; i > 0; i--) if (h[i - 1][0] <= t) { const a = h[i - 1], b = h[i], k = (t - a[0]) / Math.max(1e-4, b[0] - a[0]); return { x: a[1] + (b[1] - a[1]) * k, y: a[2] + (b[2] - a[2]) * k, z: a[3] + (b[3] - a[3]) * k, h: b[4] }; }
    return { x: q.x, y: q.y, z: q.z, h: q.crouch ? MOVE.hCrouch : MOVE.hStand };
  }
  targets(p) { const teamed = this.mode.teams; return this.list().filter((q) => q.alive && q.id !== p.id && q.prot <= 0 && (!teamed || q.team !== p.team || q.dummy)); }
  hitTest(q, pos, o, d, maxT) {
    const hs = this.mut.head || 1, hq = pos.h, R = 0.22 * hs;
    const th = raySphere(o[0], o[1], o[2], d[0], d[1], d[2], pos.x, pos.y + hq - 0.24, pos.z, R);
    const bb = rayBox(o[0], o[1], o[2], d[0], d[1], d[2], pos.x - 0.33, pos.y, pos.z - 0.33, pos.x + 0.33, pos.y + hq - 0.4, pos.z + 0.33);
    const tb = bb ? bb.t : null;
    let t = null, zone = 'body';
    if (th !== null && (tb === null || th <= tb + 0.06)) { t = th; zone = 'head'; } else if (tb !== null) { t = tb; zone = o[1] + d[1] * tb < pos.y + hq * 0.42 ? 'legs' : 'body'; }
    if (t === null || t > maxT) return null; return { t, zone };
  }
  shoot(p, w, o, d, seed, rewind) {
    const st = { ads: p.ads, moving: Math.min(1, Math.hypot(p.vx, p.vz) / 6), air: !p.onGround, crouch: p.crouch, bloom: p.bloom };
    const sp = spreadDeg(w, st); p.bloom = Math.min(w.bloomMax * 2, p.bloom + 1);
    this.ev({ t: 'shot', id: p.id, w: w.id, seed, o: [r2(o[0]), r2(o[1]), r2(o[2])], d: [r2(d[0] * 100) / 100, r2(d[1] * 100) / 100, r2(d[2] * 100) / 100], sp: r2(sp) });
    const cands = this.targets(p).map((q) => ({ q, pos: q.id === p.id ? { x: q.x, y: q.y, z: q.z, h: q.crouch ? MOVE.hCrouch : MOVE.hStand } : this.posAt(q, rewind) }));
    const acc = new Map();
    for (let i = 0; i < w.pellets; i++) {
      const pd = pelletDir(d3(d), seed, i, sp); const dir = [pd.x, pd.y, pd.z];
      const wh = this.world.ray(o[0], o[1], o[2], dir[0], dir[1], dir[2], w.range); const tw = wh ? wh.t : w.range;
      let best = null;
      for (const c of cands) { const h = this.hitTest(c.q, c.pos, o, dir, tw); if (h && (!best || h.t < best.t)) best = { ...h, q: c.q }; }
      if (best) {
        const dmg = damageAt(w, best.t, best.zone) * (best.zone === 'head' && this.mut.head ? 0.8 : 1);
        const a = acc.get(best.q.id) || { q: best.q, dmg: 0, head: false, t: best.t, pos: [o[0] + dir[0] * best.t, o[1] + dir[1] * best.t, o[2] + dir[2] * best.t], zone: best.zone, n: 0 };
        a.dmg += dmg; a.n++; if (best.zone === 'head') { a.head = true; a.zone = 'head'; } acc.set(best.q.id, a);
      }
    }
    if (acc.size) p.hits++;
    for (const a of acc.values()) this.damage(a.q, p, a.dmg, w, a.zone, a.pos);
  }
  melee(p, w, o, d) {
    this.ev({ t: 'swing', id: p.id, w: w.id });
    let best = null, bd = 99;
    for (const q of this.targets(p)) {
      const cx = q.x - o[0], cy = q.y + 1.0 - o[1], cz = q.z - o[2]; const dist = Math.hypot(cx, cy, cz); if (dist > w.melee + 0.35) continue;
      const dot = (cx * d[0] + cy * d[1] + cz * d[2]) / (dist || 1); if (dot < 0.55) continue;
      if (!this.world.los(o[0], o[1], o[2], q.x, q.y + 1.0, q.z)) continue;
      if (dist < bd) { bd = dist; best = q; }
    }
    if (!best) return;
    p.hits++;
    const fx = -Math.sin(best.yaw), fz = -Math.cos(best.yaw); const back = (fx * d[0] + fz * d[2]) / (Math.hypot(d[0], d[2]) || 1) > 0.35;
    this.damage(best, p, w.dmg * (back ? w.back : 1), w, 'body', [best.x, best.y + 1.1, best.z], back);
  }

  // ---------------------------------------------------------------- Schaden / Tod
  damage(v, a, dmg, w, zone, pos, back = false) {
    if (!v.alive) return; if (v.prot > 0 && a) return;
    if (this.phase !== 'live' && a && !(this.mode.training && this.phase === 'freeze')) return;
    if (a && this.mode.teams && a.team === v.team && !v.dummy && a !== v) return;
    dmg = Math.min(dmg, 400); v.hp -= dmg; v.regenAt = this.t + REGEN_DELAY;
    if (a) { a.damage += dmg; v.dmgFrom[a.id] = { t: this.t, d: (v.dmgFrom[a.id]?.d || 0) + dmg }; if (zone === 'head') a.heads++; }
    this.ev({ t: 'hit', a: a ? a.id : 0, v: v.id, d: Math.round(dmg), z: zone, p: pos ? [r2(pos[0]), r2(pos[1]), r2(pos[2])] : null, hp: Math.max(0, Math.round(v.hp)) });
    if (v.hp <= 0) this.kill(v, a, w, zone === 'head', back);
  }
  kill(v, a, w, hs, back) {
    v.alive = false; v.hp = 0; v.deaths++; v.streak = 0; v.respawnAt = this.t + (this.mode.respawn || 0) + (this.mode.type === 'survival' ? 0 : 0);
    v.deathPos = { x: v.x, y: v.y, z: v.z }; v.killer = a ? a.id : 0;
    if (v.hasFlag >= 0) this.dropFlag(v);
    const assists = [];
    for (const [id, rec] of Object.entries(v.dmgFrom)) { const q = this.players.get(+id); if (q && q !== a && this.t - rec.t < 8 && rec.d >= 25) { q.assists++; q.pts += 40; assists.push(q.id); } }
    if (a && a !== v) {
      a.kills++; a.streak++; a.bestStreak = Math.max(a.bestStreak, a.streak); a.pts += 100 + (hs ? 25 : 0);
      this.onKillScore(v, a, w, hs);
    }
    this.ev({ t: 'kill', a: a ? a.id : 0, v: v.id, w: w ? w.id : '', hs: !!hs, as: assists, back: !!back, st: a ? a.streak : 0, p: [r2(v.x), r2(v.y), r2(v.z)] });
    v.deadAt = this.t; if (v.dummy) v.respawnAt = this.t + (v.dummy === 'pop' ? 1.2 : 1.5);
    if (this.phase === 'live') this.checkRoundEnd();
  }
  onKillScore(v, a, w, hs) {
    const m = this.mode;
    if (m.type === 'dm') {
      if (m.teams) this.teamScore[a.team]++; else a.mscore++;
      const top = m.teams ? Math.max(...this.teamScore) : a.mscore;
      if (this.scoreLimit && top >= this.scoreLimit) this.finish(m.teams ? (this.teamScore[0] > this.teamScore[1] ? 0 : 1) : a.id);
    } else if (m.type === 'gungame') {
      if (w && w.slot === 'melee' && a.lvl < GUNGAME_ORDER.length - 1 && v.lvl > 0 && this.mode.id === 'gungame') { v.lvl--; }
      if (a.lvl >= GUNGAME_ORDER.length - 1) { a.mscore = a.lvl + 1; return this.finish(a.id); }
      a.lvl++; a.mscore = a.lvl; this.giveWeapons(a); this.ev({ t: 'level', id: a.id, lvl: a.lvl });
    } else if (m.type === 'aim') {
      if (v.dummy) { const pts = 100 + (hs ? 50 : 0); a.mscore += pts; this.aim.kills++; }
    } else if (m.type === 'range') { if (v.dummy) a.mscore++; }
    else if (m.type === 'survival') { if (v.bot) a.mscore++; }
  }
  checkRoundEnd() {
    const m = this.mode; if (this.phase !== 'live') return;
    if (m.type === 'elim') {
      const alive = [0, 0]; for (const p of this.real()) if (p.alive) alive[p.team]++;
      const tot = [0, 0]; for (const p of this.real()) tot[p.team]++;
      if (tot[0] && tot[1] && (alive[0] === 0 || alive[1] === 0)) this.endRound(alive[0] === 0 && alive[1] === 0 ? -1 : alive[0] > 0 ? 0 : 1);
    } else if (m.type === 'survival') {
      const hum = this.real().filter((p) => !p.bot);
      if (hum.length && hum.every((p) => !p.alive)) this.finish(1);
    } else if (m.type === 'parkour') { /* Ende via Ziel */ }
  }

  // ---------------------------------------------------------------- Phasen
  goLive() {
    this.phase = 'live'; this.startedAt = this.startedAt || this.t;
    if (this.mode.type === 'elim') this.timeLeft = this.opt.roundTime ?? this.mode.roundTime ?? 75;
    this.ev({ t: 'phase', ph: 'live', round: this.round });
    if (this.mode.type === 'survival') this.beginWave();
    for (const p of this.list()) if (!p.alive && !p.spawned) { if (p.dummy) this.respawnDummy(p); else this.spawn(p); }
  }
  beginRound() {
    this.round++; this.phase = 'freeze'; this.phaseT = 3;
    for (const p of this.real()) { p.alive = false; p.out = false; this.spawn(p); }
    this.ev({ t: 'round', n: this.round });
  }
  endRound(winner) {
    if (this.phase !== 'live') return;
    if (winner >= 0) this.roundWins[winner]++;
    this.phase = 'roundEnd'; this.phaseT = 4;
    this.ev({ t: 'roundEnd', n: this.round, w: winner, rw: [...this.roundWins] });
    if (this.roundWins[0] >= this.roundsToWin || this.roundWins[1] >= this.roundsToWin) this.pendingFinish = this.roundWins[0] >= this.roundsToWin ? 0 : 1;
  }
  timeUp() {
    const m = this.mode;
    if (m.type === 'elim') { // Runde nach Zeit: mehr Leben gewinnt
      const hp = [0, 0]; for (const p of this.real()) if (p.alive) hp[p.team] += p.hp;
      return this.endRound(hp[0] === hp[1] ? -1 : hp[0] > hp[1] ? 0 : 1);
    }
    if (m.teams && m.type !== 'survival') { const s = m.type === 'ctf' || m.type === 'dm' || m.type === 'koth' ? this.teamScore : this.roundWins; return this.finish(s[0] === s[1] ? -1 : s[0] > s[1] ? 0 : 1); }
    const rows = this.real().sort((a, b) => b.mscore - a.mscore || b.kills - a.kills);
    this.finish(rows.length ? (rows[0].mscore || rows[0].kills ? rows[0].id : -1) : -1);
  }
  finish(winner) {
    if (this.over) return; this.over = true; this.phase = 'over';
    const rows = this.scoreboard();
    this.result = { winner, mode: this.mode.id, map: this.map.id, teams: this.mode.teams, score: [...this.teamScore], rounds: [...this.roundWins], duration: Math.round(this.t - this.startedAt), rows, wave: this.wave, aim: this.mode.type === 'aim' ? { score: this.aim.score || rows.find((r) => !r.bot)?.ms || 0, kills: this.aim.kills } : null, parkour: this.mode.type === 'parkour' };
    this.ev({ t: 'end', r: this.result });
  }
  scoreboard() {
    return this.real().map((p) => ({ id: p.id, name: p.name, team: p.team, bot: p.bot, k: p.kills, d: p.deaths, a: p.assists, pts: p.pts, ms: p.mscore, dmg: Math.round(p.damage), acc: p.shots ? Math.round((p.hits / p.shots) * 100) : 0, shots: p.shots, hits: p.hits, hs: p.heads, best: p.bestStreak, fin: p.finished, lvl: p.lvl, uid: p.uid }))
      .sort((a, b) => b.pts - a.pts);
  }

  // ---------------------------------------------------------------- Modus-Logik
  beginWave() {
    this.wave++; this.waveLeft = 4 + this.wave * 2 + (this.humans().length - 1) * 2; this.waveSpawned = 0; this.spawnCd = 1.5;
    for (const p of this.humans()) if (!p.alive) this.spawn(p); else p.hp = p.maxHp;
    this.ev({ t: 'wave', n: this.wave, count: this.waveLeft });
  }
  spawnWaveBot() {
    const alive = this.list().filter((p) => p.bot && p.alive).length; if (alive >= 10 + this.humans().length * 2) return;
    const diff = Math.min(3, Math.floor((this.wave - 1) / 2));
    const b = this.makePlayer({ name: 'Eindringling', bot: true, team: 1, diff, loadout: this.botLoadout(), cos: { char: 'bot' + this.rng.int(1, 6), tint: 4 } });
    b.maxHp = 80 + this.wave * 8; this.spawn(b); this.waveSpawned++;
  }
  update(dt) {
    this.t += dt; this.tick++;
    const m = this.mode;
    for (const p of this.players.values()) { p.bloom = Math.max(0, p.bloom - dt * 3.2); if (p.prot > 0) p.prot -= dt; if (p.emote && this.t > p.emoteT) p.emote = 0; }
    if (this.phase === 'freeze') { this.phaseT -= dt; if (this.phaseT <= 0) this.goLive(); }
    else if (this.phase === 'live') {
      if (m.time < 90000) { this.timeLeft -= dt; if (this.timeLeft <= 0) { this.timeLeft = 0; this.timeUp(); } }
    } else if (this.phase === 'roundEnd') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) {
        if (this.pendingFinish !== undefined) this.finish(this.pendingFinish);
        else if (m.type === 'survival') this.beginWave();
        else this.beginRound();
      }
    }
    // Spieler-Updates
    for (const p of this.players.values()) {
      if (p.reloadEnd > 0 && this.t >= p.reloadEnd) { const ws = p.weapons[p.cur]; if (ws) { ws.mag = WEAPONS[ws.id].mag; this.ev({ t: 'ammo', to: p.id, i: p.cur, mag: ws.mag }); } p.reloadEnd = 0; }
      if (!p.alive) {
        if (p.dummy) { if (this.phase === 'live' && this.t >= p.respawnAt && m.type === 'range') this.respawnDummy(p); continue; }
        if (this.phase === 'live' && m.respawn > 0 && m.type !== 'elim' && m.type !== 'survival' && this.t >= p.respawnAt && (m.type !== 'ctf' || true)) this.spawn(p);
        continue;
      }
      if (p.dummy) { this.updateDummy(p, dt); continue; }
      if (p.bot) botThink(this, p, dt);
      if (this.mut.regen !== false && m.regen && p.hp < p.maxHp && this.t > p.regenAt) p.hp = Math.min(p.maxHp, p.hp + REGEN_RATE * dt);
      if (p.bot && p.y < this.map.killY) this.damage(p, null, 9999, null, 'body', null);
      if (p.bot || true) { p.hist.push([this.t, p.x, p.y, p.z, p.h]); if (p.hist.length > 24) p.hist.shift(); }
      if (!p.bot && this.t - p.lastInput > 90 && this.phase === 'live' && m.id !== 'parkour') p.out = true; // AFK
    }
    if (this.phase === 'live') this.modeUpdate(dt);
  }
  modeUpdate(dt) {
    const m = this.mode;
    if (m.type === 'koth') this.kothUpdate(dt);
    else if (m.type === 'ctf') this.ctfUpdate(dt);
    else if (m.type === 'survival') {
      this.spawnCd -= dt;
      if (this.waveSpawned < this.waveLeft && this.spawnCd <= 0) { this.spawnWaveBot(); this.spawnCd = 0.9; }
      if (this.waveSpawned >= this.waveLeft && !this.list().some((p) => p.bot && p.alive)) {
        this.phase = 'roundEnd'; this.phaseT = 6; this.ev({ t: 'waveClear', n: this.wave });
        for (const b of [...this.players.values()]) if (b.bot && !b.alive) this.players.delete(b.id);
      }
    } else if (m.type === 'aim') this.aimUpdate(dt);
    else if (m.type === 'parkour') this.parkourUpdate(dt);
  }
  kothUpdate(dt) {
    const h = this.map.pts.hill; const c = [0, 0];
    for (const p of this.real()) if (p.alive && Math.hypot(p.x - h.x, p.z - h.z) < h.r && p.y > h.y - 1.2 && p.y < h.y + 3.5) c[p.team]++;
    this.hill.contested = c[0] > 0 && c[1] > 0; this.hill.owner = this.hill.contested ? -1 : c[0] ? 0 : c[1] ? 1 : -1; this.hill.n = c;
    const o = this.hill.owner; if (o < 0) return;
    this.hill.pts[o] += dt; this.teamScore[o] = Math.floor(this.hill.pts[o]);
    for (const p of this.real()) if (p.alive && p.team === o && Math.hypot(p.x - h.x, p.z - h.z) < h.r) p.pts += 6 * dt;
    if (this.teamScore[o] >= this.scoreLimit) this.finish(o);
  }
  dropFlag(p) {
    const f = this.flags[1 - p.team]; if (!f || f.carrier !== p.id) { p.hasFlag = -1; return; }
    f.state = 'dropped'; f.carrier = 0; f.x = p.x; f.z = p.z; f.y = p.y; f.drop = this.t; p.hasFlag = -1;
    this.ev({ t: 'flag', f: f.t, s: 'dropped', x: r2(f.x), y: r2(f.y), z: r2(f.z) });
  }
  ctfUpdate() {
    const fl = this.flags; if (fl.length < 2) return;
    for (const f of fl) { // carrier folgt
      if (f.state === 'carried') { const c = this.players.get(f.carrier); if (c && c.alive) { f.x = c.x; f.y = c.y; f.z = c.z; } else { f.state = 'dropped'; f.carrier = 0; f.drop = this.t; } }
      if (f.state === 'dropped' && this.t - f.drop > 14) { this.returnFlag(f); }
    }
    for (const p of this.real()) {
      if (!p.alive) continue;
      const enemy = fl[1 - p.team], own = fl[p.team];
      if (enemy.state !== 'carried' && Math.hypot(p.x - enemy.x, p.z - enemy.z) < 1.8 && Math.abs(p.y - enemy.y) < 2.2) {
        enemy.state = 'carried'; enemy.carrier = p.id; p.hasFlag = enemy.t; this.ev({ t: 'flag', f: enemy.t, s: 'taken', by: p.id }); p.pts += 20;
      }
      if (own.state === 'dropped' && Math.hypot(p.x - own.x, p.z - own.z) < 1.8) { this.returnFlag(own); p.pts += 30; }
      if (p.hasFlag >= 0 && own.state === 'base' && Math.hypot(p.x - own.x, p.z - own.z) < 2.6) {
        this.teamScore[p.team]++; p.pts += 200; p.mscore++; this.ev({ t: 'flag', f: enemy.t, s: 'captured', by: p.id, team: p.team }); p.hasFlag = -1; this.returnFlag(enemy, true);
        if (this.teamScore[p.team] >= this.scoreLimit) this.finish(p.team);
      }
    }
  }
  returnFlag(f, silent) {
    const base = this.map.pts.flags[f.t]; f.state = 'base'; f.carrier = 0; f.x = base.x; f.z = base.z; f.y = 0; for (const p of this.players.values()) if (p.hasFlag === f.t) p.hasFlag = -1;
    if (!silent) this.ev({ t: 'flag', f: f.t, s: 'returned' });
  }
  parkourUpdate() {
    const fin = this.map.pts.finish;
    for (const p of this.real()) {
      if (!p.alive || p.finished) continue;
      const nx = this.cps[p.cp + 1]; if (nx && Math.hypot(p.x - nx.x, p.z - nx.z) < 3.2 && Math.abs(p.y - nx.y) < 3) { p.cp++; this.ev({ t: 'cp', id: p.id, n: p.cp, of: this.cps.length - 1 }); }
      if (fin && Math.hypot(p.x - fin.x, p.z - fin.z) < fin.r && Math.abs(p.y - fin.y) < 3) { p.finished = this.t - this.startedAt; p.mscore = Math.round(p.finished * 100); this.ev({ t: 'finish', id: p.id, time: r2(p.finished) }); if (this.humans().every((q) => q.finished)) this.finish(p.id); }
    }
  }
  // Dummies (Schießstand/Aim)
  respawnDummy(d) {
    const h = d.home || { x: 0, z: 0, y: 0 }; d.x = h.x; d.z = h.z; d.y = h.y; d.alive = true; d.hp = d.maxHp = 100; d.spawned = true; d.prot = 0; d.phase0 = this.rng.range(0, 6); d.weapons = [{ id: 'knife', mag: 1 }]; d.cur = 0; d.hist.length = 0;
    this.ev({ t: 'spawn', id: d.id, x: r2(d.x), y: r2(d.y), z: r2(d.z), yaw: 0, hp: 100 });
  }
  updateDummy(d, dt) {
    const h = d.home; if (!h) return; d.yaw = 0;
    if (d.dummy === 'strafe') { const x = h.x + Math.sin(this.t * d.sp + d.phase0) * d.amp; d.vx = (x - d.x) / dt; d.x = x; }
    else if (d.dummy === 'pop') { const c = (this.t + (d.phase0 || 0)) % 4; const vis = c < 2.6; d.y = vis ? 0 : -4; d.prot = vis ? 0 : 99; }
    d.hist.push([this.t, d.x, d.y, d.z, MOVE.hStand]); if (d.hist.length > 24) d.hist.shift();
    if (this.mode.type === 'aim') { d.life -= dt; if (d.life <= 0) { d.alive = false; d.respawnAt = this.t + 99; this.players.delete(d.id); this.ev({ t: 'leave', id: d.id }); } }
  }
  aimUpdate(dt) {
    const target = this.opt.aimTargets ?? 4; const live = this.list().filter((p) => p.dummy && p.alive).length;
    this.aim.spawnCd -= dt;
    if (live < target && this.aim.spawnCd <= 0) {
      const variant = this.opt.aimVariant || 'flick'; this.aim.spawnCd = variant === 'react' ? 0.7 : 0.35;
      for (let i = 0; i < 30; i++) {
        const x = this.rng.range(-15, 15), z = this.rng.range(-26, 8); if (this.world.groundBelow(x, 0.1, z, 0.2, 0.5) === null) continue;
        if (this.world.overlaps(x, 0.01, z, 0.45, 1.8)) continue;
        const d = this.makePlayer({ name: 'Ziel', bot: true, team: 1, dummy: variant === 'track' ? 'strafe' : 'static' });
        d.home = { x, z, y: 0 }; d.sp = this.rng.range(0.7, 1.5); d.amp = this.rng.range(2, 5); d.life = variant === 'react' ? 1.5 : variant === 'track' ? 6 : 4; this.respawnDummy(d); break;
      }
    }
    // Zielgruppen die tot sind aufräumen
    for (const p of [...this.players.values()]) if (p.dummy && !p.alive && p.deadAt && this.t - p.deadAt > 1.2 && this.mode.type === 'aim') { this.players.delete(p.id); this.ev({ t: 'leave', id: p.id }); }
  }

  // ---------------------------------------------------------------- Snapshot
  flagsOf(p) {
    let f = 0; if (p.alive) f |= FL.ALIVE; if (p.crouch) f |= FL.CROUCH; if (p.slide) f |= FL.SLIDE; if (p.sprint) f |= FL.SPRINT; if (p.onGround) f |= FL.GROUND; if (p.ads) f |= FL.ADS; if (p.reloadEnd > 0) f |= FL.RELOAD; if (p.hasFlag >= 0) f |= FL.FLAG; if (p.prot > 0) f |= FL.PROT;
    return f;
  }
  snapshot() {
    const o = { t: Math.round(this.t * 1000), ph: this.phase, pt: r2(this.phase === 'live' ? this.timeLeft : this.phaseT), ts: this.teamScore, rw: this.roundWins, rd: this.round, p: [] };
    for (const p of this.players.values()) o.p.push([p.id, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw), r2(p.pitch), Math.round(p.hp), this.flagsOf(p), p.cur, p.emote, p.kills, p.deaths, p.assists, Math.round(p.pts), p.mscore | 0, p.out ? 1 : 0]);
    if (this.flags.length && this.mode.type === 'ctf') o.fl = this.flags.map((f) => [f.state, r2(f.x), r2(f.y), r2(f.z), f.carrier]);
    if (this.mode.type === 'koth') o.hl = [this.hill.owner, this.hill.contested ? 1 : 0, this.hill.n || [0, 0]];
    if (this.mode.type === 'survival') o.wv = this.wave;
    return o;
  }
  roster() { return this.players.size ? [...this.players.values()].map((p) => ({ id: p.id, name: p.name, team: p.team, bot: p.bot, dummy: p.dummy, cos: p.cos, loadout: p.loadout, uid: p.uid, maxHp: p.maxHp })) : []; }
}
function d3(a) { return { x: a[0], y: a[1], z: a[2] }; }
