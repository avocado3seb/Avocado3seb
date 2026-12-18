// Rennsystem: Startaufstellung, Countdown, Rundenzählung, Positionen, Ergebnisse, Belohnungen
import * as THREE from 'three';
import { Entity } from './entity.js';
import { TrackRef } from './track.js';
import { AIDriver, STYLES } from './ai.js';
import { roster, aiOwned, kitFor, teamById, CAREER_CLASSES, POINTS, prizeFor, levelFor, sponsorById } from './careerdata.js';
import { h, drawMinimap } from './ui.js';
import { RNG, clamp, fmtTime, fmtMoney, fmtGap, lerp, smoothstep } from './util.js';
import { W, REGIONS } from './world.js';
import { writeSave } from './save.js';
import { assistFor } from './game.js';
import { activeBike } from './save.js';
import { computeSpec } from './bikeData.js';
import { G as G_ } from './state.js';

const V3 = THREE.Vector3;
export function install(G) {
  G.modules.race = {
    start(o) { G.startSession(new RaceSession(o)); },
    onCrash(e) { },
    pickField(cls, n, seed, exclude = []) { return pickField(cls, n, seed, exclude); },
  };
}
function pickField(cls, n, seed, exclude = []) {
  const rng = new RNG(seed); const all = roster(); const same = all.filter((r) => r.cls === cls && !exclude.includes(r.id)); const near = all.filter((r) => Math.abs(r.cls - cls) === 1 && !exclude.includes(r.id));
  rng.shuffle(same); rng.shuffle(near); return [...same, ...near].slice(0, n);
}

