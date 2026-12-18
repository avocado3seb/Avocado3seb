// ===================== 99_main.js — Start, Hauptschleife, Spielsteuerung =====================
Settings.autoRes = Settings.autoRes !== false;
Session.prototype.replacePlayer = function (spec, cfg, gear) {
  const old = this.player, w = this.world, b = new Bike(spec, cfg, { name: Profile.d.name, player: true, gear: gear }); b.isPlayer = true; b.place(w, old.p[0], old.p[2], old.yaw, 0); b.dirt = Profile.d.dirt[Profile.d.cur] || 0; b.tint = b.dirt > 0.02 ? [1 - b.dirt * 0.5, 1 - b.dirt * 0.55, 1 - b.dirt * 0.7] : null; b.gridP = [b.p[0], b.p[2]]; b.gridYaw = b.yaw; b.lapT = []; b.bestLap = 1e9; b.lapsDone = 0; b.penalty = 0;
  const i = this.bikes.indexOf(old); this.bikes[i] = b; this.player = b;
};
const Game = {
  S: null, menuS: null, state: 'boot', opts: null, last: 0, fps: 60, fpsAcc: 0, fpsN: 0, lowT: 0, hiT: 0, hudOn: true, drag: null, loadingMenu: false,
  async boot() {
    const cv = $('#gl'); Profile.load(); GFX.init(cv); Input.init(); HUD.mount(document.body); UI.init(); this.bindEvents(cv);
    await this.buildMenu(); this.state = 'menu'; showLoading(false); UI.go('title', null, true); requestAnimationFrame(t => { this.last = t; this.frame(t); });
    this.bootHash();
  },
  bootHash() { const h = location.hash.slice(1); if (!h) return; const [cmd, a, b, c] = h.split(','); setTimeout(() => { const def = TRACK_BY_ID[a || 't0'] || TRACKS[0]; if (cmd === 'race') this.start({ mode: 'race', def, wx: b || def.wx, tod: def.tod, laps: 2, bikeId: Profile.d.cur, grid: Profile.field('amateur', 0, +(c || 7)), auto: true }); else if (cmd === 'free') this.start({ mode: 'free', def, wx: b || def.wx, tod: def.tod, bikeId: Profile.d.cur, grid: [], auto: true }); else if (cmd === 'time') this.start({ mode: 'time', def, wx: b || def.wx, tod: def.tod, bikeId: Profile.d.cur, grid: [], auto: true }); else if (cmd === 'ui') UI.go(a || 'title'); }, 300); },
  bindEvents(cv) {
    addEventListener('resize', () => { GFX.resize(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.state === 'play') this.pause(); AU.suspend(); } else AU.resume(); });
    cv.addEventListener('pointerdown', e => { AU.init(); this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; try { cv.setPointerCapture(e.pointerId); } catch (x) { } });
    cv.addEventListener('pointermove', e => { const d = this.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; const S = this.state === 'menu' ? this.menuS : this.S; if (!S) return; if (this.state === 'menu') { S.orbit = (S.orbit || 0) - dx * 0.008; S.orbitY = clamp((S.orbitY != null ? S.orbitY : 1.15) + dy * 0.01, 0.2, 3.2); } else if (this.state === 'photo' || (this.state === 'replay' && S.camMode === 5) || (this.state === 'play' && S.camMode === 5)) { const F = S.free; F.yaw -= dx * 0.008; F.pit = clamp(F.pit + dy * 0.006, -1.3, 1.2); } });
    const up = () => { this.drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', e => { e.preventDefault(); const S = this.state === 'menu' ? this.menuS : this.S; if (!S) return; if (this.state === 'menu') S.orbitR = clamp((S.orbitR || 4.3) * (1 + e.deltaY * 0.001), 2.2, 11); else if (S.camMode === 5) S.free.dist = clamp(S.free.dist * (1 + e.deltaY * 0.001), 1.5, 40); }, { passive: false });
  },
  applySettings() { GFX.resize(); AU.applySettings(); Input.refreshTouch(); document.body.classList.toggle('touchmode', Input.touch); },
  // ---------- Menü-Szene ----------
  async buildMenu() {
    if (this.menuS) return; const P = Profile.d, def = TRACK_BY_ID.t0, spec = Profile.spec(P.cur);
    const S = new Session({ mode: 'showroom', def, wx: 'sun', tod: 15.2, player: { spec, cfg: P.bikes[P.cur], gear: P.gear, name: P.name }, grid: [] }); S.orbitR = 5.8; S.orbitY = 1.45; S.orbitOff = 1.9; await S.load((f, t) => showLoading(true, t || 'Werkstatt wird aufgebaut…', f)); this.menuS = S; this.menuBike();
  },
  menuBike(id) { const S = this.menuS; if (!S) return; const P = Profile.d, bid = id || P.cur; S.replacePlayer(Profile.spec(bid), P.bikes[bid], P.gear); },
  menuBikeSpec(spec) { const S = this.menuS; if (!S || !spec) return; const cfg = { c1: spec.cols[0], c2: spec.cols[1] || '#111', c3: '#ffd000', pat: 1, stk: 1, seat: 0, num: Profile.d.num, plate: 0, rim: 0, rimCol: 0, tire: 'std', tune: { p: 0, h: 0, s: 0, g: 0 } }; S.replacePlayer(spec, cfg, Profile.d.gear); },
  menuCam(screen) { const S = this.menuS; if (!S) return; const close = ['garage', 'shop', 'bikeeditor'].includes(screen); S.orbitR = close ? 4.0 : 5.8; S.orbitOff = close ? 1.1 : 1.9; S.orbitY = close ? 1.1 : 1.45; },
  stopMenu() { if (this.menuS) { this.menuS.dispose(); this.menuS = null; } },
  // ---------- Start ----------
  async start(opts) {
    AU.init(); this.opts = opts; this.state = 'loading'; UI.hide(); UI.closeModal(); Input.enable(false); showLoading(true, 'Strecke wird gebaut…', 0); await nextFrame(); await yieldUI();
    try {
      this.stopMenu(); if (this.S) { this.S.dispose(); this.S = null; }
      const P = Profile.d, bid = opts.bikeId && P.bikes[opts.bikeId] ? opts.bikeId : P.cur, spec = Profile.spec(bid), cfg = P.bikes[bid];
      const o = Object.assign({}, opts, { player: { spec, cfg, gear: P.gear, name: P.name }, grid: opts.grid || [], spectate: !!opts.spectate }); if (opts.spectate) { o.grid = (opts.grid || []).concat([{ spec, cfg, gear: P.gear, name: P.name, skill: 0.9 }]); }
      const S = new Session(o); S.bikeId = bid; S.onDone = r => this.onResult(r, opts); S.autopilot = !!opts.auto;
      if (opts.cycle) S.cycle = true;
      await S.load((f, t) => showLoading(true, t || 'Strecke wird gebaut…', f)); if (S.player && !opts.spectate) S.player.dirt = P.dirt[bid] || 0;
      this.S = S; HUD.setTrack(S.trk); HUD.show(); this.hudOn = true; $('#hud').style.display = Settings.hud === false ? 'none' : 'block'; document.body.classList.toggle('touchmode', Input.touch); Input.clear(); Input.enable(true); Input.refreshTouch();
      this.state = 'play'; AU.music(S.mode === 'race' ? 'race' : 'garage'); showLoading(false);
      if (S.mode === 'free' || S.mode === 'stunt' || S.mode === 'training') S.msg(S.mode === 'stunt' ? 'Sammle Stunt-Punkte – Sprünge, Flips, Wheelies!' : S.mode === 'training' ? 'Folge den Aufgaben links' : (Input.touch ? 'Freies Fahren – ↺ zurück auf die Strecke, 📷 Kamera' : 'Freies Fahren – R: Respawn, C: Kamera, F: Foto'), 4000, 'info');
      if (S.state === 'intro') S.msg(Input.touch ? 'Antippen: Intro überspringen' : 'Leertaste/Enter: Intro überspringen', 2500, 'info');
    } catch (err) { console.error(err); showLoading(false); this.showError('Fehler beim Laden: ' + (err && err.stack || err)); this.toMenu(); }
  },
  showError(t) { const e = $('#err'); e.style.display = 'block'; e.textContent = t + '\n\n(Tippe zum Schließen)'; e.onclick = () => { e.style.display = 'none'; }; },
  restart() { UI.closeModal(); const o = Object.assign({}, this.opts); if (o.grid && o.grid.length === 0 && o.mode === 'race') o.grid = Profile.field('amateur', 0, 7); this.start(o); },
  async toMenu() { Input.enable(false); HUD.hide(); UI.closeModal(); if (this.S) { this.S.dispose(); this.S = null; } this.state = 'loading'; showLoading(true, 'Zurück zur Werkstatt…', 0.2); await nextFrame(); await this.buildMenu(); showLoading(false); this.state = 'menu'; AU.music('menu'); UI.resetHist(); UI.go('title', null, true); },
  afterResult() { const o = this.opts || {}; const to = o.career ? 'career' : o.tourney ? 'tourney' : o.challenge || o.season ? 'challenges' : 'title'; this.toMenu().then(() => { if (to !== 'title') UI.go(to); }); },
  // ---------- Pause / Foto / Replay ----------
  pause() { if (this.state !== 'play') return; this.state = 'pause'; UI.go('pause', null, true); AU.sfx('click'); },
  resume() { if (this.state !== 'pause') return; UI.hide(); this.state = 'play'; Input.clear(); },
  photo() { const S = this.S; if (!S) return; this.state = 'photo'; S.photo = true; S.prevCam = S.camMode; S.setCamMode(5); S.timeScale = 0; UI.S.pf = UI.S.pf || { b: 1, c: 1, s: 1 }; HUD.hide(); UI.go('photo', null, true); Input.enable(false); },
  endPhoto() { const S = this.S; S.photo = false; S.timeScale = 1; S.camMode = S.prevCam != null ? S.prevCam : 0; $('#gl').style.filter = ''; if (Settings.hud !== false) HUD.show(); this.state = 'pause'; Input.enable(true); UI.go('pause', null, true); },
  snap() { const S = this.S; S.render(); const src = $('#gl'); const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'), f = UI.S.pf; g.filter = `brightness(${f.b}) contrast(${f.c}) saturate(${f.s})`; g.drawImage(src, 0, 0); AU.sfx('photo'); Profile.d.stats.photos++; Profile.save(); let url = ''; try { url = c.toDataURL('image/jpeg', 0.92); } catch (e) { } UI.modal(`<h2>📷 Foto aufgenommen</h2>${url ? `<img src="${url}" style="max-width:100%;border-radius:10px" alt="Foto"><p class="muted">Zum Speichern das Bild lange drücken bzw. Rechtsklick → Bild speichern.</p>` : '<p>Foto konnte nicht erstellt werden.</p>'}<div class="row">${H.btn('Schließen', 'mclose', { cls: 'primary' })}</div>`); const ach = Profile.d.achievements; if (!ach.cam) { ach.cam = Date.now(); UI.toast('🏅 Erfolg: Fotograf', 'good'); Profile.save(); } },
  replay() { const S = this.S; if (S && S.startReplay()) { this.state = 'replay'; Input.enable(false); UI.go('replay', null, true); } },
  // ---------- Ergebnis ----------
  onResult(res, opts) {
    const P = Profile.d, S = this.S; const out = Profile.applyResult(res); this.lastOut = out;
    if (S && S.player && !opts.spectate) { P.dirt[S.bikeId] = S.player.dirt > 0.15 ? +S.player.dirt.toFixed(2) : 0; }
    if (opts.challenge) { const c = opts.challenge; let ok = false; switch (c.k) { case 'time': ok = res.bestLap && res.bestLap < (opts.goalTime || 0); break; case 'air': ok = res.airTime >= c.goal; break; case 'jump': ok = res.longJump >= c.goal; break; case 'stunt': ok = res.score >= c.goal; break; case 'win': ok = res.place === 1 && !res.dnf; break; case 'clean': ok = !res.dnf && res.crashes === 0; break; } if (ok && !P.weekly[c.id]) { P.weekly[c.id] = 1; Profile.addMoney(c.reward); out.money += c.reward; out.notes.push('Wochenaufgabe geschafft: +' + fmtMoney(c.reward)); } else if (!ok) out.notes.push('Aufgabe nicht geschafft – versuche es erneut.'); }
    if (opts.season && res.kind === 'race' && !res.dnf) { const [sn, i] = opts.season; P.seasonRes = P.seasonRes || {}; P.seasonRes[sn] = P.seasonRes[sn] || {}; if (!P.seasonRes[sn][i] || res.place < P.seasonRes[sn][i]) P.seasonRes[sn][i] = res.place; }
    if (opts.tourney && P.tourney) { const T = P.tourney, keep = T.round === 0 ? 6 : T.round === 1 ? 4 : 1; T.res[T.round] = res.place; const order = res.finishers.map(f => f.name); T.alive = order.slice(0, keep).filter(n => T.alive.includes(n)); if (!T.alive.includes(P.name)) { T.done = true; T.won = false; out.notes.push('Ausgeschieden.'); } else if (T.round >= 2) { T.done = true; T.won = true; P.trophies.push({ id: 'tourney', n: 'Turniersieg', rank: 1, t: Date.now() }); Profile.addMoney(12000); out.money += 12000; out.notes.push('🏆 Turnier gewonnen! +12.000 $'); } else { T.round++; out.notes.push('Weiter in die nächste Runde!'); } }
    Profile.save(); Input.enable(false); this.state = 'results'; HUD.hide(); if (S) { S.camMode = 3; S.tvPos = null; } UI.go('results', { res, out, career: opts.career ? opts.cls : null }, true); AU.music('menu');
  },
  // ---------- Hauptschleife ----------
  frame(ts) {
    requestAnimationFrame(t => this.frame(t)); let dt = (ts - this.last) / 1000; this.last = ts; if (!(dt > 0)) dt = 0.016; if (dt > 0.1) dt = 0.1;
    this.fpsAcc += dt; this.fpsN++; if (this.fpsAcc >= 0.5) { this.fps = this.fpsN / this.fpsAcc; HUD.fps = this.fps; this.autoRes(this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    try {
      const st = this.state, S = this.S;
      if (st === 'play' && S) {
        const inp = Input.read(dt);
        if (Input.take('pause')) { this.pause(); return; } if (Input.take('cam')) { S.setCamMode(S.camMode + 1); this.tvAge = 0; S.tvPos = null; } if (Input.take('slow')) { S.timeScale = S.timeScale === 1 ? 0.3 : 1; S.msg(S.timeScale < 1 ? 'Zeitlupe' : 'Normale Zeit', 900, 'info'); } if (Input.take('hud')) { this.hudOn = !this.hudOn; $('#hud').style.display = this.hudOn ? 'block' : 'none'; } if (Input.take('photo') && S.mode !== 'race') { this.photo(); return; }
        Input.take('next'); Input.take('prev'); S.update(dt, inp); S.render(); HUD.update(S, dt); this.audio(S, dt);
        if (S.mode === 'spectate') { if (Input.take('next')) this.specCycle(1); }
      } else if (st === 'menu' && this.menuS) { const M = this.menuS; M.update(dt, null); M.render(); }
      else if ((st === 'results') && S) { S.update(dt, null); S.render(); this.audio(S, dt, true); }
      else if (st === 'pause' && S) { S.updateCamera(0); S.render(); if (Input.take('pause')) this.resume(); AU.engines([]); AU.ambient(0, 0, 0, 0); }
      else if (st === 'photo' && S) { const F = S.free; const mv = 0.12 * F.dist; if (Input.take('pause')) { this.endPhoto(); return; } S.update(0.0001, null); S.render(); }
      else if (st === 'replay' && S) { S.update(dt, null); S.render(); this.audio(S, dt, true); if (S.replay) HUD.update(S, dt); }
    } catch (e) { if (!this.errShown) { this.errShown = true; console.error(e); this.showError('Laufzeitfehler: ' + (e && e.stack || e)); } }
  },
  specCycle(d) { const S = this.S; const i = S.bikes.indexOf(S.specTarget || S.bikes[0]); S.specTarget = S.bikes[(i + d + S.bikes.length) % S.bikes.length]; S.tvPos = null; },
  audio(S, dt, quiet) {
    const P = S.camTarget(); if (!P) return; const list = [{ rpm: P.rpm, thr: P.thr, vol: quiet ? 0.4 : (S.camMode === 2 ? 1.1 : 0.9), pan: 0, eng: P.spec.eng, load: P.gF || P.gR ? 0.6 : 0 }]; const cp = S.cam.pos;
    const near = S.bikes.filter(b => b !== P && !b.crashed).map(b => ({ b, d: Math.hypot(b.p[0] - cp[0], b.p[2] - cp[2]) })).filter(x => x.d < 90).sort((a, b) => a.d - b.d).slice(0, 4);
    for (const n of near) list.push({ rpm: n.b.rpm, thr: n.b.thr, vol: Math.pow(1 - n.d / 90, 1.6) * 0.6, pan: S.camRel(n.b), eng: n.b.spec.eng, load: 0.4 });
    AU.engines(list); let crowd = 0; const ps = S.world && S.world.props && S.world.props.stands; if (ps) for (const s of ps) { const d = Math.hypot(s.x - cp[0], s.z - cp[2]); crowd = Math.max(crowd, 1 - d / 110); }
    AU.ambient(P.speed, S.env ? S.env.rainI : 0, Math.max(0, crowd) * (S.indoor ? 1.5 : 1), S.env ? Math.hypot(S.env.windX || 0, S.env.windZ || 0) : 0);
  },
  autoRes(dt) {
    if (!Settings.autoRes || this.state === 'boot' || this.state === 'loading') { this.lowT = 0; this.hiT = 0; return; } const f = this.fps;
    if (f < 40) { this.lowT += dt; this.hiT = 0; if (this.lowT > 2 && Settings.resScale > 0.5) { Settings.resScale = Math.max(0.5, +(Settings.resScale - 0.1).toFixed(2)); this.lowT = 0; GFX.resize(); } } else if (f > 57) { this.hiT += dt; this.lowT = 0; const cap = (QUALITY[Settings.quality] || QUALITY.high).resScale; if (this.hiT > 8 && Settings.resScale < cap) { Settings.resScale = Math.min(cap, +(Settings.resScale + 0.05).toFixed(2)); this.hiT = 0; GFX.resize(); } } else { this.lowT = 0; this.hiT = 0; }
  }
};
// ---------- Pause-/Replay-/Foto-Bildschirme ----------
UI.A.resume = () => Game.resume(); UI.A.restart = () => Game.restart(); UI.A.tomenu = () => Game.toMenu(); UI.A.psettings = () => { UI.go('settings'); }; UI.A.pcam = () => { const S = Game.S; S.setCamMode(S.camMode + 1); UI.render(); }; UI.A.photo = () => Game.photo(); UI.A.replay = () => Game.replay();
UI.A.pfinish = () => { const S = Game.S; UI.hide(); Game.state = 'play'; S.finish(); };
UI.screens.pause = (() => { const base = UI.screens.pause; const f = () => { const S = Game.S; return `<div class="screen pause"><div class="panel narrow"><h2>PAUSE</h2><div class="stack">${H.btn('▶ Weiterfahren', 'resume', { cls: 'primary' })}${H.btn('↺ Neustart', 'restart')}${S && ['time', 'free', 'training', 'challenge'].includes(S.mode) ? H.btn('🏁 Beenden & Auswertung', 'pfinish') : ''}${S && S.mode !== 'race' ? H.btn('📷 Fotomodus', 'photo') : ''}${H.btn('🎥 Kamera: ' + ['Nah', 'Fern', 'Helm', 'TV', 'Drohne', 'Orbit', 'Seite'][S ? S.camMode : 0], 'pcam')}${H.btn('⚙ Einstellungen', 'psettings')}${H.btn('⏏ Hauptmenü', 'tomenu', { cls: 'danger' })}</div></div></div>`; }; f.clear = true; return f; })();
UI.screens.replay = () => { const S = Game.S, R = S && S.replay; if (!R) return ''; return `<div class="screen"><div class="sp"></div><div class="replaybar">${H.btn(R.paused ? '▶' : '❚❚', 'rpause')}${H.btn('0.25×', 'rspeed', { data: { v: 0.25 } })}${H.btn('1×', 'rspeed', { data: { v: 1 } })}${H.btn('2×', 'rspeed', { data: { v: 2 } })}${H.btn('⏮', 'rrestart')}${H.btn('🎥 Kamera', 'rcam')}${H.btn('◀ Fahrer', 'rfocus', { data: { d: -1 } })}${H.btn('Fahrer ▶', 'rfocus', { data: { d: 1 } })}${H.btn('Auto-Regie: ' + (R.auto ? 'an' : 'aus'), 'rauto')}${H.btn('✕ Beenden', 'rexit', { cls: 'danger' })}</div></div>`; };
UI.screens.replay.clear = true;
UI.A.rpause = () => { const R = Game.S.replay; R.paused = !R.paused; if (R.f >= R.last) { R.f = 0; R.paused = false; } UI.render(); }; UI.A.rspeed = d => { Game.S.replay.speed = +d.v; Game.S.replay.paused = false; UI.render(); }; UI.A.rrestart = () => { Game.S.replay.f = 0; Game.S.replay.paused = false; UI.render(); }; UI.A.rcam = () => { const S = Game.S; S.camMode = (S.camMode + 1) % 7; S.tvPos = null; S.replay.auto = false; if (S.camMode === 5) S.setCamMode(5); UI.render(); };
UI.A.rfocus = d => { const S = Game.S, R = S.replay; R.focus = (R.focus + +d.d + S.bikes.length) % S.bikes.length; S.tvPos = null; }; UI.A.rauto = () => { const R = Game.S.replay; R.auto = !R.auto; UI.render(); };
UI.A.rexit = () => { const S = Game.S; S.replay = null; S.state = 'finishing'; Game.state = 'results'; UI.go('results', { res: S.result, out: Game.lastOut || { money: 0, xp: 0, sponsor: [], notes: [], ach: [] }, career: Game.opts.career ? Game.opts.cls : null }, true); };
UI.screens.photo = () => { const f = UI.S.pf; return `<div class="screen"><div class="sp"></div><div class="photobar"><label>Helligkeit <input type="range" min="0.6" max="1.5" step="0.05" value="${f.b}" data-in="pf" data-k="b"></label><label>Kontrast <input type="range" min="0.6" max="1.6" step="0.05" value="${f.c}" data-in="pf" data-k="c"></label><label>Sättigung <input type="range" min="0" max="2" step="0.05" value="${f.s}" data-in="pf" data-k="s"></label>${H.btn('📷 Foto', 'snap', { cls: 'primary' })}${H.btn('Tageszeit +', 'ptod', { data: { d: 1 } })}${H.btn('Tageszeit −', 'ptod', { data: { d: -1 } })}${H.btn('✕ Zurück', 'pexit')}</div></div>`; };
UI.screens.photo.clear = true; UI.screens.photo.after = () => { const f = UI.S.pf; $('#gl').style.filter = `brightness(${f.b}) contrast(${f.c}) saturate(${f.s})`; };
UI.IN.pf = (v, el) => { UI.S.pf[el.dataset.k] = +v; $('#gl').style.filter = `brightness(${UI.S.pf.b}) contrast(${UI.S.pf.c}) saturate(${UI.S.pf.s})`; }; UI.A.snap = () => Game.snap(); UI.A.pexit = () => Game.endPhoto(); UI.A.ptod = d => { const S = Game.S; S.tod = (S.tod + 1.5 * +d.d + 24) % 24; S.computeEnv(0); };
// ---------- Start ----------
window.addEventListener('error', e => { if (Game.state !== 'play') { const el = $('#err'); if (el && !Game.errShown) { Game.errShown = true; el.style.display = 'block'; el.textContent = 'Fehler: ' + (e.message || e) + '\n' + (e.error && e.error.stack || ''); el.onclick = () => { el.style.display = 'none'; }; } } });
window.addEventListener('unhandledrejection', e => { const el = $('#err'); if (el && !Game.errShown) { Game.errShown = true; el.style.display = 'block'; el.textContent = 'Fehler: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason); el.onclick = () => { el.style.display = 'none'; }; } });
window.__game = Game; window.__dbg = { Profile, UI, Session, FX, AU, GFX, TRACKS, BIKES };
window.addEventListener('DOMContentLoaded', () => { showLoading(true, 'Starte…', 0.05); Game.boot().catch(e => { showLoading(false); Game.showError('Startfehler: ' + (e && e.stack || e)); }); });
