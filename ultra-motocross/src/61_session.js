// ===================== 61_session.js — Rennablauf, Wetter, Kollisionen, Spielmodi =====================
const _sq = {}, _sq2 = {};
const REC_F = 26; // Floats pro Fahrer und Snapshot
class Session {
  constructor(o) {
    this.o = o; this.mode = o.mode || 'race'; this.def = o.def; this.state = 'loading'; this.t = 0; this.clock = 0; this.bikes = []; this.player = null; this.cam = { pos: [0, 5, 0], target: [0, 1, 0], fov: 70, up: [0, 1, 0] };
    this.camMode = o.cam != null ? o.cam : Settings.camera; this.camYaw = 0; this.camY = 0; this.shake = 0; this.msgs = []; this.laps = o.laps || (this.mode === 'race' ? 3 : 0); this.timeScale = 1;
    this.rec = null; this.replay = null; this.ghost = null; this.ghostRec = []; this.lapStart = 0; this.dirtT = 0; this.flagT = 0; this.wrongT = 0; this.offT = 0; this.stunt = null; this.train = null; this.photo = false;
    this.light = 0; this.cdT = 0; this.introT = 0; this.finT = 0; this.free = { x: 0, y: 0, z: 0, yaw: 0, pit: -0.3, dist: 6 }; this.resultDone = false; this.tvPos = null; this.thunder = []; this.nextFlash = 6; this.totalDist = 0; this.fastLap = 1e9; this.newBest = false;
  }
  msg(text, ms, kind) { this.msgs.push({ text, ms: ms || 2200, kind: kind || '', t: 0 }); if (this.msgs.length > 4) this.msgs.shift(); }
  async load(prog) {
    prog = prog || (() => { }); const o = this.o, def = this.def;
    this.world = new World(def, def.custom || null); await this.world.build((f, t) => prog(f * 0.85, t)); const w = this.world, trk = w.trk; this.trk = trk;
    // Wetter
    const key = o.wx || def.wx || 'sun'; this.wxKey = key; this.wxCur = Object.assign({}, WEATHER[key] || WEATHER.sun); this.wxTarget = Object.assign({}, this.wxCur); this.wxIdx = Math.max(0, WX_SEQ.indexOf(key)); this.wxTimer = 60 + Math.random() * 40; this.dyn = !!(WEATHER[key] && WEATHER[key].dyn);
    this.tod = o.tod != null ? o.tod : def.tod; this.indoor = !!TTYPES[def.type].indoor; this.wet = (/rain|heavy|storm/.test(key)) ? 0.7 : (def.type === 'mud' ? 0.35 : 0); this.snowAcc = key === 'snow' || def.type === 'snow' ? 0.8 : 0;
    this.wind = { x: Math.cos(def.seed) * 0.8, z: Math.sin(def.seed) * 0.8 };
    this.computeEnv(0); prog(0.88, 'Fahrer werden aufgestellt…');
    // Fahrer
    const grid = o.grid || [], pl = o.player; let slot = o.slot != null ? o.slot : (this.mode === 'race' ? Math.min(grid.length, Math.floor(Math.random() * (grid.length + 1))) : 0);
    const all = grid.slice(); if (pl && !o.spectate) all.splice(Math.min(slot, all.length), 0, Object.assign({ player: true }, pl));
    const df = DIFF[Settings.difficulty] || DIFF.normal; const aiMul = o.aiMul != null ? o.aiMul : 1;
    all.forEach((g, i) => {
      const cfg = g.cfg; const b = new Bike(g.spec, cfg, { name: g.name || 'Fahrer', skill: g.player ? 1 : clamp(g.skill * aiMul, 0.55, 1.08), player: !!g.player, id: i, gear: g.gear, powerMul: g.player ? (Profile.team().bonus.power || 1) : 1 });
      b.paceVar = 0.97 + 0.05 * Math.random(); b.isPlayer = !!g.player; b.rival = !!g.rival; b.launchRev = true; b.startIdx = i; b.bestLap = 1e9; b.lapT = []; b.lapsDone = 0; b.penalty = 0; b.tint = null; b.dirt = 0;
      const row = Math.floor(i / 2), col = i % 2, s = trk.L - 6 - row * 2.7, off = (col ? 1 : -1) * 2.0, q = trk.at(s, _sq);
      if (this.mode === 'free' || this.mode === 'stunt' || this.mode === 'showroom' || this.mode === 'training') { const q2 = trk.at(trk.L - 8, _sq); b.place(w, q2.x + q2.nx * (i ? 2 + i : 0), q2.z + q2.nz * (i ? 2 + i : 0), q2.psi, 0); b.s = trk.L - 8; }
      else { b.place(w, q.x + q.nx * off, q.z + q.nz * off, q.psi, 0); b.s = s; }
      b.prog = b.s - trk.L; b.progInit = true; b.laneBase = off * 0.8; b.hint = -1; b.gridP = [b.p[0], b.p[2]]; b.gridYaw = b.yaw;
      this.bikes.push(b); if (g.player) this.player = b;
    });
    if (!this.player) { this.player = this.bikes[0] || null; }
    this.dyn1 = GFX.makeDyn(60000); this.mb = new MB(60000); this.mb.keep = true;
    if (this.mode === 'time') this.loadGhost();
    if (this.mode === 'stunt') this.stunt = { score: 0, combo: 1, comboT: 0, time: o.stuntTime || 180, air: 0, tricks: [], best: 0, trick: '' };
    if (this.mode === 'training') this.train = { step: 0, t: 0, hold: 0, tasks: [{ t: 'Gib Gas und erreiche 60 km/h', f: s => s.player.speed * 3.6 > 60 }, { t: 'Fahre durch eine Kurve ohne Sturz (Lenken: A/D)', f: s => Math.abs(s.player.roll) > 0.35 && s.player.speed > 10 }, { t: 'Spring über eine Schanze (Flugzeit > 0,6 s)', f: s => s.player.maxAir > 0.6 }, { t: 'Fahre 3 s auf dem Hinterrad (Wheelie: Lenker nach hinten)', f: s => s.player.stats.wheelie > 3 }, { t: 'Bremse von 60 km/h auf unter 15 km/h', f: s => s.player.speed * 3.6 < 15 && s.trainHi }, { t: 'Beende eine Runde', f: s => s.player.lapsDone >= 1 }] };
    this.recStart(); this.state = this.mode === 'showroom' ? 'showroom' : (this.mode === 'free' || this.mode === 'stunt' || this.mode === 'training' ? 'racing' : (this.mode === 'spectate' ? 'intro' : 'intro')); this.introT = 0; if (this.mode === 'time') { this.state = 'intro'; }
    if (this.state === 'racing') { this.t = 0; }
    prog(1, 'Los geht’s!'); this.camInit();
  }
  // ---------- Umgebung ----------
  computeEnv(dt) {
    const c = this.wxCur, T = this.wxTarget; this.clock += dt;
    if (this.dyn && dt > 0) { this.wxTimer -= dt; if (this.wxTimer <= 0) { this.wxIdx = (this.wxIdx + 1 + Math.floor(Math.random() * 3)) % WX_SEQ.length; const k = WX_SEQ[this.wxIdx]; this.wxTarget = Object.assign({}, WEATHER[k]); this.wxKey = k; this.wxTimer = 70 + Math.random() * 60; this.msg('Wetter: ' + WEATHER[k].n, 2600, 'info'); } }
    for (const k of ['cloud', 'rain', 'fog', 'wind', 'storm', 'snow', 'sand']) c[k] += (T[k] - c[k]) * Math.min(1, dt * 0.08);
    const rain = this.indoor ? 0 : c.rain, drying = this.indoor ? 0 : (0.0035 + 0.01 * Math.max(0, 1 - c.cloud) * Math.max(0, Math.sin((this.tod - 6) / 24 * TAU)));
    if (dt > 0) { this.wet = clamp(this.wet + (rain > 0.05 ? rain * 0.012 * dt : -drying * dt), TTYPES[this.def.type].surf === 'mud' ? 0.3 : 0, 1); this.snowAcc = clamp(this.snowAcc + ((c.snow > 0.4 ? 0.006 : (this.def.type === 'snow' ? 0 : -0.004)) * dt), this.def.type === 'snow' ? 0.7 : 0, 1); }
    let flash = this.flash || 0; flash *= Math.exp(-7 * dt);
    if (c.storm > 0.5 && dt > 0) { this.nextFlash -= dt; if (this.nextFlash <= 0) { flash = 1; this.nextFlash = 3 + Math.random() * 9; this.thunder.push(0.4 + Math.random() * 2.2); } }
    this.flash = flash; for (let i = this.thunder.length - 1; i >= 0; i--) { this.thunder[i] -= dt; if (this.thunder[i] <= 0) { this.thunder.splice(i, 1); AU.sfx('thunder', 0.8); } }
    const wxLike = { cloud: this.indoor ? 0.1 : c.cloud, rain, fog: this.indoor ? 0 : c.fog, wind: this.indoor ? 0 : c.wind, storm: this.indoor ? 0 : c.storm, snow: c.snow, sand: c.sand, flash, wet: this.indoor ? 0 : this.wet, snowAcc: this.snowAcc, indoor: this.indoor, expo: this.indoor ? 1.15 : 1 };
    if (this.def.type === 'night' || this.indoor) wxLike.lampsOn = 1; else if (c.storm > 0.6) wxLike.lampsOn = 0.4;
    this.env = computeEnv(this.indoor ? 21 : this.tod, wxLike, this.clock); this.env.windX = this.wind.x * c.wind; this.env.windZ = this.wind.z * c.wind; this.env.rainI = rain; this.env.sandI = c.sand;
    if (this.indoor) { this.env.zen = [0.07, 0.075, 0.09]; this.env.hor = [0.1, 0.1, 0.12]; this.env.fogDen = 0.0011; }
    return this.env;
  }
  // ---------- Aufzeichnung ----------
  recStart() { this.rec = { snaps: [], t: [], n: this.bikes.length }; this.recAcc = 0; }
  recSnap() {
    const R = this.rec; if (!R || R.snaps.length > 9000) return; const a = new Float32Array(this.bikes.length * REC_F);
    this.bikes.forEach((b, i) => { const o = i * REC_F; a[o] = b.p[0]; a[o + 1] = b.p[1]; a[o + 2] = b.p[2]; a[o + 3] = b.yaw; a[o + 4] = b.pitch; a[o + 5] = b.roll; a[o + 6] = b.compF; a[o + 7] = b.compR; a[o + 8] = b.spinF; a[o + 9] = b.spinR; a[o + 10] = b.steer; a[o + 11] = b.rStand; a[o + 12] = b.rLean; a[o + 13] = b.rCrouch; a[o + 14] = b.crashed ? 1 : 0; a[o + 15] = b.rider ? 1 : 0; a[o + 16] = b.rd.p[0]; a[o + 17] = b.rd.p[1]; a[o + 18] = b.rd.p[2]; a[o + 19] = b.rd.a[0]; a[o + 20] = b.rd.a[1]; a[o + 21] = b.rd.a[2]; a[o + 22] = b.slopeRoll; a[o + 23] = b.speed; a[o + 24] = b.rpm; a[o + 25] = b.thr; });
    R.snaps.push(a); R.t.push(this.t);
  }
  startReplay() { if (!this.rec || this.rec.snaps.length < 4) return false; this.replay = { i: 0, f: 0, t: 0, paused: false, speed: 1, focus: this.bikes.indexOf(this.player), auto: true, last: this.rec.snaps.length - 1 }; this.state = 'replay'; this.camMode = 3; return true; }
  applySnap(a, o, b) { b.p[0] = a[o]; b.p[1] = a[o + 1]; b.p[2] = a[o + 2]; b.yaw = a[o + 3]; b.pitch = a[o + 4]; b.roll = a[o + 5]; b.compF = a[o + 6]; b.compR = a[o + 7]; b.spinF = a[o + 8]; b.spinR = a[o + 9]; b.steer = a[o + 10]; b.rStand = a[o + 11]; b.rLean = a[o + 12]; b.rCrouch = a[o + 13]; b.crashed = a[o + 14] > 0.5; b.rider = a[o + 15] > 0.5; b.rd.p = [a[o + 16], a[o + 17], a[o + 18]]; b.rd.a = [a[o + 19], a[o + 20], a[o + 21]]; b.slopeRoll = a[o + 22]; b.speed = a[o + 23]; b.rpm = a[o + 24]; b.thr = a[o + 25]; }
  replayStep(dt) {
    const R = this.replay, S = this.rec.snaps; if (!R.paused) R.f += dt * 20 * R.speed; if (R.f >= R.last) { R.f = R.last; R.paused = true; }
    const i = Math.min(R.last - 1, Math.floor(R.f)), k = R.f - i, A = S[i], B = S[Math.min(R.last, i + 1)];
    this.bikes.forEach((b, n) => { const o = n * REC_F; this.applySnap(k < 0.5 ? A : B, o, b); for (const c of [0, 1, 2, 16, 17, 18, 5, 6, 7, 10]) { const tmp = A[o + c] + (B[o + c] - A[o + c]) * k; if (c === 0) b.p[0] = tmp; else if (c === 1) b.p[1] = tmp; else if (c === 2) b.p[2] = tmp; else if (c === 5) b.roll = tmp; else if (c === 6) b.compF = tmp; else if (c === 7) b.compR = tmp; else if (c === 10) b.steer = tmp; else if (c === 16) b.rd.p[0] = tmp; else if (c === 17) b.rd.p[1] = tmp; else b.rd.p[2] = tmp; } b.yaw = wrapAng(A[o + 3] + wrapAng(B[o + 3] - A[o + 3]) * k); b.pitch = A[o + 4] + (B[o + 4] - A[o + 4]) * k; b.speed = A[o + 23]; });
    this.t = this.rec.t[i];
  }
  // ---------- Geist (Zeitfahren) ----------
  loadGhost() {
    const raw = Store.get('ghost_' + this.def.id); if (!raw || !raw.d || raw.d.length < 60) return; const spec = this.player.spec, cfg = Object.assign({}, this.player.cfg, { c1: '#39d0ff', c2: '#ffffff', c3: '#39d0ff', num: 'G' });
    const gb = new Bike(spec, cfg, { name: 'Geist', gear: { jersey: '#39d0ff', jersey2: '#ffffff', pants: '#2a3a55', boots: '#ffffff', gloves: '#ffffff', helm: '#39d0ff', helm2: '#ffffff', pat: 0, hp: 0 } }); gb.tint = [0.55, 0.9, 1.2]; this.ghost = { b: gb, d: raw.d, t: raw.t };
  }
  ghostUpdate() {
    const G = this.ghost; if (!G || this.state !== 'racing') return; const lt = this.t - this.lapStart, f = lt * 10, i = Math.floor(f), n = G.d.length / 12; if (i >= n - 1) { G.b.hidden = true; return; } G.b.hidden = false; const k = f - i, a = i * 12, b2 = (i + 1) * 12, d = G.d, gb = G.b;
    gb.p[0] = lerp(d[a], d[b2], k); gb.p[1] = lerp(d[a + 1], d[b2 + 1], k); gb.p[2] = lerp(d[a + 2], d[b2 + 2], k); gb.yaw = d[a + 3] + wrapAng(d[b2 + 3] - d[a + 3]) * k; gb.pitch = lerp(d[a + 4], d[b2 + 4], k); gb.roll = lerp(d[a + 5], d[b2 + 5], k); gb.spinF = lerp(d[a + 6], d[b2 + 6], k); gb.spinR = lerp(d[a + 7], d[b2 + 7], k); gb.steer = lerp(d[a + 8], d[b2 + 8], k); gb.rStand = d[a + 9]; gb.rLean = d[a + 10]; gb.rCrouch = d[a + 11]; gb.crashed = false; gb.rider = true;
  }
  ghostRecord() {
    const b = this.player; if (this.mode !== 'time' && this.mode !== 'race') return; const lt = this.t - this.lapStart; const idx = Math.floor(lt * 10); if (this.ghostRec.length / 12 > idx) return;
    const r2 = v => Math.round(v * 100) / 100; this.ghostRec.push(r2(b.p[0]), r2(b.p[1]), r2(b.p[2]), r2(b.yaw), r2(b.pitch), r2(b.roll), r2(b.spinF), r2(b.spinR), r2(b.steer), r2(b.rStand), r2(b.rLean), r2(b.rCrouch));
  }
  // ---------- Kamera ----------
  camInit() { const b = this.player; if (!b) return; this.camYaw = b.yaw; this.camY = b.p[1] + 2; this.updateCamera(0.016); }
  setCamMode(m) { this.camMode = m % 7; const n = ['Verfolger nah', 'Verfolger fern', 'Helmkamera', 'TV-Kamera', 'Drohne', 'Orbit (frei)', 'Seitenkamera'][this.camMode]; this.msg('Kamera: ' + n, 1100, 'info'); if (this.camMode === 5) { const b = this.camTarget(); this.free = { x: b.p[0], y: b.p[1], z: b.p[2], yaw: b.yaw + Math.PI, pit: -0.25, dist: 6 }; } }
  camTarget() { if (this.state === 'replay' && this.replay) return this.bikes[this.replay.focus] || this.player; if (this.mode === 'spectate') return this.specTarget || this.bikes[0]; return this.player; }
  updateCamera(dt) {
    const b = this.camTarget(); if (!b) return; const w = this.world, cam = this.cam, p = b.p, sp = b.speed || 0; let cm = this.camMode; if (this.state === 'intro' && this.mode !== 'showroom') cm = -1; if (this.mode === 'showroom') cm = 7;
    const hx = Math.sin(b.yaw), hz = Math.cos(b.yaw); let fov = Settings.fov + Math.min(14, sp * 0.22); const kk = 1 - Math.exp(-dt * 4);
    const vy = sp > 5 ? Math.atan2(b.v[0], b.v[2]) : b.yaw;
    const dy = wrapAng((b.crashed ? this.camYaw : (sp > 5 ? vy + wrapAng(b.yaw - vy) * 0.6 : b.yaw)) - this.camYaw); this.camYaw += dy * (dt ? 1 - Math.exp(-dt * 5) : 1);
    const cs = Math.sin(this.camYaw), cc = Math.cos(this.camYaw); this.camY += (p[1] - this.camY) * (dt ? 1 - Math.exp(-dt * 7) : 1);
    let pos, tgt;
    if (cm === 0 || cm === 1) { const D = cm === 0 ? 4.4 : 8.5, Hh = cm === 0 ? 1.7 : 3.3; pos = [p[0] - cs * D, this.camY + Hh, p[2] - cc * D]; tgt = [p[0] + cs * 6, p[1] + 1.15, p[2] + cc * 6]; }
    else if (cm === 2) { const up = [Math.sin(b.pitch) * -hx, Math.cos(b.pitch), Math.sin(b.pitch) * -hz]; pos = [p[0] + hx * 0.25 + Math.cos(b.yaw) * Math.sin(b.roll) * 0.7, p[1] + 1.12 + Math.cos(b.pitch) * 0.1, p[2] + hz * 0.25 - Math.sin(b.yaw) * Math.sin(b.roll) * 0.7]; tgt = [pos[0] + hx * Math.cos(b.pitch * 0.5) * 10, pos[1] + Math.sin(b.pitch * 0.6) * 10 - 0.15, pos[2] + hz * 10]; fov += 12; cam.up = [Math.sin(b.roll * 0.4) * Math.cos(b.yaw) * -1, 1, Math.sin(b.roll * 0.4) * Math.sin(b.yaw)]; }
    else if (cm === 3) { // TV: fester Punkt neben der Strecke voraus
      const trk = this.trk; if (!this.tvPos || this.tvFor !== b || Math.hypot(this.tvPos[0] - p[0], this.tvPos[2] - p[2]) > 70 || (this.tvPos.pass && Math.hypot(this.tvPos[0] - p[0], this.tvPos[2] - p[2]) > 55) || this.tvAge > 9) {
        const q = trk.at(b.s + 28 + Math.min(40, sp * 1.6), _sq2), side = (Math.random() < 0.5 ? 1 : -1), lat = trk.hw + 5 + Math.random() * 6; const x = q.x + q.nx * side * lat, z = q.z + q.nz * side * lat; this.tvPos = [x, w.h(x, z) + 1.6 + Math.random() * 1.8, z]; this.tvFor = b; this.tvAge = 0;
      } this.tvAge = (this.tvAge || 0) + dt; pos = this.tvPos.slice(); tgt = [p[0] + b.v[0] * 0.15, p[1] + 0.9, p[2] + b.v[2] * 0.15]; const d = Math.hypot(tgt[0] - pos[0], tgt[2] - pos[2]); fov = clamp(78 - d * 0.55, 26, 66);
    }
    else if (cm === 4) { pos = [p[0] - cs * 7, p[1] + 26, p[2] - cc * 7]; tgt = [p[0] + cs * 4, p[1], p[2] + cc * 4]; fov = 62; }
    else if (cm === 5) { const F = this.free; if (this.state !== 'replay' && !this.photo) { F.x += (p[0] - F.x) * Math.min(1, dt * 3); F.y += (p[1] + 1 - F.y) * Math.min(1, dt * 3); F.z += (p[2] - F.z) * Math.min(1, dt * 3); } const cp = Math.cos(F.pit); pos = [F.x + Math.sin(F.yaw) * cp * F.dist, F.y - Math.sin(F.pit) * F.dist, F.z + Math.cos(F.yaw) * cp * F.dist]; tgt = [F.x, F.y + 0.6, F.z]; fov = Settings.fov - 12; }
    else if (cm === 6) { const side = Math.floor(this.t / 8) % 2 ? 1 : -1; pos = [p[0] + Math.cos(b.yaw) * side * 3.2 - hx * 0.8, p[1] + 0.9, p[2] - Math.sin(b.yaw) * side * 3.2 - hz * 0.8]; tgt = [p[0] + hx * 0.6, p[1] + 0.7, p[2] + hz * 0.6]; fov = 58; }
    else if (cm === 7) { const t = this.clock * 0.25 + (this.orbit || 0), R = this.orbitR || 4.3, cy = this.orbitY != null ? this.orbitY : 1.15, off = this.orbitOff || 0; pos = [p[0] + Math.sin(t) * R, p[1] + cy, p[2] + Math.cos(t) * R]; tgt = [p[0] - Math.cos(t) * off, p[1] + 0.35, p[2] + Math.sin(t) * off]; fov = 48; }
    else { // Intro: Kranfahrt um die Startgerade
      const g = w.props.start || { x: p[0], z: p[2], tx: 0, tz: 1, nx: 1, nz: 0 }, k = Math.min(1, this.introT / 4.2), a = k * 1.1; const ax = g.x + g.tx * (10 - k * 26) + g.nx * (14 - 12 * k) , az = g.z + g.tz * (10 - k * 26) + g.nz * (14 - 12 * k); pos = [ax, w.h(g.x, g.z) + 8 - 5.5 * k, az]; tgt = [g.x - g.tx * 6, w.h(g.x, g.z) + 1, g.z - g.tz * 6]; fov = 60;
    }
    // Kamera nicht unter Boden; Schüttelei
    const gh = w.h(pos[0], pos[2]) + 0.55; if (pos[1] < gh) pos[1] = gh; if (cm !== 2) cam.up = [0, 1, 0]; if (this.shake > 0.001) { const s = this.shake; pos[0] += (Math.random() - 0.5) * s * 0.35; pos[1] += (Math.random() - 0.5) * s * 0.35; pos[2] += (Math.random() - 0.5) * s * 0.35; this.shake *= Math.exp(-dt * 5); }
    const kp = (cm === 3 || cm === 6 || cm < 0 || cm === 7 || !dt) ? 1 : 1; cam.pos = pos; cam.target = tgt; cam.fov = fov; cam.near = 0.12; cam.far = Settings.drawDist * 2.2 + 400;
  }
  // ---------- Update ----------
  update(dt, inp) {
    dt = Math.min(dt, 1 / 20); const raw = dt;
    if (this.state === 'replay') { const R = this.replay; if (R.auto && !R.paused) { /* Autoregie: alle 9 s wechseln */ R.dirT = (R.dirT || 0) + dt; if (R.dirT > 9) { R.dirT = 0; this.camMode = [0, 3, 6, 3, 4, 3][Math.floor(Math.random() * 6)]; this.tvPos = null; if (Math.random() < 0.5) R.focus = Math.floor(Math.random() * this.bikes.length); } } this.replayStep(dt); this.computeEnv(dt); this.updateCamera(dt); FX.update(dt, this.wind); this.fxFrame(dt, true); return; }
    dt *= this.timeScale; const w = this.world, trk = this.trk, env = this.computeEnv(dt), P = this.player;
    for (const m of this.msgs) m.t += raw * 1000; this.msgs = this.msgs.filter(m => m.t < m.ms);
    if (this.state === 'showroom') { this.updateCamera(raw); for (const b of this.bikes) { b.update(dt, w, env, this); } this.fxFrame(dt, true); return; }
    if (this.state === 'intro') { this.introT += raw; for (const b of this.bikes) this.holdBike(b, dt); if (this.introT > 4.2 || (inp && inp.skip)) { this.state = 'countdown'; this.cdT = 0; this.light = 0; this.camMode = this.o.cam != null ? this.o.cam : Settings.camera; this.camInit(); } this.updateCamera(raw); this.fxFrame(dt, true); return; }
    if (this.state === 'countdown') {
      this.cdT += raw; const n = Math.floor(this.cdT / 0.9); if (n !== this.light && n <= 3) { this.light = n; if (n <= 3 && n > 0) AU.sfx('beep'); }
      for (const b of this.bikes) this.holdBike(b, dt, b === P ? inp : null);
      if (this.cdT > 3.4 + (this.o.startDelay || 0.4)) { this.state = 'racing'; this.t = 0; this.light = 4; AU.sfx('go'); this.msg('LOS!', 1200, 'go'); this.bikes.forEach(b => b.lapStart = 0); this.lapStart = 0; AU.say('Los'); }
      this.updateCamera(raw); this.fxFrame(dt, false); return;
    }
    // --- Fahren ---
    this.t += dt;
    for (const b of this.bikes) {
      if (b === P && !(this.mode === 'spectate') && !this.autopilot) this.playerControl(b, inp, dt); else this.aiControl(b, dt);
      b.update(dt, w, env, this); this.afterBike(b, dt);
    }
    this.collisions(dt); this.rankBikes(); if (this.mode === 'race') this.raceLogic(dt); else if (this.mode === 'time') this.timeLogic(dt); else if (this.mode === 'stunt') this.stuntLogic(dt); else if (this.mode === 'training') this.trainLogic(dt); else if (this.mode === 'free') this.freeLogic(dt);
    this.ghostUpdate(); this.recAcc += raw; if (this.recAcc >= 0.05) { this.recAcc -= 0.05; this.recSnap(); }
    this.updateCamera(raw); this.fxFrame(dt, false);
    if (this.state === 'finishing') { this.finT += raw; if (this.finT > 4.5 && !this.resultDone) this.finish(); }
  }
  holdBike(b, dt, inp) {
    b.in = { thr: 0, brk: 1, steer: 0, lean: 0, hop: 0 }; b.update(dt, this.world, this.env, this); b.p[0] = b.gridP[0]; b.p[2] = b.gridP[1]; b.v[0] = 0; b.v[2] = 0; b.yaw = b.gridYaw; b.yawRate = 0; b.roll *= 0.9;
    const thr = b === this.player ? (inp ? inp.thr : 0) : (this.state === 'countdown' && this.cdT > 2 ? 0.6 : 0.2); b.rpm += ((0.28 + thr * 0.7) - b.rpm) * Math.min(1, dt * 8); b.thr = thr;
  }
  playerControl(b, inp, dt) {
    if (!inp) { b.in = { thr: 0, brk: 0, steer: 0, lean: 0, hop: 0 }; return; }
    if (b.crashed) { // aufrichten
      b.in = { thr: 0, brk: 0, steer: 0, lean: 0, hop: 0 }; b.rightP = (b.rightP || 0); if (b.crashT > 0.9) { if (inp.tap) { b.rightP += 0.17; AU.sfx('click', 0.3); } b.rightP = Math.max(0, b.rightP - 0.28 * dt); if (b.rightP >= 1 || b.crashT > 7 || inp.respawn) { this.remount(b, inp.respawn); if (this.mode === 'race') { b.penalty += inp.respawn ? 3 : 0; } } } return; }
    const df = DIFF[Settings.difficulty] || DIFF.normal; b.in = { thr: inp.thr, brk: inp.brk, steer: inp.steer * Settings.sens, lean: inp.lean, hop: inp.hop ? 1 : 0 };
    if (inp.respawn) { this.remount(b, true); b.penalty += this.mode === 'race' ? 3 : 0; this.msg('Zurück auf die Strecke', 1500, 'info'); }
  }
  aiControl(b, dt) { if (b.finished && this.state !== 'racing') { b.in = { thr: 0.2, brk: 0.4, steer: 0, lean: 0, hop: 0 }; trackProgress(b, this.trk); return; } if (b.finished) { aiDrive(b, this, dt); b.in.thr *= 0.5; return; } if (b.crashed) { b.aiRecT = (b.aiRecT || 0) + dt; b.in = { thr: 0, brk: 0, steer: 0, lean: 0, hop: 0 }; if (b.aiRecT > 2.4 + (b.id % 3) * 0.6) { b.aiRecT = 0; this.remount(b, true); } return; } b.stuckT = (this.state === 'racing' && (b.speed || 0) < 1.2) ? (b.stuckT || 0) + dt : 0; if (b.stuckT > 3.5) { b.stuckT = 0; this.remount(b, true); return; } aiDrive(b, this, dt); }
  remount(b, onTrack) {
    const trk = this.trk, w = this.world; trackProgress(b, trk); const q = trk.at(b.s, _sq); let x = b.p[0], z = b.p[2];
    if (onTrack || Math.abs(b.lat) > trk.hw + 2 || w.obstNear(x, z, 1.4, 999)) { const off = clamp(b.lat, -(trk.hw - 1.8), trk.hw - 1.8); x = q.x + q.nx * off; z = q.z + q.nz * off; }
    b.place(w, x, z, q.psi, 0); b.rider = true; b.crashed = false; b.rightP = 0; b.hint = -1; b.dnfT = 0; b.in = { thr: 0, brk: 0, steer: 0, lean: 0, hop: 0 }; b.gear = 0; b.rpm = 0.3; if (b === this.player) this.camYaw = b.yaw;
  }
  afterBike(b, dt) {
    const w = this.world, env = this.env; if (!b.isPlayer) trackProgress(b, this.trk); else trackProgress(b, this.trk);
    for (const e of b.events) {
      const dc = Math.hypot(b.p[0] - this.cam.pos[0], b.p[2] - this.cam.pos[2]), vol = clamp(1 - dc / 90, 0, 1), pan = clamp(this.camRel(b), -1, 1);
      if (e.t === 'land') { if (e.imp > 4) { FX.burst(b.p[0], w.h(b.p[0], b.p[2]), b.p[2], SURF[b.surfId], Math.min(18, 3 + e.imp * 1.4), 1.5, 3 + e.imp * 0.3); AU.sfx('land', vol * Math.min(1, e.imp / 12), pan); if (b === this.player) { this.shake = Math.max(this.shake, Math.min(1, e.imp / 14)); } } this.stuntLand(b, e); }
      else if (e.t === 'crash') { b.stats.crashes = b.stats.crashes; FX.burst(b.p[0], w.h(b.p[0], b.p[2]), b.p[2], SURF[b.surfId], 22, 3, 6); FX.sparks(b.p[0], w.h(b.p[0], b.p[2]), b.p[2], b.v[0], b.v[2], 14); AU.sfx('crash', vol, pan); if (b === this.player) { this.shake = 1; AU.vibrate(180); this.stuntCrash(); if (this.mode === 'race') this.msg('Sturz! Gas tippen zum Aufrichten', 2600, 'warn'); else this.msg('Sturz! Gas tippen zum Aufrichten', 2200, 'warn'); } else if (this.player && Math.abs(b.s - this.player.s) < 80 && this.mode === 'race') this.flagT = 3; }
      else if (e.t === 'hit') { AU.sfx('hit', vol * 0.6, pan); FX.sparks(b.p[0], b.p[1], b.p[2], 0, 0, 3); }
      else if (e.t === 'shift' && b === this.player) AU.sfx('shift', 0.5);
    }
    // Reifenspuren, Staub, Boden verformen
    if (this.world) {
      if (!b.crashed) { const S = SURF[b.surfId] || SURF[0], hx = Math.sin(b.yaw), hz = Math.cos(b.yaw), sp = b.speed;
        if (b.gR && S.soft > 0.05 && sp > 1) { const depth = S.soft * (0.004 + 0.0025 * Math.min(1, sp / 15)) * (1 + this.wet * 0.9) * (b.mass / 190), rx = b.p[0] - hx * 0.72, rz = b.p[2] - hz * 0.72; w.deform(rx, rz, depth * (b.thr * 0.7 + 0.4), 0.02 * S.soft + 0.012, 0.22 + S.soft * 0.2); }
        if (b.gF && S.soft > 0.05 && sp > 1) { const fx = b.p[0] + hx * 0.78, fz = b.p[2] + hz * 0.78; w.deform(fx, fz, S.soft * 0.0025, 0.012, 0.14 + S.soft * 0.1); }
        // Schmutz
        if (b.gR && (S.mud || this.wet > 0.5) && sp > 4) b.dirt = Math.min(1, b.dirt + dt * 0.035 * (S.mud ? 1.6 : 0.6)); else if (this.wet > 0.4 && this.env.rainI > 0.2) b.dirt = Math.max(0, b.dirt - dt * 0.004);
        if (b.dirt > 0.02) { const k = 1 - b.dirt * 0.55; b.tint = [k + 0.07 * b.dirt, k * (0.92 + 0.08 * (1 - b.dirt)), k * (0.78 + 0.22 * (1 - b.dirt))]; } else b.tint = null; }
      FX.wheelFx(b, w, env, dt, this.cam.pos); FX.exhaust(b, dt, this.cam.pos);
    }
    // Statistik: Weg
    if (b === this.player) this.totalDist += b.speed * dt;
  }
  camRel(b) { const c = this.cam, dx = b.p[0] - c.pos[0], dz = b.p[2] - c.pos[2], fx = c.target[0] - c.pos[0], fz = c.target[2] - c.pos[2]; const l = Math.hypot(fx, fz) || 1, cross = (fx * dz - fz * dx) / l; return -cross / (Math.hypot(dx, dz) + 6) * 1.3; }
  collisions(dt) {
    const B = this.bikes, n = B.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = B[i], b = B[j]; if (a.crashed || b.crashed) continue; const dx = b.p[0] - a.p[0], dz = b.p[2] - a.p[2]; if (Math.abs(dx) > 1.3 || Math.abs(dz) > 1.3) continue; const d2 = dx * dx + dz * dz; if (d2 > 1.2 * 1.2 || Math.abs(a.p[1] - b.p[1]) > 1.6) continue;
      const d = Math.sqrt(d2) || 0.01, nx = dx / d, nz = dz / d, pen = 1.2 - d; a.p[0] -= nx * pen * 0.5; a.p[2] -= nz * pen * 0.5; b.p[0] += nx * pen * 0.5; b.p[2] += nz * pen * 0.5;
      const vr = (b.v[0] - a.v[0]) * nx + (b.v[2] - a.v[2]) * nz; if (vr < 0) { const imp = -vr * 0.42; a.v[0] -= nx * imp; a.v[2] -= nz * imp; b.v[0] += nx * imp; b.v[2] += nz * imp; if (-vr > 2.5) { AU.sfx('hit', 0.4, this.camRel(a)); FX.sparks((a.p[0] + b.p[0]) / 2, a.p[1], (a.p[2] + b.p[2]) / 2, 0, 0, 2); if (a === this.player || b === this.player) this.shake = Math.max(this.shake, 0.3); }
        const df = DIFF[Settings.difficulty] || DIFF.normal; if (-vr > df.coll && Math.random() < 0.5) { const victim = Math.abs(a.roll) > Math.abs(b.roll) ? a : b; victim.crash('collision'); } }
    }
  }
  rankBikes() {
    const B = this.bikes; this.order = B.slice().sort((a, b) => (b.finished ? 1e9 - b.finishT : 0) - (a.finished ? 1e9 - a.finishT : 0) || b.prog - a.prog); this.order.forEach((b, i) => b.place_ = i + 1);
  }
  // ---------- Rennlogik ----------
  lapCheck(b) {
    const L = this.trk.L, ld = Math.max(0, Math.floor(b.prog / L)); if (ld > b.lapsDone && ld < 99) {
      b.lapsDone = ld; const lt = this.t - (b.lapStart || 0) + (b.penalty - (b.penApplied || 0)); b.penApplied = b.penalty; b.lapStart = this.t; if (ld >= 1 && (!this.mode || true)) { b.lapT.push(lt); if (lt < b.bestLap) b.bestLap = lt; if (lt < this.fastLap && ld >= 1) this.fastLap = lt; }
      if (b === this.player) { AU.sfx('lap'); const prev = Profile.bestLap(this.def.id); const nb = Profile.recordLap(this.def.id, lt); if (nb) { this.newBest = true; this.msg('Neue Bestzeit: ' + fmtTime(lt), 2600, 'good'); if (this.ghostRec.length > 60 && (this.mode === 'time' || this.mode === 'race')) Store.set('ghost_' + this.def.id, { d: this.ghostRec.slice(), t: lt }); } else this.msg('Runde ' + ld + ': ' + fmtTime(lt) + (prev ? '  (' + (lt - prev >= 0 ? '+' : '−') + Math.abs(lt - prev).toFixed(2) + ')' : ''), 2200, 'info'); this.ghostRec = []; if (this.laps && ld === this.laps - 1 && this.mode === 'race') { this.msg('Letzte Runde!', 2000, 'warn'); AU.say('Letzte Runde'); } AU.sfx('cheer', 0.4); }
      if (this.mode === 'race' && ld >= this.laps && !b.finished) { b.finished = true; b.finishT = this.t + b.penalty; if (b === this.player) { this.state = 'finishing'; this.finT = 0; this.msg('Ziel! Platz ' + b.place_, 4000, 'good'); AU.sfx('fanfare'); AU.sfx('cheer', 0.8); AU.say('Zieleinlauf'); } }
    }
  }
  raceLogic(dt) {
    const P = this.player; for (const b of this.bikes) { this.lapCheck(b); }
    if (this.state === 'racing') {
      this.ghostRecord();
      // falsche Richtung / Streckenverlassen
      if (P && !P.crashed) { const q = this.trk.at(P.s, _sq), dir = P.v[0] * q.tx + P.v[2] * q.tz; if (dir < -2.5) this.wrongT += dt; else this.wrongT = Math.max(0, this.wrongT - dt); if (Math.abs(P.lat) > this.trk.hw + 16) { this.offT += dt; if (this.offT > 4) { this.offT = 0; this.remount(P, true); P.penalty += 5; this.msg('Strecke verlassen: +5 s', 2200, 'warn'); } } else this.offT = Math.max(0, this.offT - dt); }
      for (const b of this.bikes) if (!b.isPlayer && !b.crashed && Math.abs(b.lat) > this.trk.hw + 18) { this.remount(b, true); }
      // alle ins Ziel -> Ende; nach Spielerziel Timeout
      if (this.bikes.every(b => b.finished)) { if (this.state !== 'finishing') { this.state = 'finishing'; this.finT = 3; } }
    }
    if (this.state === 'finishing' && P.finished) { const left = this.bikes.filter(b => !b.finished); if (this.finT > 3 && !left.length) this.finT = 99; }
    this.flagT = Math.max(0, this.flagT - dt);
  }
  timeLogic(dt) { const P = this.player; this.lapCheck(P); this.ghostRecord(); this.flagT = 0; if (P && !P.crashed && Math.abs(P.lat) > this.trk.hw + 16) { this.offT += dt; if (this.offT > 3) { this.offT = 0; this.remount(P, true); this.msg('Zurück auf die Strecke', 1500, 'info'); } } }
  freeLogic(dt) { const P = this.player; this.lapCheck(P); if (P && !P.crashed && Math.abs(P.lat) > this.trk.hw + 400) this.remount(P, true); }
  // ---------- Stunt ----------
  stuntLand(b, e) {
    if (b !== this.player || !this.stunt) return; const S = this.stunt; const flips = Math.floor(Math.abs(b.flipAcc || 0) / 5.6), bad = b.crashed; if (bad) return;
    let pts = 0, name = []; if (e.air > 0.6) { pts += Math.round(e.air * 120); name.push('Flug ' + e.air.toFixed(1) + ' s'); } if (e.dist > 12) { pts += Math.round(e.dist * 8); name.push(Math.round(e.dist) + ' m Weite'); } if (b.lastFlips) { pts += b.lastFlips * 600; name.push(b.lastFlips + '× Salto'); } if (b.lastYaw > 1) { pts += 200 * b.lastYaw; name.push('Whip'); }
    if (pts > 0) { S.combo = Math.min(8, S.combo + 0.5); S.comboT = 6; const g = Math.round(pts * S.combo); S.score += g; S.trick = name.join(' + ') + '  +' + g; this.msg(S.trick, 2000, 'good'); AU.sfx('ok', 0.5); }
  }
  stuntCrash() { if (!this.stunt) return; this.stunt.combo = 1; this.stunt.comboT = 0; this.stunt.score = Math.max(0, this.stunt.score - 150); this.msg('Sturz: −150', 1400, 'warn'); }
  stuntLogic(dt) {
    const S = this.stunt, P = this.player; S.time -= dt; if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 1; }
    if (P.wheelieT > 0.6) { S.score += Math.round(dt * 40 * S.combo); S.trick = 'Wheelie x' + S.combo.toFixed(1); }
    if (P.air > 0 && P.air < 0.05) { P.lastFlips = 0; } if (P.air > 0.25) { P.lastFlips = Math.floor(Math.abs(P.flipAcc) / 5.6); P.lastYaw = Math.floor(Math.abs(P.yawAcc) / 3.14); }
    this.lapCheck(P); if (S.time <= 0 && !this.resultDone) { this.state = 'finishing'; this.finT = 3.6; this.msg('Zeit abgelaufen: ' + Math.round(S.score) + ' Punkte', 3000, 'good'); }
  }
  trainLogic(dt) { const T = this.train, P = this.player; this.lapCheck(P); if (P.speed * 3.6 > 62) this.trainHi = true; if (T.step < T.tasks.length && T.tasks[T.step].f(this)) { T.hold += dt; if (T.hold > 0.4) { T.hold = 0; T.step++; AU.sfx('ok'); this.msg(T.step >= T.tasks.length ? 'Training geschafft!' : 'Aufgabe erledigt!', 2000, 'good'); if (T.step === 5) this.trainHi = false; } } else T.hold = 0; if (T.step === 4 && P.speed * 3.6 > 62) this.trainHi = true; }
  // ---------- Ergebnis ----------
  finish() {
    if (this.resultDone) return; this.resultDone = true; const P = this.player, o = this.o; this.rankBikes(); const order = this.order;
    const fin = order.map((b, i) => ({ name: b.name, time: b.finished ? b.finishT : null, place: i + 1, best: b.bestLap < 1e8 ? b.bestLap : null, crashes: b.stats.crashes, me: b === P, lapsDone: b.lapsDone }));
    const res = { kind: this.mode === 'race' ? 'race' : this.mode === 'time' ? 'time' : this.mode === 'stunt' ? 'stunt' : this.mode === 'challenge' ? 'challenge' : 'free', mode: this.mode, track: this.def.id, trackDef: this.def, wx: this.wxKey, laps: this.laps, place: P.place_ || 1, total: this.bikes.length, field: this.bikes.length, time: P.finished ? P.finishT : null, bestLap: P.bestLap < 1e8 ? P.bestLap : null, fastest: P.bestLap < 1e8 && P.bestLap <= this.fastLap + 1e-6, crashes: P.stats.crashes, airTime: P.stats.airTime, flips: P.stats.flips, longJump: P.stats.longJump, wheelie: P.stats.wheelie, topSpeed: P.stats.topSpeed, dist: this.totalDist, dnf: this.mode === 'race' && !P.finished, finishers: fin, newBest: this.newBest, duration: this.t, score: this.stunt ? Math.round(this.stunt.score) : 0, career: !!o.career, cls: o.cls, evIdx: o.evIdx, prize: o.prize, reward: o.reward };
    this.result = res; if (this.onDone) this.onDone(res);
  }
  // ---------- Zeichnen ----------
  fxFrame(dt, still) {
    const cam = this.cam; FX.update(dt, this.wind); const e = this.env; if (!this.indoor && e.rainI > 0.1) FX.rainSplash(cam.pos, this.world, e.rainI, dt);
    if (this.player && !still) { const P = this.player; const ev = { x: P.speed }; }
  }
  drawBikes(cullPos) {
    const w = this.world, cam = this.cam, mb = this.mb, list = []; const hideRider = this.camMode === 2 && this.state !== 'replay' && this.mode !== 'showroom';
    for (const b of this.bikes) list.push(b); if (this.ghost && this.ghost.b && !this.ghost.b.hidden && this.mode === 'time') list.push(this.ghost.b);
    let batch = 0; GFX.useSolid({ detail: 0.3, metal: 0.4, spot: this.spot }); mb.reset();
    const flush = () => { if (mb.nv) { GFX.uploadDyn(this.dyn1, mb); GFX.drawMesh(this.dyn1, false); } mb.reset(); batch = 0; };
    for (const b of list) {
      const dx = b.p[0] - cam.pos[0], dz = b.p[2] - cam.pos[2], d2 = dx * dx + dz * dz; if (d2 > 330 * 330 && b !== this.player) continue; if (b !== this.camTarget() && !sphereVisible(GFX.fr.planes, b.p[0], b.p[1] + 0.8, b.p[2], 2.4)) continue;
      const lod = d2 > 70 * 70 ? 1 : 0; const rr = b.rider; if (hideRider && b === this.player) b.rider = false; drawBikeInto(mb, b, lod, cam.pos); b.rider = rr; if (++batch >= 5) flush();
    }
    flush();
  }
  render() {
    const cam = this.cam, env = this.env, w = this.world; if (!env) return; GFX.begin(env, cam); GFX.sky();
    const spot = (env.night > 0.5 || env.fogDen > 0.012 || env.lamp > 0.6) && this.player && !this.indoor ? (() => { const P = this.player, hx = Math.sin(P.yaw), hz = Math.cos(P.yaw); return { k: 1, pos: [P.p[0] + hx * 0.6, P.p[1] + 0.9, P.p[2] + hz * 0.6], dir: [hx, -0.12, hz], col: [1.6, 1.5, 1.2] }; })() : null; this.spot = spot; const o = { spot };
    w.drawBackdrop(cam.pos); w.drawTerrain(cam.pos, Settings.drawDist, o); w.drawDecor(cam.pos, Settings.drawDist, o); this.drawBikes();
    FX.drawRibs(w, cam.pos, env); if (Settings.shadows) FX.shadows(this.bikes.concat(this.ghost && !this.ghost.b.hidden ? [this.ghost.b] : []), w, cam.pos, env); FX.draw(cam.pos);
    if (!this.indoor) { if (env.rainI > 0.02) FX.rain(cam.pos, env.rainI, { x: this.env.windX * 6, z: this.env.windZ * 6 }, this.clock); if (this.wxCur.snow > 0.05) FX.snow(cam.pos, this.wxCur.snow, this.clock, { x: this.env.windX * 2, z: this.env.windZ * 2 }); if (env.sandI > 0.05) FX.sandStorm(cam.pos, env.sandI, this.clock, { x: 1, z: 0.2 }); }
    // Sonnenstrahlen / Blitz / Vignette
    const sd = env.sunDir, sp = GFX.project(cam.pos[0] + sd[0] * 900, cam.pos[1] + sd[1] * 900, cam.pos[2] + sd[2] * 900); const f = GFX.fr.fwd, vis = sd[0] * f[0] + sd[1] * f[1] + sd[2] * f[2];
    const ray = this.indoor ? 0 : clamp(vis * 1.4, 0, 1) * clamp(env.sunCol[0] * 0.9, 0, 1) * (1 - env.cloud * 0.8) * (env.night > 0.5 ? 0 : 0.7) * (Settings.quality === 'low' ? 0 : 1);
    GFX.post({ sun: [sp[0], sp[1]], ray, flash: env.flash * 0.7, time: this.clock, vig: 0.28 + (this.player && this.player.crashed ? 0.25 : 0), rayCol: [1.0, 0.85, 0.6] });
  }
  dispose() { if (this.world) this.world.dispose(); if (this.dyn1) GFX.freeMesh(this.dyn1); this.world = null; this.bikes = []; FX.reset(); }
}
