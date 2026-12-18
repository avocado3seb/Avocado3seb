// Match-Controller: verbindet Simulation, Renderer, HUD, Eingabe und Audio. Fester Zeitschritt mit Interpolation, Pause, Zuschauer, Replay.
import { GameView } from './render/view.js';
import { Sim, DT } from './sim/sim.js';
import { Controls } from './controls.js';
import { Hud } from './hud.js';
import { Audio_ } from './audio.js';
import { t } from './i18n.js';

export class Match {
  // ctx: { settings, emotes:[{id,glyph}], glyph(id), cb:{ onEnd(result, sim, rec), onQuit(), onStats? }, replay?: {inputs}, rec: bool, night? }
  constructor(app, cfg, ctx) {
    this.app = app; this.cfg = cfg; this.ctx = ctx; this.S = ctx.settings;
    const root = document.createElement('div'); root.className = 'match'; app.appendChild(root); this.root = root;
    this.view = new GameView(root, { quality: this.S.quality, viewMode: this.S.viewMode, shake: this.S.shake });
    this.sim = new Sim({ ...cfg, wantEvents: true });
    this.view.loadSim(this.sim, { night: ctx.night ?? 0 });
    this.net = ctx.net || null; // Mehrspieler: { ls: Lockstep, slot, client, onLost }
    this.human = this.net ? this.net.slot : this.sim.players.findIndex((p) => p.isHuman);
    this.spectateIdx = 0; this.rec = ctx.rec ? { cfg, inputs: [], last: null } : null; this.replay = ctx.replay || null; this.replayPos = 0;
    this.hud = new Hud(root, this.view, { showFps: this.S.showFps, minimap: this.S.minimap, onPause: () => this.togglePause(), onBeep: () => Audio_.sfx('beep'), onGo: () => Audio_.sfx('go') });
    this.controls = this.human >= 0 && !this.replay ? new Controls(root, this.view, this.S, { onPause: () => this.togglePause(), onEmoteWheel: () => this.toggleEmoteWheel(), onZoom: () => { this.zoom = this.zoom === 1 ? 1.3 : 1; } }) : null;
    this.zoom = 1; this.acc = 0; this.last = performance.now(); this.paused = false; this.ended = false; this.endShown = false; this.timeScale = 1; this.pending = [];
    this.focusId = null; this.lookV = { x: 0, y: 0 };
    root.addEventListener('pointerdown', (e) => { Audio_.init(); if (this.human < 0 && !e.target.closest('button')) this.spectateIdx++; });
    if (this.human < 0 || this.replay) this.buildSpecBar();
    Audio_.init(); Audio_.playMusic(this.sim.arena.themeId, 'battle');
    this.raf = requestAnimationFrame((n) => this.frame(n));
    this._vis = () => { if (document.hidden && !this.paused && this.human >= 0 && !this.replay && !this.net) this.togglePause(true); }; document.addEventListener('visibilitychange', this._vis);
    this.sim.introAt = null; this.prevPhase = this.sim.phase;
    this.stopped = false;
    if (this.sim.phase === 'intro') this.hud.banner(this.modeTitle(), { ms: 2400, cls: 'mode' });
  }
  modeTitle() { return this.ctx.title || ''; }
  get me() { return this.human >= 0 ? this.sim.players[this.human] : null; }

