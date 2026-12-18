// Match-HUD: Namensschilder/Lebensbalken (Canvas), Zeit/Punkte, Killfeed, Minimap, Banner, Spielerleiste
import { fmtTime } from './util.js';
import { T } from './sim/arena.js';
import { RARITY } from './data/brawlers.js';

const TEAM_HEX = ['#3b8cff', '#ff4d4d', '#35d07f', '#ffc233', '#b25cff', '#ff8a3c', '#2ee6d6', '#ff6fb1', '#a0a8b8', '#e0e0e0'];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Hud {
  constructor(root, view, opts = {}) {
    this.root = root; this.view = view; this.opts = opts; this.banners = []; this.lastFeed = 0; this.t = 0;
    const el = document.createElement('div'); el.className = 'hud'; this.el = el;
    el.innerHTML = `
      <canvas class="hud-world"></canvas>
      <div class="hud-top"><div class="hud-score left"></div><div class="hud-center"><div class="hud-timer"></div><div class="hud-sub"></div></div><div class="hud-score right"></div></div>
      <div class="hud-extra"></div>
      <div class="hud-boss"><div class="bn"></div><div class="bar"><i></i></div></div>
      <div class="hud-feed"></div>
      <canvas class="hud-mini" width="168" height="112"></canvas>
      <div class="hud-banner"></div>
      <div class="hud-count"></div>
      <div class="hud-me"><div class="portrait"></div><div class="col"><div class="nm"></div><div class="hpbar"><i></i><b></b></div><div class="ammo"><i></i><i></i><i></i></div><div class="sbar"><i></i></div></div></div>
      <button class="hud-pause tc" aria-label="Pause">❚❚</button>
      <div class="hud-spec"></div>
      <div class="hud-flash"></div>
      <div class="hud-fps"></div>`;
    root.appendChild(el);
    this.q = (s) => el.querySelector(s);
    this.cv = this.q('.hud-world'); this.cx = this.cv.getContext('2d'); this.mini = this.q('.hud-mini'); this.mx = this.mini.getContext('2d');
    this.q('.hud-pause').addEventListener('pointerdown', (e) => { e.stopPropagation(); opts.onPause?.(); });
    this.fps = { n: 0, t: 0, v: 0 };
    this.resize(); this._rs = () => this.resize(); addEventListener('resize', this._rs);
  }
  destroy() { removeEventListener('resize', this._rs); this.el.remove(); }
  resize() { const r = this.root.getBoundingClientRect(); const d = Math.min(2, devicePixelRatio || 1); this.W = r.width; this.H = r.height; this.cv.width = r.width * d; this.cv.height = r.height * d; this.cv.style.width = r.width + 'px'; this.cv.style.height = r.height + 'px'; this.d = d; }
  banner(text, o = {}) { const b = this.q('.hud-banner'); const n = document.createElement('div'); n.className = 'bn ' + (o.cls || ''); n.textContent = text; b.appendChild(n); setTimeout(() => n.remove(), o.ms || 2200); while (b.children.length > 3) b.firstChild.remove(); }
  flash(color) { const f = this.q('.hud-flash'); f.style.background = color; f.style.opacity = 0.55; this.flashT = 1; }

  update(sim, dt, ctx) {
    this.t += dt; const h = sim.hud || {}, me = ctx.me;
    this.fps.n++; this.fps.t += dt; if (this.fps.t > 0.5) { this.fps.v = Math.round(this.fps.n / this.fps.t); this.fps.n = 0; this.fps.t = 0; if (this.opts.showFps) this.q('.hud-fps').textContent = this.fps.v + ' FPS'; }
    if (this.flashT > 0) { this.flashT -= dt * 2.5; this.q('.hud-flash').style.opacity = Math.max(0, this.flashT) * 0.55; }
    this.drawTop(sim, h, ctx);
    this.drawMe(sim, me, ctx);
    this.drawFeed(sim, ctx);
    this.drawCountdown(sim);
    this.drawBoss(sim, h);
    this.drawMini(sim, ctx);
    this.drawWorld(sim, ctx);
  }
  drawTop(sim, h, ctx) {
    const vt = ctx.viewerTeam >= 0 ? ctx.viewerTeam : 0;
    const L = this.q('.hud-score.left'), R = this.q('.hud-score.right'), tm = this.q('.hud-timer'), sub = this.q('.hud-sub'), ex = this.q('.hud-extra');
    let l = '', r = '', timer = '', s = '', extra = '';
    const mode = h.mode;
    if (h.timer != null && mode !== 'training') timer = fmtTime(h.timer);
    if (mode === 'training') { timer = 'Training'; s = `DPS ${Math.round(h.dps || 0)}`; }
    if (h.scores && sim.players.length) {
      const a = h.scores[vt] ?? 0, b = h.scores[1 - vt] ?? 0, goal = h.goal;
      l = `<div class="pill t${vt}"><b>${a}</b>${goal ? `<small>/${goal}</small>` : ''}</div>`; r = `<div class="pill t${1 - vt}"><b>${b}</b>${goal ? `<small>/${goal}</small>` : ''}</div>`;
      if (mode === 'gem' && h.countdown != null && h.holder >= 0) s = `⏱ ${Math.ceil(h.countdown)} s`;
      if (mode === 'ko') s = `Runde ${h.round}`;
      if (mode === 'ball') s = h.sport === 'volley' ? 'Volleyball' : h.sport === 'basket' ? 'Basketball' : 'Brawl-Ball';
    }
    if (mode === 'showdown') { l = `<div class="pill t0">☠ <b>${h.alive}</b></div>`; s = h.zone ? '⚠ Zone schrumpft' : (h.teamsLeft ? 'Überlebende' : ''); }
    if (mode === 'ko' && h.alive) extra = `<div class="ko">${'●'.repeat(h.alive[vt])}${'○'.repeat(Math.max(0, 3 - h.alive[vt]))} · ${'●'.repeat(h.alive[1 - vt])}${'○'.repeat(Math.max(0, 3 - h.alive[1 - vt]))}</div>`;
    if (mode === 'heist' || mode === 'siege') { const a = h.safes?.[vt] ?? 1, b = h.safes?.[1 - vt] ?? 1; extra = `<div class="safes"><div class="sf mine"><i style="width:${a * 100}%"></i><span>Dein ${mode === 'heist' ? 'Tresor' : 'Basis'}</span></div><div class="sf theirs"><i style="width:${b * 100}%"></i><span>Gegner</span></div></div>`; }
    if (mode === 'pve') { l = h.maxWave ? `<div class="pill t0">Welle <b>${h.wave}</b><small>/${h.maxWave}</small></div>` : (h.wave != null ? `<div class="pill t0">Welle <b>${h.wave}</b></div>` : ''); r = h.enemies != null ? `<div class="pill t1">👾 <b>${h.enemies}</b></div>` : ''; }
    if (mode === 'race') { const rk = h.rank?.indexOf(ctx.focusId); if (rk >= 0) l = `<div class="pill t0">Platz <b>${rk + 1}</b><small>/${h.rank.length}</small></div>`; }
    if (mode === 'tasks' && h.tasks) { const p = h.prog?.[vt]; extra = `<div class="tasks">Aufgabe ${((p?.idx ?? 0) + 1)}: ${esc(h.tasks[Math.min(p?.idx ?? 0, h.tasks.length - 1)])}</div>`; }
    const key = l + r + timer + s + extra;
    if (key !== this._topKey) { this._topKey = key; L.innerHTML = l; R.innerHTML = r; tm.textContent = timer; sub.textContent = s; ex.innerHTML = extra; if (timer && h.timer < 11 && h.timer > 0) tm.classList.add('urgent'); else tm.classList.remove('urgent'); }
  }
  drawMe(sim, me, ctx) {
    const box = this.q('.hud-me'); if (!me) { box.style.display = 'none'; return; } box.style.display = '';
    const pr = this.q('.portrait'); if (pr.dataset.b !== String(me.brawlerId)) { pr.dataset.b = me.brawlerId; pr.style.background = `radial-gradient(circle at 35% 30%, #fff8, transparent 40%), #${me.def.colors.c1.toString(16).padStart(6, '0')}`; pr.style.borderColor = RARITY[me.def.rarity].color; pr.textContent = me.def.name[0]; this.q('.nm').textContent = me.name; }
    const hp = Math.max(0, me.hp / me.maxHp);
    this.q('.hpbar i').style.width = hp * 100 + '%'; this.q('.hpbar i').className = hp < 0.3 ? 'low' : ''; this.q('.hpbar b').textContent = Math.ceil(me.hp);
    const am = this.q('.ammo').children; const a = me.ammo;
    for (let i = 0; i < 3; i++) { const f = Math.max(0, Math.min(1, a - i)); am[i].style.setProperty('--f', f); am[i].classList.toggle('full', f >= 1); }
    const sb = this.q('.sbar i'); sb.style.width = Math.min(1, me.superCh) * 100 + '%'; sb.className = me.superCh >= 1 ? 'ready' : '';
  }
  drawFeed(sim) {
    const f = this.q('.hud-feed'); const sig = sim.feed.map((x) => x.t).join(',');
    if (sig === this._feedSig) { for (const c of f.children) if (sim.t - +c.dataset.t > 5) c.classList.add('gone'); return; } this._feedSig = sig;
    const vt = this.view.sim ? this._vt : 0;
    f.innerHTML = sim.feed.slice(-4).map((k) => `<div data-t="${k.t}" class="${sim.t - k.t > 5 ? 'gone' : ''}"><b class="t${k.kt}">${esc(k.kn || '☠')}</b> ➜ <span class="t${k.vt}">${esc(k.vn)}</span></div>`).join('');
  }
  drawCountdown(sim) {
    const c = this.q('.hud-count');
    if (sim.phase === 'intro') { const n = Math.ceil(sim.introT); const txt = sim.introT > 2.0 ? 'BEREIT?' : String(Math.max(1, n)); if (c.textContent !== txt) { c.textContent = txt; c.className = 'hud-count on'; void c.offsetWidth; c.classList.add('pop'); if (/\d/.test(txt) && this.opts.onBeep) this.opts.onBeep(); } }
    else if (sim.phase === 'play' && sim.t < (sim.introAt ?? 0) + 0.9 && sim.introAt != null) { if (c.textContent !== 'LOS!') { c.textContent = 'LOS!'; c.className = 'hud-count on go pop'; this.opts.onGo?.(); } }
    else { if (c.classList.contains('on')) c.className = 'hud-count'; if (!c.classList.contains('on')) c.textContent = ''; }
  }
  drawBoss(sim, h) {
    const b = this.q('.hud-boss'); if (!h.boss) { b.style.display = 'none'; return; } b.style.display = '';
    b.querySelector('.bn').textContent = h.boss.name + (h.boss.phase != null ? ` · Phase ${h.boss.phase + 1}` : ''); b.querySelector('.bar i').style.width = Math.max(0, h.boss.hp / (h.boss.max || h.boss.hp || 1)) * 100 + '%';
  }
  drawMini(sim, ctx) {
    if (this.opts.minimap === false) { this.mini.style.display = 'none'; return; }
    const a = sim.arena, g = this.mx, W = this.mini.width, H = this.mini.height; const s = Math.min((W - 8) / a.w, (H - 8) / a.h);
    const ox = (W - a.w * s) / 2, oy = (H - a.h * s) / 2;
    if (this._miniVer !== a.ver) {
      this._miniVer = a.ver; const c = document.createElement('canvas'); c.width = W; c.height = H; const q = c.getContext('2d');
      q.fillStyle = 'rgba(10,8,30,0.55)'; q.fillRect(0, 0, W, H);
      for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const t = a.t[y * a.w + x]; const col = t === T.WALL ? '#8a86a8' : t === T.BREAK || t === T.CRATE ? '#c79a62' : t === T.BUSH ? '#3a9f4f' : t === T.WATER ? '#3a8fe0' : t === T.LAVA ? '#ff5a1a' : t === T.VOID ? '#05030f' : t === T.ICE ? '#bfe9ff' : null; if (col) { q.fillStyle = col; q.fillRect(ox + x * s, oy + y * s, Math.ceil(s), Math.ceil(s)); } else { q.fillStyle = 'rgba(255,255,255,0.06)'; q.fillRect(ox + x * s, oy + y * s, Math.ceil(s), Math.ceil(s)); } }
      this._miniBase = c;
    }
    g.clearRect(0, 0, W, H); g.drawImage(this._miniBase, 0, 0);
    const vt = ctx.viewerTeam;
    for (const e of sim.ents) {
      if (!e.alive || e.kind === 'pickup') continue; if (e.team !== vt && vt >= 0 && !sim.visibleFor(vt, e)) continue;
      if (e.kind !== 'brawler' && e.kind !== 'boss' && e.kind !== 'safe' && e.kind !== 'base') continue;
      g.fillStyle = e.id === ctx.focusId ? '#ffffff' : e.team === vt ? '#4da3ff' : '#ff5a5a'; const r = e.kind === 'brawler' ? 2.6 : 4; g.beginPath(); g.arc(ox + e.x * s, oy + e.y * s, r, 0, 6.3); g.fill();
      if (e.id === ctx.focusId) { g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.arc(ox + e.x * s, oy + e.y * s, 4.6, 0, 6.3); g.stroke(); }
    }
    for (const o of sim.objs) { if (o.type === 'zone') { g.strokeStyle = o.owner === 0 ? '#4da3ff' : o.owner === 1 ? '#ff5a5a' : '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(ox + o.x * s, oy + o.y * s, o.r * s, 0, 6.3); g.stroke(); } else if (o.type === 'ball') { g.fillStyle = '#fff'; g.fillRect(ox + o.x * s - 2, oy + o.y * s - 2, 4, 4); } else if (o.type === 'flag' && o.x != null) { g.fillStyle = TEAM_HEX[o.team]; g.fillRect(ox + o.x * s - 2, oy + o.y * s - 3, 4, 6); } }
    for (const p of sim.pickups) { if (p.kind === 'gem' || p.kind === 'star') { g.fillStyle = p.kind === 'gem' ? '#c77dff' : '#ffd23c'; g.fillRect(ox + p.x * s - 1.2, oy + p.y * s - 1.2, 2.4, 2.4); } }
    if (sim.zone) { g.strokeStyle = '#40ff80'; g.lineWidth = 1.5; g.beginPath(); g.arc(ox + sim.zone.cx * s, oy + sim.zone.cy * s, sim.zone.r * s, 0, 6.3); g.stroke(); }
  }
  drawWorld(sim, ctx) {
    const g = this.cx, d = this.d; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, this.W, this.H);
    const view = this.view, vt = ctx.viewerTeam;
    g.textAlign = 'center'; g.lineJoin = 'round';
    for (const e of sim.ents) {
      if (!e.alive || e.kind === 'pickup') continue;
      if (e.kind === 'pet' || e.kind === 'decoy' || e.kind === 'dummy' && false) continue;
      if (vt >= 0 && e.team !== vt && !sim.visibleFor(vt, e)) continue;
      if (e.invisT > 0 && e.team !== vt) continue;
      const rec = view.recs.get(e.id); const wx = rec ? rec.group.position.x : e.x, wz = rec ? rec.group.position.z : e.y;
      const hgt = e.kind === 'boss' ? e.r * 2.3 : e.kind === 'brawler' ? (rec?.parts?.height ?? 1.8) + 0.45 : e.kind === 'minion' ? 1.5 * (e.big || 1) : e.kind === 'safe' || e.kind === 'base' ? 2.6 : e.kind === 'turret' ? 1.5 : e.kind === 'siegebot' ? 1.9 : 1.4;
      const p = view.worldToScreen(wx, wz, hgt + (e.z || 0)); if (!p.vis || p.x < -60 || p.x > this.W + 60 || p.y < -40 || p.y > this.H + 60) continue;
      const rel = ctx.rel ? ctx.rel(e) : (e.team === vt ? 0 : 1); const ppu = view.pixelsPerUnit(wx, wz);
      const scale = Math.max(0.75, Math.min(1.4, ppu / 70));
      const isMe = e.id === ctx.focusId;
      if (e.kind === 'brawler' || e.kind === 'boss' || e.kind === 'minion' || e.kind === 'safe' || e.kind === 'base' || e.kind === 'turret' || e.kind === 'siegebot' || e.kind === 'dummy' || e.kind === 'chest') {
        const bw = (e.kind === 'brawler' ? 58 : e.kind === 'boss' ? 120 : e.kind === 'safe' || e.kind === 'base' ? 90 : e.kind === 'minion' ? 38 : 50) * scale, bh = (e.kind === 'brawler' ? 9 : 8) * scale;
        const hp = Math.max(0, e.hp / e.maxHp); const x0 = p.x - bw / 2, y0 = p.y - bh;
        g.fillStyle = 'rgba(10,6,28,0.75)'; roundRect(g, x0 - 2, y0 - 2, bw + 4, bh + 4, 4); g.fill();
        g.fillStyle = rel === 0 || rel === 2 ? (hp < 0.3 ? '#ffb02e' : '#3be08a') : '#ff5252'; if (rel === 3) g.fillStyle = '#ffd23c';
        roundRect(g, x0, y0, Math.max(0, bw * hp), bh, 3); g.fill();
        if (e.shield > 0) { g.fillStyle = 'rgba(120,210,255,0.9)'; roundRect(g, x0, y0 - 4 * scale, bw * Math.min(1, e.shield / e.maxHp), 3 * scale, 2); g.fill(); }
        // Segmente
        if (e.kind === 'brawler') { g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1; for (let i = 1; i < 6; i++) { const sx = x0 + (bw / 6) * i; g.beginPath(); g.moveTo(sx, y0); g.lineTo(sx, y0 + bh); g.stroke(); } }
        // Name
        if (e.kind === 'brawler' || e.kind === 'boss' || e.kind === 'safe' || e.kind === 'base') { g.font = `800 ${Math.round(11 * scale)}px "Trebuchet MS", system-ui, sans-serif`; g.lineWidth = 3.5; g.strokeStyle = 'rgba(10,6,28,0.9)'; g.fillStyle = '#fff'; const nm = e.kind === 'brawler' && !e.isHuman && !isMe ? e.name : e.name; g.strokeText(nm, p.x, y0 - 6 * scale); g.fillText(nm, p.x, y0 - 6 * scale); }
        // Lebenszahl für Spieler
        if (isMe) { g.font = `800 ${Math.round(9 * scale)}px system-ui`; g.fillStyle = '#fff'; g.fillText(String(Math.ceil(e.hp)), p.x, y0 + bh - 1); }
        // Munition (eigene Munition unter dem Balken)
        if (isMe && e.kind === 'brawler') { const aw = 16 * scale, gap = 3; const tot = aw * 3 + gap * 2; for (let i = 0; i < 3; i++) { const f = Math.max(0, Math.min(1, e.ammo - i)); const ax = p.x - tot / 2 + i * (aw + gap); g.fillStyle = 'rgba(10,6,28,0.75)'; g.fillRect(ax - 1, y0 + bh + 3, aw + 2, 6 * scale); g.fillStyle = f >= 1 ? '#ffb02e' : '#e8d9a8'; g.fillRect(ax, y0 + bh + 4, aw * f, 4 * scale); } }
        // Würfel / Edelsteine / Ball
        const badge = e.kind === 'brawler' ? (e.cubes ? { t: e.cubes, c: '#3be08a', i: '⬛' } : e.carry ? { t: e.carry, c: '#c77dff', i: '◆' } : null) : null;
        if (badge) { g.font = `800 ${Math.round(12 * scale)}px system-ui`; g.fillStyle = badge.c; g.strokeStyle = '#120a22'; g.lineWidth = 3; const bx = p.x + bw / 2 + 10; g.strokeText(badge.i + badge.t, bx, y0 + bh); g.fillText(badge.i + badge.t, bx, y0 + bh); }
        // Super-Bereit-Symbol bei Gegnern
        if (e.kind === 'brawler' && e.superCh >= 1 && rel !== 0) { g.fillStyle = '#ffd23c'; g.font = `800 ${Math.round(12 * scale)}px system-ui`; g.fillText('★', p.x - bw / 2 - 9, y0 + bh); }
      }
      // Emote
      if (e.emote && ctx.glyph) { const a = Math.min(1, e.emote.t * 6) * Math.min(1, (2.2 - e.emote.t) * 4); g.save(); g.globalAlpha = a; const gl = ctx.glyph(e.emote.id); const ey = p.y - 46 * scale - Math.min(10, e.emote.t * 20); g.fillStyle = 'rgba(255,255,255,0.95)'; roundRect(g, p.x - 24, ey - 24, 48, 42, 12); g.fill(); g.beginPath(); g.moveTo(p.x - 6, ey + 17); g.lineTo(p.x, ey + 26); g.lineTo(p.x + 6, ey + 17); g.fill(); g.font = '28px system-ui'; g.fillStyle = '#000'; g.fillText(gl, p.x, ey + 9); g.restore(); }
    }
    // Pfeil zum eigenen Spieler (bei Verdeckung) und Pfeile zu Teamkameraden am Rand
    // Schwebende Zahlen
    for (const f of view.fx.floaters) {
      const p = view.worldToScreen(f.x, f.z, f.y); if (!p.vis) continue; const k = f.t / f.life; const a = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1; const sz = (f.kind === 'big' ? 26 : 17) * f.size * (k < 0.12 ? 0.6 + k * 4 : 1);
      g.globalAlpha = a; g.font = `900 ${Math.round(sz)}px "Trebuchet MS", system-ui`; g.lineWidth = 4; g.strokeStyle = 'rgba(15,8,35,0.95)'; g.fillStyle = f.color; g.strokeText(f.text, p.x, p.y); g.fillText(f.text, p.x, p.y); g.globalAlpha = 1;
    }
    // Ball / Flagge Pfeil bei Spielmodi
    if (ctx.pointers) for (const q of ctx.pointers) this.drawPointer(g, q);
  }
  drawPointer(g, q) {
    const p = this.view.worldToScreen(q.x, q.y, 1); const m = 46;
    if (p.vis && p.x > m && p.x < this.W - m && p.y > m + 40 && p.y < this.H - m - 40) return;
    const cx = this.W / 2, cy = this.H / 2; let dx = p.x - cx, dy = p.y - cy; if (!p.vis) { dx = -dx; dy = -dy; } const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const k = Math.min((this.W / 2 - m) / Math.abs(dx || 1e-6), (this.H / 2 - m - 40) / Math.abs(dy || 1e-6)); const x = cx + dx * k, y = cy + dy * k;
    g.save(); g.translate(x, y); g.rotate(Math.atan2(dy, dx)); g.fillStyle = q.color; g.strokeStyle = 'rgba(10,6,28,0.9)'; g.lineWidth = 3; g.beginPath(); g.moveTo(16, 0); g.lineTo(-8, -11); g.lineTo(-8, 11); g.closePath(); g.stroke(); g.fill(); g.restore();
    g.font = '800 12px system-ui'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(10,6,28,0.9)'; g.lineWidth = 3; g.strokeText(q.label || '', x - dx * 24, y - dy * 24 + 4); g.fillText(q.label || '', x - dx * 24, y - dy * 24 + 4);
  }
}
function roundRect(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