export class RaceSession {
  constructor(o) {
    this.o = o; this.name = 'race'; this.P = o.circuit; this.T = new TrackRef(this.P); this.laps = o.laps || 3; this.cls = o.cls ?? 0; this.nField = clamp(o.field ?? 12, 2, 20);
    this.state = 'intro'; this.t = 0; this.raceT = 0; this.stateT = 0; this.count = 4; this.ents = []; this.finished = []; this.canReset = true; this.crowd = 0.6; this.board = true; this.mapT = 0; this.hudT = 0; this.over = false; this.bestLapAll = null;
    this.pausable = true; this.rng = new RNG((o.seed ?? Date.now()) >>> 0); this.penalty = 0; this.playerCrashes = 0; this.maxSpeed = 0; this.maxJump = 0; this.maxWheelie = 0; this.fastestLap = null; this.finishT = 0; this.endT = 0;
  }
  start() {
    const o = this.o, T = this.T, s = G_.save; G_.clearEntities(); G_.hideMenu(); G_.mode = 'race'; G_.input.enabled = true;
    // Umgebung
    const night = this.P.night || o.night; G_.env.dayLen = 99999; G_.env.paused = true; G_.env.setTime(o.time ?? (night ? 22.3 : 11 + this.rng.range(-2, 4))); G_.env.forceNight = false; G_.env.setWeather(o.weather || (this.rng.chance(0.2) ? 'cloudy' : 'clear')); G_.modules.weather?.begin(this.P, { weather: o.weather || G_.env.weather.target, dynWeather: o.dynWeather, seed: o.seed });
    // Verformungsraster auf die Strecke legen
    const cell = clamp((T.radius * 2.4) / 1000, 0.5, 1.5); G_.deform.configure(cell, T.cx, T.cz, 'fixed'); G_.deform.enabled = true;
    G_.terrain.update(T.cx, T.cz);
    // Spieler
    const own = o.own || activeBike(s); const grid = this.nField; this.slotPlayer = o.slot ?? Math.min(grid - 1, Math.floor(grid * this.rng.range(0.25, 0.75)));
    const gp = T.grid(this.slotPlayer);
    const as = assistFor(s.settings.assist); const kit = o.kit || s.kit;
    const pe = new Entity(G_, own, { kind: 'player', name: s.name, kit, assist: as, x: gp.x, z: gp.z, yaw: gp.ang, detail: true, team: s.career.team }); pe.acc = { t: 0 }; pe.engine = G_.audio.makeEngine('player'); pe.isPlayer = true; G_.player = pe; G_.ents.push(pe); this.ents.push(pe); this.player = pe;
    // KI
    const field = o.riders || pickField(this.cls, this.nField - 1, o.seed ?? 7, []); let k = 0;
    for (let i = 0; i < this.nField; i++) {
      if (i === this.slotPlayer || o.skipSlots?.has(i)) continue; const r = field[k++ % field.length]; if (!r) continue; const g = T.grid(i); const team = r.teamIdx != null ? teamById('t' + r.teamIdx) : null; const rr = new RNG(r.num * 977 + this.cls);
      const ow = aiOwned(r, this.cls, rr, team?.c); const e = new Entity(G_, ow, { kind: 'ai', name: r.name, kit: kitFor(r, team), x: g.x, z: g.z, yaw: g.ang, low: true, id: 1000 + i }); e.acc = { t: 0 }; e.riderInfo = r; e.flag = r.nat;
      e.ai = new AIDriver(e, T, { ...r.prof, skill: r.prof.skill * (o.difficulty ?? 1) }, {}); e.ai.rubber = 1; G_.ents.push(e); this.ents.push(e);
    }
    for (const e of this.ents) { e.lap = -1; e.lastS = T.len - 4; e.laps = []; e.lapStartT = 0; e.progress = -5; e.trackS = T.len - 4; e.trackLat = 0; e.pos = 1; e.finishT = null; e.hint = -1; e.crashN = 0; e.penalty = 0; e.best = null; e.hold = true; }
    // Umgebung bauen
    this.propsH = G_.modules.props?.buildCircuit?.(this.P, { night, style: this.P.meta.style, sponsors: this.o.sponsors }); this.gate = this.propsH?.gate;
    G_.modules.spectators?.setup?.(this.P, this.T, this);
    G_.modules.replay?.begin?.(this); G_.modules.modes?.ghostBegin?.(this);
    G_.cam.setMode('chase'); G_.cam.init = false; G_.ui.E.race.style.display = ''; G_.ui.E.board.style.display = G_.showBoard === false ? 'none' : ''; G_.showBoard = true; G_.ui.setHint('');
    G_.ui.big(this.P.name, `${this.laps} Runden · ${REGIONS[this.P.reg ?? this.P.region]?.name || ''} · ${CAREER_CLASSES[this.cls].name}`, 2800);
    G_.ui.E.net.style.display = 'none'; this.state = 'intro'; this.stateT = 0;
  }
  stop() { G_.modules.modes?.ghostEnd?.(); G_.modules.weather?.end?.(); G_.modules.props?.dispose?.(this.propsH); G_.modules.spectators?.clear?.(); G_.modules.replay?.end?.(this); G_.deform.mode = 'follow'; G_.env.paused = false; G_.env.dayLen = 1500; G_.env.forceNight = false; G_.ui.E.race.style.display = 'none'; G_.ui.E.board.style.display = 'none'; }
  // Kamera-Intro
  camera(dt) {
    if (this.podiumCam) return this.podiumCam(dt);
    if (this.state === 'finish' && this.player.finishT != null && !this.over && !this.o.net) return G_.modules.cinema?.finishCam?.(this, dt) ?? false;
    if (this.state !== 'intro') return false; const p = this.player.bike; const a = this.stateT * 0.45 + 0.6; const c = G_.camera; const T = this.T; const sp = T.at(-6, 0, {});
    const tx = sp.x - Math.sin(sp.ang) * 6, tz = sp.z - Math.cos(sp.ang) * 6; c.position.set(p.p.x + Math.cos(a) * 7, p.p.y + 2.2 + Math.sin(this.stateT) * 0.4, p.p.z + Math.sin(a) * 7); c.lookAt(p.p.x, p.p.y + 0.5, p.p.z); if (c.fov !== 55) { c.fov = 55; c.updateProjectionMatrix(); } return true;
  }
  resetPos(p) {
    const T = this.T; const s = T.wrapS(p.trackS - 6); const q = T.at(s, 0, {}); this.penalty += 3; p.penalty += 3; G_.ui.toast('+3 s Zeitstrafe (Reset)', 'bad'); return { x: q.x, z: q.z, yaw: q.ang };
  }
  preUpdate(dt) {
    const ctx = this.ctx || (this.ctx = { ents: this.ents, onRespawn: (e) => { e.crashN++; } }); ctx.started = this.state === 'race' || this.state === 'finish'; ctx.raceT = this.raceT; ctx.prog = this.order ? clamp(this.order[0].progress / (this.laps * this.T.len), 0, 1) : 0; ctx.revving = this.state === 'count' || this.state === 'intro';
    for (const e of this.ents) {
      if (e.ai) e.ai.update(dt, ctx);
      else if (this.state !== 'race' && this.state !== 'finish') { const c = e.bike.c; c.brake = 1; c.clutch = 1; c.steer = 0; }
      if (e.hold && this.state === 'race') { e.hold = false; }
      if (e.hold && e.ai) { const b = e.bike.c; b.brake = 1; b.clutch = 1; b.steer = 0; if (this.state === 'count') b.thr = 0.55; }
    }
  }
  update(dt) {
    this.stateT += dt; const T = this.T; const E = G_.ui.E;
    if (this.state === 'intro' && this.stateT > 3.2) { this.state = 'count'; this.stateT = 0; this.count = 4; }
    if (this.state === 'count') {
      const n = 3 - Math.floor(this.stateT / 1.0); if (n !== this.count && n >= 0) { this.count = n; if (n > 0) { G_.ui.big(String(n), '', 800); G_.audio.beep(false); } }
      if (n < 0 || this.stateT > 3.0) { this.state = 'race'; this.stateT = 0; this.raceT = 0; G_.ui.big('LOS!', '', 900); G_.audio.beep(true); this.gate?.drop?.(); for (const e of this.ents) { e.hold = false; if (e.ai) { e.ai.go = false; e.ai.goT = 0; } } G_.audio.cheer(0.8); G_.modules.replay?.mark?.('start'); }
    }
    if (this.state === 'race' || this.state === 'finish') this.raceT += dt;
    // Fortschritt
    const pj = {};
    for (const e of this.ents) {
      const q = T.project(e.bike.p.x, e.bike.p.z, e.hint, pj); e.hint = q.i; const s = q.s; e.trackLat = q.lat; e.trackD = q.d;
      if (e.lastS > T.len * 0.75 && s < T.len * 0.25 && e.lap < this.laps) { e.lap++; this.onLap(e); } else if (e.lastS < T.len * 0.25 && s > T.len * 0.75 && !e.finishT) { e.lap--; }
      e.lastS = s; e.trackS = s; e.progress = e.finishT != null ? 1e6 - e.finishT : e.lap * T.len + s; e.speedKmh = e.bike.kmh;
    }
    const order = [...this.ents].sort((a, b) => b.progress - a.progress); order.forEach((e, i) => (e.pos = i + 1)); this.order = order;
    const pl = this.player;
    // Spieler abseits der Strecke
    if (pl.trackD > pl.bike.spec.mass * 0 + 22) { this.offT = (this.offT || 0) + dt; if (this.offT > 4 && !pl.bike.crashed) { G_.resetPlayer(); this.offT = 0; } } else this.offT = 0;
    if (pl.bike.crashed && pl.bike.crashT > 2.4) { pl.crashN++; G_.resetPlayer(); G_.ui.toast('Zurück ins Rennen …'); }
    // Rennende
    if (this.state === 'race' && pl.finishT != null) { this.state = 'finish'; this.stateT = 0; }
    if (this.state === 'finish') { const allDone = this.ents.every((e) => e.finishT != null); if (this.stateT > 20 || allDone || (this.stateT > 8 && this.ents.filter((e) => e.finishT != null).length >= this.ents.length * 0.8)) this.finishRace(); }
    // Stat-Tracking
    this.maxSpeed = Math.max(this.maxSpeed, pl.bike.kmh); this.maxWheelie = Math.max(this.maxWheelie, pl.bike.stats.wheelieT);
    // HUD
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.updateHud(); }
    this.drawMap();
    G_.modules.replay?.record?.(this, dt); G_.modules.modes?.ghostUpdate?.(this, dt);
    G_.modules.spectators?.react?.(this);
  }
  onEvents(ev, p) { for (const e of ev) { if (e.t === 'land') { this.maxJump = Math.max(this.maxJump, e.dist); G_.modules.spectators?.cheerAt?.(p.bike.p, clamp(e.dist / 25, 0.1, 1)); } if (e.t === 'crash') { this.playerCrashes++; G_.modules.spectators?.cheerAt?.(p.bike.p, 0.8); } } }
  onOtherEvents(e) { }
  onLap(e) {
    if (e === this.player) G_.modules.modes?.ghostLap?.(this, e);
    const t = this.raceT; if (e.lap === 0) { e.lapStartT = t; return; }
    if (e.lap >= 1 && e.lap <= this.laps) {
      const lt = t - e.lapStartT; e.lapStartT = t; e.laps.push(lt); if (e.best == null || lt < e.best) e.best = lt; if (this.fastestLap == null || lt < this.fastestLap.t) this.fastestLap = { t: lt, e };
      if (e === this.player) { G_.ui.toast(`Runde ${e.lap}: ${fmtTime(lt)}${e.best === lt ? ' · persönliche Bestzeit!' : ''}`, e.best === lt ? 'gold' : ''); G_.audio.tone(900, 0.15, 0.15, 'triangle'); this.recordLap(lt); }
    }
    if (e.lap >= this.laps) { e.finishT = t + e.penalty; this.finished.push(e); if (e === this.player) { G_.ui.big('ZIEL!', `Platz ${this.finished.length}`, 2600); G_.audio.cheer(1); G_.audio.tone(660, 0.6, 0.2, 'sawtooth'); G_.modules.replay?.mark?.('finish'); } }
  }
  recordLap(lt) {
    const s = G_.save; const key = (this.P.id || 'x') + '_' + this.cls; const r = (s.records[key] ||= { best: null, lb: [] }); if (r.best == null || lt < r.best) { r.best = lt; }
    r.lb.push({ n: s.name, t: lt, b: this.player.own.name, d: Date.now() }); r.lb.sort((a, b) => a.t - b.t); r.lb.length = Math.min(r.lb.length, 10);
  }
  updateHud() {
    const E = G_.ui.E; const pl = this.player; const n = this.ents.length; E.pos.textContent = `${pl.pos}/${n}`;
    const lap = clamp(pl.lap + 1, 1, this.laps); E.lap.textContent = `Runde ${Math.max(1, lap)}/${this.laps}`; E.time.textContent = fmtTime(Math.max(0, this.raceT + pl.penalty));
    const key = (this.P.id || 'x') + '_' + this.cls; const rec = G_.save.records[key]; E.best.textContent = pl.best != null ? 'Beste: ' + fmtTime(pl.best) : rec?.best ? 'Rekord: ' + fmtTime(rec.best) : '';
    // Abstand zu Vorder-/Hintermann
    const ahead = this.order[pl.pos - 2], behind = this.order[pl.pos]; const v = Math.max(8, pl.bike.speed); const g1 = ahead ? (ahead.progress - pl.progress) / v : null, g2 = behind ? (pl.progress - behind.progress) / v : null;
    E.gap.innerHTML = (g1 != null ? `<span style="color:#ff8">${fmtGap(-Math.abs(g1))}</span> ` : '') + (g2 != null ? `<span style="color:#9f9">${fmtGap(Math.abs(g2))}</span>` : '');
    if (G_.showBoard !== false) { E.board.style.display = ''; E.board.innerHTML = ''; const top = this.order.slice(0, 8); if (!top.includes(pl)) { top.pop(); top.push(pl); } for (const e of top) E.board.append(h('div', { class: 'r' + (e === pl ? ' me' : '') }, h('span', null, e.pos), h('span', null, (e.flag || '') + ' ' + e.name), h('span', null, e.finishT != null ? fmtTime(e.finishT) : e.pos === 1 ? '' : fmtGap((this.order[0].progress - e.progress) / Math.max(8, e.bike.speed))))); }
    if (this.state === 'race' && this.raceT < 3) E.flag.style.display = 'none';
    if (G_.cam) G_.ui.E.cam.textContent = '';
  }
  drawMap() { this.mapT -= 0.016; if (this.mapT > 0) return; this.mapT = 0.1; const b = this.player.bike; const others = this.ents.filter((e) => e !== this.player).map((e) => ({ x: e.bike.p.x, z: e.bike.p.z, col: e.pos < this.player.pos ? '#ff4' : '#4af' })); drawMinimap(G_.ui.mapCtx, null, b.p.x, b.p.z, -b.yaw + Math.PI, null, this.P, { range: 170, others }); }
  mapOthers() { return null; }
  // ---------------------------------------------------------------- Ende & Ergebnisse
  finishRace() {
    if (this.over) return; this.over = true; G_.input.enabled = false; G_.paused = false; G_.audio.cheer(0.5);
    const order = [...this.ents].sort((a, b) => { const fa = a.finishT != null, fb = b.finishT != null; if (fa && fb) return a.finishT - b.finishT; if (fa) return -1; if (fb) return 1; return b.progress - a.progress; });
    order.forEach((e, i) => (e.finalPos = i + 1)); this.results = order; const pl = this.player; const pos = pl.finalPos; const s = G_.save; const cls = this.cls; const o = this.o;
    // Belohnung
    let prize = prizeFor(cls, pos) * (o.prizeMul ?? 1), xp = Math.round(60 + (this.ents.length - pos + 1) * 9 + cls * 20), fans = Math.max(0, Math.round((this.ents.length - pos) * (1.5 + cls * 1.2) + (pos === 1 ? 20 + cls * 10 : 0)));
    let pts = 0; if (o.champ) pts = POINTS[pos - 1] || 0; const team = s.career.team ? teamById(s.career.team) : null; let teamBonus = 0; if (team) { teamBonus = team.base + (pos === 1 ? team.win : pos <= 3 ? team.pod : 0); }
    s.money += prize + teamBonus; s.xp += xp; s.fans += fans; s.stats.races++; if (pos === 1) s.stats.wins++; if (pos <= 3) s.stats.podiums++; s.stats.earned += prize + teamBonus; const lvPrev = s.level; s.level = levelFor(s.xp);
    this.reward = { prize, xp, fans, pts, teamBonus, pos, levelUp: s.level > lvPrev ? s.level : 0, clean: pl.crashN === 0 && this.playerCrashes === 0 };
    // Sponsorenziele
    this.sponsorReport = G_.modules.career?.onRaceEnd?.({ pos, clean: this.reward.clean, fastest: this.fastestLap?.e === pl, maxSpeed: this.maxSpeed, maxJump: this.maxJump, wheelie: this.maxWheelie, cls, champ: o.champ });
    // Verschleiß (zusätzlich)
    pl.own.wear.tire = clamp(pl.own.wear.tire + 0.04 * this.laps, 0, 1); pl.own.wear.engine = clamp(pl.own.wear.engine + 0.02 * this.laps, 0, 1);
    writeSave(); G_.modules.modes?.checkTrophies?.();
    if (o.onFinish) o.onFinish({ results: order, pos, reward: this.reward, session: this });
    if (G_.modules.cinema && !o.net && !G_.query?.get('simfast')) { G_.input.enabled = false; G_.R.setDof?.(false); G_.modules.cinema.podium(this, () => this.showResults()); } else this.showResults();
  }
  showResults() {
    const r = this.reward; const o = this.o; const pl = this.player; const res = this.results; const pos = r.pos; const t0 = res[0]?.finishT ?? res[0]?.progress;
    const rows = res.slice(0, 20).map((e, i) => h('tr', { class: e === pl ? 'me' : '' }, h('td', null, i + 1), h('td', null, (e.flag || '🏁') + ' ' + e.name), h('td', null, e.own.name.replace(/^.*? /, '')), h('td', null, e.finishT != null ? (i === 0 ? fmtTime(e.finishT) : '+' + (e.finishT - t0).toFixed(2)) : 'in Runde ' + clamp(e.lap + 1, 1, this.laps)), h('td', null, e.best != null ? fmtTime(e.best) : '–'), o.champ ? h('td', null, POINTS[i] || 0) : null));
    const medal = pos === 1 ? '🥇' : pos === 2 ? '🥈' : pos === 3 ? '🥉' : '🏁';
    const btn = (l, fn, c = '') => h('button', { class: 'btn ' + c, onclick: () => { G_.audio.ui('click'); fn(); } }, l);
    const body = h('div', { class: 'grid g2' },
      h('div', null, h('div', { class: 'big-num' }, `${medal} Platz ${pos} von ${res.length}`), h('div', { class: 'dim', style: { marginBottom: '8px' } }, `${this.P.name} · ${this.laps} Runden${this.fastestLap ? ' · Schnellste Runde: ' + fmtTime(this.fastestLap.t) + ' (' + this.fastestLap.e.name + ')' : ''}`),
        h('table', null, h('tr', null, h('th', null, '#'), h('th', null, 'Fahrer'), h('th', null, 'Bike'), h('th', null, 'Zeit'), h('th', null, 'Beste'), o.champ ? h('th', null, 'Pkt') : null), ...rows)),
      h('div', null, h('h3', { style: { margin: '0 0 8px' } }, 'Belohnungen'),
        h('div', { class: 'kv' }, h('span', null, 'Preisgeld'), h('span', { class: 'gold' }, fmtMoney(r.prize))), r.teamBonus ? h('div', { class: 'kv' }, h('span', null, 'Team-Gehalt/Bonus'), h('span', { class: 'gold' }, fmtMoney(r.teamBonus))) : null,
        h('div', { class: 'kv' }, h('span', null, 'Erfahrung'), h('span', null, '+' + r.xp + ' XP')), h('div', { class: 'kv' }, h('span', null, 'Fans'), h('span', null, '+' + r.fans)), o.champ ? h('div', { class: 'kv' }, h('span', null, 'Meisterschaftspunkte'), h('span', { class: 'acc' }, '+' + r.pts)) : null,
        r.levelUp ? h('div', { class: 'good', style: { margin: '8px 0', fontWeight: 800 } }, `⬆ Level ${r.levelUp} erreicht!`) : null,
        this.sponsorReport?.length ? h('div', null, h('h4', null, 'Sponsoren'), ...this.sponsorReport.map((t) => h('div', { class: 'dim', style: { fontSize: '13px' } }, t))) : null,
        h('div', { class: 'row', style: { marginTop: '14px' } }, btn('Weiter', () => this.exit(), ''), G_.modules.replay ? btn('🎬 Replay', () => { G_.modules.replay.open(this); }, 'ghost') : null, btn('📷 Foto-Modus', () => { G_.modules.photo?.open(); }, 'ghost'), btn('↻ Nochmal', () => { this.restart(); }, 'ghost'))));
    const el = G_.ui.panel('Rennergebnis', body, { cls: 'wide', back: false }); G_.ui.open(el, { hideHud: false }); G_.ui.layer.style.pointerEvents = 'auto';
  }
  restart() { G_.ui.close(); G_.modules.race.start({ ...this.o, seed: (this.o.seed || 1) + 1, riders: null }); }
  exit() { G_.ui.close(); G_.input.enabled = true; const cb = this.o.onExit; G_.stopSession(); if (cb) cb(); else G_.startRide({ x: this.P.x[0], z: this.P.z[0] - 30 }); }
  pauseExtra() { return h('button', { class: 'btn red', style: { width: '100%' }, onclick: () => { G_.resume(); this.over = true; G_.stopSession(); G_.showMainMenu(); } }, '🏳 Rennen aufgeben'); }
}