  buildSpecBar() {
    const b = document.createElement('div'); b.className = 'spec-bar tc';
    b.innerHTML = `<button data-a="prev">◀</button><span class="sn"></span><button data-a="next">▶</button><button data-a="speed">1×</button><button data-a="exit">✕ ${t('Beenden')}</button>`;
    this.root.appendChild(b); this.specBar = b;
    b.addEventListener('click', (e) => { const a = e.target.dataset.a; if (!a) return; Audio_.sfx('ui'); if (a === 'prev') this.spectateIdx--; else if (a === 'next') this.spectateIdx++; else if (a === 'speed') { this.timeScale = this.timeScale === 1 ? 2 : this.timeScale === 2 ? 4 : this.timeScale === 4 ? 0.5 : 1; e.target.textContent = this.timeScale + '×'; } else if (a === 'exit') this.quit(); });
  }
  focusEnt() {
    const sim = this.sim, me = this.me;
    if (me && me.alive) return me;
    // Tot: Teamkamerad oder Killer ansehen
    const alive = sim.players.filter((p) => p.alive && (me ? p.team === me.team : true));
    const pool = alive.length ? alive : sim.players.filter((p) => p.alive);
    if (!pool.length) return me || sim.players[0];
    if (me) { const killer = sim.byId(me.lastAttacker); if (!alive.length && killer?.alive) return killer; return pool[((this.spectateIdx % pool.length) + pool.length) % pool.length]; }
    return pool[((this.spectateIdx % pool.length) + pool.length) % pool.length];
  }
  rel(e) { const f = this.focus; if (!f) return 1; if (e.id === f.id) return 2; return e.team === f.team ? 0 : 1; }
  pointers() {
    const sim = this.sim, f = this.focus; if (!f || !f.alive) return null; const out = [];
    for (const o of sim.objs) {
      if (o.type === 'ball') out.push({ x: o.x, y: o.y, color: '#ffffff', label: '⚽' });
      if (o.type === 'flag' && o.team !== f.team && o.x != null) out.push({ x: o.x, y: o.y, color: '#ffd23c', label: '⚑' });
      if (o.type === 'zone' && o.owner !== f.team && sim.mode?.id !== 'showdown') out.push({ x: o.x, y: o.y, color: '#ffd23c', label: '◎' });
    }
    for (const e of sim.ents) if (e.alive && (e.kind === 'safe' || e.kind === 'base') && e.team !== f.team) out.push({ x: e.x, y: e.y, color: '#ff5a5a', label: '🎯' });
    for (const p of sim.pickups) if (p.kind === 'star') out.push({ x: p.x, y: p.y, color: '#ffd23c', label: '★' });
    return out.slice(0, 4);
  }
  togglePause(force) {
    if (this.ended || this.replay) return; if (this.human < 0) return;
    if (this.net) { // Online läuft die Zeit weiter: Menü nur einblenden
      const open = force ?? !this.pauseEl; if (open && !this.pauseEl) this.showPause(); else if (!open) { this.pauseEl?.remove(); this.pauseEl = null; } Audio_.sfx(open ? 'ui' : 'back'); return;
    }
    this.paused = force ?? !this.paused; Audio_.sfx(this.paused ? 'ui' : 'back');
    if (this.paused) this.showPause(); else { this.pauseEl?.remove(); this.pauseEl = null; this.last = performance.now(); }
  }
  showPause() {
    const el = document.createElement('div'); el.className = 'pause-menu tc';
    const v = Audio_.vol;
    el.innerHTML = `<div class="card"><h2>${t('Pause')}</h2>
      <label>${t('Musik')}<input type="range" min="0" max="100" value="${Math.round(v.music * 100)}" data-v="music"></label>
      <label>${t('Effekte')}<input type="range" min="0" max="100" value="${Math.round(v.sfx * 100)}" data-v="sfx"></label>
      <button class="btn big green" data-a="resume">${t('Weiter')}</button>
      <button class="btn red" data-a="quit">${t('Aufgeben')}</button></div>`;
    this.root.appendChild(el); this.pauseEl = el;
    el.addEventListener('input', (e) => { const k = e.target.dataset.v; if (k) { Audio_.setVolumes({ [k]: e.target.value / 100 }); this.ctx.cb.onVolume?.(k, e.target.value / 100); } });
    el.addEventListener('click', (e) => { const a = e.target.dataset.a; if (a === 'resume') this.togglePause(false); else if (a === 'quit') this.quit(true); });
  }
  toggleEmoteWheel() {
    if (this.wheel) { this.wheel.remove(); this.wheel = null; return; }
    const em = this.ctx.emotes || []; if (!em.length) return;
    const w = document.createElement('div'); w.className = 'emote-wheel tc'; const n = em.length;
    w.innerHTML = em.map((e, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; return `<button data-i="${i}" style="left:calc(50% + ${Math.cos(a) * 86}px);top:calc(50% + ${Math.sin(a) * 86}px)">${e.glyph}</button>`; }).join('');
    this.root.appendChild(w); this.wheel = w;
    w.addEventListener('click', (e) => { const i = e.target.dataset.i; if (i != null) { this.controls.pulse.emote = +i; Audio_.sfx('emote'); } w.remove(); this.wheel = null; });
  }
  quit(forfeit) { if (this.stopped) return; this.destroy(); this.ctx.cb.onQuit?.(forfeit, this.sim); }
  destroy() {
    this.stopped = true; cancelAnimationFrame(this.raf); document.removeEventListener('visibilitychange', this._vis);
    this.net?.client?.close(); this.netEl?.remove();
    this.controls?.destroy(); this.hud.destroy(); this.view.dispose(); Audio_.stopMusic(); this.root.remove();
  }

  frame(now) {
    if (this.stopped) return;
    this.raf = requestAnimationFrame((n) => this.frame(n));
    let dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    if (this.sim.phase === 'play' && !this.paused) { this.fpsAcc = (this.fpsAcc || 0) + dt; this.fpsN = (this.fpsN || 0) + 1; if (this.fpsAcc > 4) { const fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0; if (fps < 28 && this.view.degrade?.()) this.hud.banner(t('Grafik wurde vereinfacht'), { ms: 1500 }); } }
    const sim = this.sim; const me = this.me;
    if (!this.paused) {
      this.acc += dt * this.timeScale;
      let steps = 0;
      while (this.acc >= DT && steps < 6) {
        if (this.net && !this.net.ls.ready(sim.tick)) { this.acc = Math.min(this.acc, DT * 2); break; }
        steps++; this.acc -= DT;
        // Eingabe (nur einmal pro Bild gelesen, aber pro Schritt angewandt)
        if (steps === 1 || !this.cur) this.readInput();
        if (this.net) { this.net.ls.prepare(sim, sim.tick, this.cur); if (this.cur && (this.cur.atk || this.cur.sup || this.cur.gad || this.cur.hyp || this.cur.emote)) this.cur = { ...this.cur, atk: 0, sup: 0, gad: 0, hyp: 0, emote: null }; }
        else if (this.cur) { sim.setInput(this.human, this.cur); if (this.cur.atk || this.cur.sup || this.cur.gad || this.cur.hyp) this.cur = { ...this.cur, atk: 0, sup: 0, gad: 0, hyp: 0, emote: null }; }
        if (this.replay) this.feedReplay();
        sim.step(DT);
        if (this.rec && me) this.record();
        if (sim.events.length) { this.pending.push(...sim.events); sim.events.length = 0; }
        if (sim.phase === 'play' && sim.introAt == null) sim.introAt = sim.t;
      }
      if (steps >= 6) this.acc = 0;
      if (this.net) this.netStatus();
    }
    const evs = this.pending; this.pending = [];
    this.focus = this.focusEnt(); const f = this.focus;
    const vt = f ? f.team : -1;
    // Eingabe → Zielanzeige / Kamera-Blick
    let look = null;
    if (me && me.alive && this.controls) { const a = this.lastAim; if (a) { const m = Math.min(1, a.dist / 10) * 0.5; look = { x: Math.cos(a.ang) * m, y: Math.sin(a.ang) * m }; } }
    if (look) { this.lookV.x += (look.x - this.lookV.x) * Math.min(1, dt * 4); this.lookV.y += (look.y - this.lookV.y) * Math.min(1, dt * 4); } else { this.lookV.x *= 0.9; this.lookV.y *= 0.9; }
    this.view.setAim(me && me.alive && this.paused === false ? this.aim : null);
    const ctx = { viewerTeam: this.sim.cfg.spectate && this.human < 0 ? -1 : vt, focus: f, focusId: f?.id, look: this.lookV, alpha: this.paused ? 1 : this.acc / DT, events: this.paused ? [] : evs, rel: (e) => this.rel(e), zoom: this.zoom, snap: false };
    this.view.render(sim, this.paused ? 0 : dt, ctx);
    this.handleAudio(evs, f);
    this.hud.update(sim, dt, { viewerTeam: ctx.viewerTeam, me: f && f.kind === 'brawler' ? f : null, focusId: f?.id, rel: ctx.rel, glyph: this.ctx.glyph, pointers: this.pointers() });
    if (this.controls && me) this.controls.updateButtons(me);
    if (this.specBar) this.specBar.querySelector('.sn').textContent = f ? f.name : '';
    // Dynamische Musik
    const hpF = me ? me.hp / me.maxHp : 1; Audio_.setIntensity(sim.phase === 'play' ? (0.35 + (hpF < 0.4 ? 0.3 : 0) + ((sim.hud?.timer ?? 99) < 20 && sim.hud?.timer > 0 ? 0.3 : 0)) : 0);
    // Todesanzeige
    this.deathUI(me);
    // Ende
    if (sim.over && !this.endShown) { this.endShown = true; this.onOver(); }
    if (sim.done && !this.ended) { this.ended = true; this.finish(); }
  }
  readInput() {
    const me = this.me; if (!this.controls || !me) { this.cur = null; return; }
    const r = this.controls.poll(this.sim, me); this.cur = r.inp; this.aim = r.aim;
    if (r.inp.aimAng != null) this.lastAim = { ang: r.inp.aimAng, dist: r.inp.aimDist };
    if (r.emote != null && this.ctx.emotes?.[r.emote]) { this.cur.emote = this.ctx.emotes[r.emote].id; }
    if (this.phaseLocked()) { this.cur.mx = 0; this.cur.my = 0; this.cur.atk = this.cur.sup = this.cur.gad = this.cur.hyp = 0; }
  }
  // Anzeige bei Verbindungsproblemen (wartet auf Mitspieler / Zustände weichen ab)
  netStatus() {
    const ls = this.net.ls; const el = this.netEl || (this.netEl = (() => { const d = document.createElement('div'); d.className = 'net-wait tc'; this.root.appendChild(d); return d; })());
    const wait = ls.stalled && ls.stallSince && Date.now() - ls.stallSince > 600;
    const nm = wait ? this.net.names?.[ls.waitingFor] || '…' : '';
    const txt = wait ? `⏳ ${t('Warte auf')} ${nm} …` : ls.desynced ? `⚠️ ${t('Spielstand weicht ab – ggf. anderer Browser')}` : '';
    if (el.textContent !== txt) { el.textContent = txt; el.style.display = txt ? '' : 'none'; }
  }
  phaseLocked() { return this.sim.phase !== 'play'; }
  record() {
    const c = this.cur; if (!c) return; const key = JSON.stringify([c.mx.toFixed(2), c.my.toFixed(2), (c.aimAng ?? 0).toFixed(2), (c.aimDist ?? 0).toFixed(1), c.atk, c.sup, c.gad, c.hyp, c.emote || 0]);
    if (key !== this.rec.last || c.atk || c.sup || c.gad || c.hyp || c.emote) { this.rec.inputs.push([this.sim.tick, +c.mx.toFixed(2), +c.my.toFixed(2), +(c.aimAng ?? 0).toFixed(2), +(c.aimDist ?? 0).toFixed(1), c.atk | 0, c.sup | 0, c.gad | 0, c.hyp | 0, c.emote || 0]); this.rec.last = key; }
  }
  feedReplay() {
    const L = this.replay.inputs; const tick = this.sim.tick + 1;
    while (this.replayPos < L.length && L[this.replayPos][0] <= tick) { const r = L[this.replayPos++]; this.replayCur = { mx: r[1], my: r[2], aimAng: r[3], aimDist: r[4], atk: r[5], sup: r[6], gad: r[7], hyp: r[8], emote: r[9] || null }; this.sim.setInput(this.replay.human, this.replayCur); }
  }
  handleAudio(evs, f) {
    if (!evs.length) return;
    const fx = f?.x ?? 0, fy = f?.y ?? 0, me = this.me; const S = this.sim;
    for (const e of evs) {
      const d = e.x != null ? Math.hypot(e.x - fx, e.y - fy) : 0; const pan = e.x != null ? Math.max(-1, Math.min(1, (e.x - fx) / 14)) : 0;
      switch (e.k) {
        case 'shoot': { const en = S.byId(e.id); Audio_.sfx('shoot', { kind: e.kind, pitch: en?.def?.voice?.pitch ?? 1, dist: d, pan, key: e.id, thr: 40 }); break; }
        case 'swing': Audio_.sfx('shoot', { kind: 'melee', dist: d, pan, key: 'sw', thr: 60 }); break;
        case 'beam': Audio_.sfx('shoot', { kind: 'beam', dist: d, pan, key: 'bm', thr: 80 }); break;
        case 'hit': Audio_.sfx('hit', { dist: d, pan, key: 'h', thr: 45, vol: e.id === f?.id ? 1.4 : 1 }); if (me && e.id === me.id) this.controls?.vibrate(35); break;
        case 'explode': Audio_.sfx('explode', { dist: d, pan, key: 'ex', thr: 70, vol: 0.5 + Math.min(1, e.r / 3) }); break;
        case 'death': Audio_.sfx('death', { dist: d, pan, key: 'd', thr: 80 }); if (me && e.id === me.id) { this.controls?.vibrate([80, 40, 120]); } break;
        case 'super': { Audio_.sfx('super', { dist: d, pan, pitch: S.byId(e.id)?.def?.voice?.pitch ?? 1 }); const en = S.byId(e.id); if (en?.def) Audio_.voice(en.def.voice); if (me && e.id === me.id) this.controls?.vibrate(60); break; }
        case 'hyper': Audio_.sfx('hyper', { dist: d }); break;
        case 'gadget': Audio_.sfx('gadget', { dist: d }); break;
        case 'pickup': Audio_.sfx('pickup', { dist: d, pan, thr: 60 }); break;
        case 'heal': Audio_.sfx('heal', { dist: d, thr: 200, key: 'hl' }); break;
        case 'land': Audio_.sfx(e.soft ? 'pad' : 'land', { dist: d }); break;
        case 'pad': Audio_.sfx('pad', { dist: d }); break;
        case 'tile': Audio_.sfx('tile', { dist: d, thr: 80 }); break;
        case 'goal': Audio_.sfx('goal'); break;
        case 'ballhit': Audio_.sfx('ballhit', { dist: d, thr: 60 }); break;
        case 'banner': this.hud.banner(e.text, { cls: 'ev' }); if (/Zone|Phase|Verlängerung/.test(e.text)) Audio_.sfx('warn'); break;
        case 'roar': Audio_.sfx('explode', { vol: 1.5 }); break;
        case 'bossdown': Audio_.jingle('win'); break;
        case 'waveclear': this.hud.banner(`${t('Welle')} ${e.wave} ${t('geschafft')}!`, { cls: 'ev' }); Audio_.sfx('reward'); break;
        case 'stars': Audio_.sfx('coin'); break;
        case 'revive': Audio_.sfx('reward'); break;
        case 'checkpoint': Audio_.sfx('pickup'); break;
        case 'spawn': if (e.respawn && me && e.id === me.id) { this.hud.flash('#ffffff'); } break;
        default: break;
      }
    }
  }
  deathUI(me) {
    if (!me) return; const el = this.q || (this.q = (() => { const d = document.createElement('div'); d.className = 'death-ui'; this.root.appendChild(d); return d; })());
    if (!me.alive && this.sim.phase === 'play') { const finite = Number.isFinite(me.respT); const k = killerName(this.sim, me); const txt = finite ? `<div class="big">${t('Besiegt von')} ${k}</div><div>${t('Wiedereinstieg in')} ${Math.max(0, Math.ceil(me.respT))} s</div>` : `<div class="big">${t('Besiegt von')} ${k}</div><div>${t('Du schaust zu')} – ${t('Tippen zum Wechseln')}</div>`; if (el.innerHTML !== txt) el.innerHTML = txt; el.style.display = ''; } else el.style.display = 'none';
  }
  onOver() {
    const r = this.sim.result, me = this.me; let txt, cls;
    const won = me ? r?.winTeam === me.team : r?.winTeam != null; const draw = r?.winTeam == null;
    if (this.human < 0) { txt = t('Ende'); cls = 'draw'; Audio_.jingle('win'); } else if (draw && !(this.sim.cfg.modeId === 'training')) { txt = t('Unentschieden'); cls = 'draw'; Audio_.jingle('draw'); } else if (won) { txt = t('SIEG!'); cls = 'win'; Audio_.jingle('win'); if (me?.def) Audio_.voice(me.def.voice, 'win'); } else { txt = t('NIEDERLAGE'); cls = 'lose'; Audio_.jingle('lose'); if (me?.def) Audio_.voice(me.def.voice, 'lose'); }
    const place = me?.place ? ` · ${t('Platz')} ${me.place}` : '';
    this.hud.banner(txt + (cls === 'draw' ? '' : place), { cls: 'result ' + cls, ms: 4000 });
    this.view.fx.flash = 0.8;
  }
  finish() {
    const rec = this.rec ? { cfg: this.cfg, inputs: this.rec.inputs, human: this.human } : null;
    this.destroy(); this.ctx.cb.onEnd?.(this.sim.result, this.sim, rec);
  }
}
function killerName(sim, me) { const f = [...sim.feed].reverse().find((x) => x.victim === me.id); return f?.kn || '—'; }
