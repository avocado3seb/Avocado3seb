// HUD (DOM + Canvas): Fadenkreuz, Leben/Munition, Killfeed, Punktetafel, Minimap, Chat, Marker, Emote-Rad
import { store } from './store.js';
import { WEAPONS } from '../shared/weapons.js';
import { EMOTES } from '../data/cosmetics.js';
import { fmtTime } from '../shared/util.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TEAM_COL = ['#d97757', '#58a6e8']; // Terrakotta vs. Azur
export { TEAM_COL, esc };

/** Fadenkreuz zeichnen (HUD und Einstellungs-Vorschau) */
export function drawXhair(g, c, spread = 0, fireK = 0, W = 120) {
  const cx = W / 2; g.clearRect(0, 0, W, W);
  const gap = c.gap + (c.dynamic ? spread * 2.2 + fireK * 3 : 0), L = c.size, T = c.thick; g.lineCap = 'butt';
  const line = (x1, y1, x2, y2) => { if (c.outline) { g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = T + 2; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); } g.strokeStyle = c.color; g.lineWidth = T; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  const dot = (r) => { if (c.outline) { g.fillStyle = 'rgba(0,0,0,.7)'; g.beginPath(); g.arc(cx, cx, r + 1, 0, 7); g.fill(); } g.fillStyle = c.color; g.beginPath(); g.arc(cx, cx, r, 0, 7); g.fill(); };
  switch (c.style) {
    case 'dot': dot(Math.max(1.5, T)); break;
    case 'circle': g.strokeStyle = c.color; g.lineWidth = T; g.beginPath(); g.arc(cx, cx, gap + L / 2, 0, 7); g.stroke(); if (c.dot) dot(1.5); break;
    case 'tee': line(cx - gap - L, cx, cx - gap, cx); line(cx + gap, cx, cx + gap + L, cx); line(cx, cx + gap, cx, cx + gap + L); if (c.dot) dot(1.5); break;
    case 'chevron': g.strokeStyle = c.color; g.lineWidth = T; g.beginPath(); g.moveTo(cx - L, cx + gap + L / 2); g.lineTo(cx, cx + gap); g.lineTo(cx + L, cx + gap + L / 2); g.stroke(); break;
    case 'square': g.strokeStyle = c.color; g.lineWidth = T; g.strokeRect(cx - gap - L / 2, cx - gap - L / 2, (gap + L / 2) * 2, (gap + L / 2) * 2); if (c.dot) dot(1.5); break;
    default: line(cx - gap - L, cx, cx - gap, cx); line(cx + gap, cx, cx + gap + L, cx); line(cx, cx - gap - L, cx, cx - gap); line(cx, cx + gap, cx, cx + gap + L); if (c.dot) dot(1.5);
  }
}


export class Hud {
  constructor(root) {
    this.root = root; root.innerHTML = `
<canvas class="h-xhair" width="120" height="120"></canvas>
<div class="h-scope"><div class="h-scope-h"></div><div class="h-scope-v"></div></div>
<div class="h-vig"></div><div class="h-dmgdirs"></div><div class="h-hitm"></div>
<div class="h-top"><div class="h-score"><span class="s0">0</span><div class="h-mid"><div class="h-timer">0:00</div><div class="h-sub"></div></div><span class="s1">0</span></div><div class="h-obj"></div></div>
<div class="h-feed"></div><div class="h-center"></div><div class="h-sub2"></div>
<div class="h-stats"><span class="h-fps"></span><span class="h-ping"></span></div>
<div class="h-bl"><div class="h-hp"><div class="h-hpbar"><i></i></div><b>100</b></div><div class="h-streak"></div></div>
<div class="h-br"><div class="h-wname"></div><div class="h-ammo"><b>0</b><span>/ ∞</span></div><div class="h-slots"></div><div class="h-hint"></div></div>
<canvas class="h-map" width="180" height="180"></canvas>
<div class="h-chat"><div class="h-chatlog"></div><input class="h-chatin" maxlength="120" placeholder="Nachricht … (Enter senden, Esc abbrechen)"></div>
<div class="h-board" style="display:none"></div>
<div class="h-wheel" style="display:none"></div>
<div class="h-markers"></div><div class="h-nums"></div>
<div class="h-kc" style="display:none"></div>`;
    const q = (s) => root.querySelector(s); this.el = { xh: q('.h-xhair'), scope: q('.h-scope'), vig: q('.h-vig'), dirs: q('.h-dmgdirs'), hitm: q('.h-hitm'), s0: q('.s0'), s1: q('.s1'), timer: q('.h-timer'), sub: q('.h-sub'), obj: q('.h-obj'), feed: q('.h-feed'), center: q('.h-center'), sub2: q('.h-sub2'), fps: q('.h-fps'), ping: q('.h-ping'), hp: q('.h-hp b'), hpbar: q('.h-hpbar i'), streak: q('.h-streak'), wname: q('.h-wname'), ammo: q('.h-ammo b'), res: q('.h-ammo span'), slots: q('.h-slots'), hint: q('.h-hint'), map: q('.h-map'), chat: q('.h-chat'), chatlog: q('.h-chatlog'), chatin: q('.h-chatin'), board: q('.h-board'), wheel: q('.h-wheel'), markers: q('.h-markers'), nums: q('.h-nums'), kc: q('.h-kc') };
    this.xctx = this.el.xh.getContext('2d'); this.mctx = this.el.map.getContext('2d'); this.mapCache = null; this.msgT = 0; this.hitT = 0; this.markerEls = new Map(); this.chatFade = 0; this.wheelOn = false; this.sel = -1; this.boardOn = false; this.lastScore = null;
    this.el.xh.style.display = 'block';
  }
  show(on) { this.root.style.display = on ? 'block' : 'none'; }
  scale() { this.root.style.setProperty('--hs', store.settings.hudScale || 1); this.el.map.style.display = store.settings.minimap ? 'block' : 'none'; this.el.chat.style.display = store.settings.chat ? 'block' : 'none'; }
  reset(info) {
    this.info = info; this.el.feed.innerHTML = ''; this.el.chatlog.innerHTML = ''; this.el.center.textContent = ''; this.el.sub2.textContent = ''; this.mapCache = null; this.el.kc.style.display = 'none'; this.el.nums.innerHTML = ''; this.scale();
    for (const m of this.markerEls.values()) m.remove(); this.markerEls.clear(); this.el.hint.textContent = '';
    this.el.s0.style.color = TEAM_COL[0]; this.el.s1.style.color = TEAM_COL[1]; this.el.s0.parentElement.classList.toggle('noteams', !info.teams);
  }
  // ---- Mitteilungen
  msg(text, kind = '', dur = 2.4) { const c = this.el.center; c.className = 'h-center ' + kind; c.textContent = text; c.style.opacity = 1; this.msgT = dur; }
  sub(text) { this.el.sub2.textContent = text || ''; }
  feed(html, mine = false) { const d = document.createElement('div'); d.className = 'h-fe' + (mine ? ' mine' : ''); d.innerHTML = html; this.el.feed.prepend(d); while (this.el.feed.children.length > 6) this.el.feed.lastChild.remove(); setTimeout(() => d.remove(), 6500); }
  killfeed(k, names, teams, youId) {
    const a = k.a ? names(k.a) : null, v = names(k.v), w = WEAPONS[k.w]; const c = (id) => (this.info.teams ? TEAM_COL[teams(id)] : id === youId ? '#9bbf3c' : '#f4efe6');
    const icon = k.hs ? ' ⌖' : k.back ? ' ✦' : ''; const mine = k.a === youId || k.v === youId;
    this.feed(`${a ? `<b style="color:${c(k.a)}">${esc(a)}</b>` : ''} <span class="wp">${w ? esc(w.name) : '✖'}${icon}</span> <b style="color:${c(k.v)}">${esc(v)}</b>`, mine);
  }
  hitmarker(head, kill) { const h = this.el.hitm; h.className = 'h-hitm on' + (head ? ' head' : '') + (kill ? ' kill' : ''); this.hitT = kill ? 0.35 : 0.18; }
  damageNumber(x, y, dmg, head) { if (!store.settings.damageNumbers) return; const d = document.createElement('div'); d.className = 'h-num' + (head ? ' head' : ''); d.textContent = dmg; d.style.left = x + 'px'; d.style.top = y + 'px'; this.el.nums.appendChild(d); setTimeout(() => d.remove(), 900); }
  damageDir(angle) { const d = document.createElement('div'); d.className = 'h-dd'; d.style.transform = `rotate(${angle}rad)`; this.el.dirs.appendChild(d); setTimeout(() => d.remove(), 1300); }
  chatLine(from, text, team, col) { const d = document.createElement('div'); d.innerHTML = `${team ? '<i>[Team]</i> ' : ''}<b style="color:${col || '#f4efe6'}">${esc(from)}</b>: ${esc(text)}`; this.el.chatlog.appendChild(d); while (this.el.chatlog.children.length > 8) this.el.chatlog.firstChild.remove(); this.chatFade = 9; this.el.chat.classList.add('vis'); }
  sysLine(text) { const d = document.createElement('div'); d.className = 'sys'; d.textContent = text; this.el.chatlog.appendChild(d); while (this.el.chatlog.children.length > 8) this.el.chatlog.firstChild.remove(); this.chatFade = 6; this.el.chat.classList.add('vis'); }
  openChat(team, cb) {
    const i = this.el.chatin; i.value = ''; i.style.display = 'block'; i.placeholder = (team ? '[Team] ' : '') + 'Nachricht … (Enter senden, Esc abbrechen)'; this.el.chat.classList.add('vis', 'typing'); i.focus();
    const done = (send) => { i.removeEventListener('keydown', kd); i.style.display = 'none'; this.el.chat.classList.remove('typing'); const t = i.value; i.blur(); cb(send ? t : null); };
    const kd = (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false); }; i.addEventListener('keydown', kd);
  }
  // ---- Fadenkreuz
  drawCrosshair(spread, ads, sniperScope, fireK) {
    const c = store.settings.crosshair; this.el.scope.style.display = sniperScope ? 'block' : 'none';
    if (sniperScope) { this.el.xh.style.opacity = 0; return; } this.el.xh.style.opacity = ads ? 0.55 : c.opacity;
    drawXhair(this.xctx, c, spread, fireK);
  }
  // ---- Hauptaktualisierung
  update(dt, s) {
    const e = this.el;
    if (this.msgT > 0) { this.msgT -= dt; if (this.msgT <= 0.5) e.center.style.opacity = Math.max(0, this.msgT / 0.5); }
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) e.hitm.className = 'h-hitm'; }
    if (this.chatFade > 0) { this.chatFade -= dt; if (this.chatFade <= 0 && !e.chat.classList.contains('typing')) e.chat.classList.remove('vis'); }
    const hp = Math.max(0, Math.round(s.hp)); e.hp.textContent = hp; e.hpbar.style.width = Math.max(0, (hp / s.maxHp) * 100) + '%'; e.hpbar.style.background = hp < 35 ? '#e5484d' : hp < 65 ? '#e5a23d' : '#9bbf3c';
    e.vig.style.opacity = hp < 40 && s.alive ? (1 - hp / 40) * 0.8 : s.hurt || 0;
    const w = s.weapon; if (w) { e.wname.textContent = w.name + (s.skinName ? ' · ' + s.skinName : ''); e.ammo.textContent = w.slot === 'melee' ? '—' : s.reloading ? '↻' : s.mag; e.ammo.classList.toggle('low', w.slot !== 'melee' && s.mag <= Math.ceil(w.mag * 0.25)); e.res.textContent = w.slot === 'melee' ? '' : `/ ${w.mag}`; }
    if (s.slotsKey !== this.slotsKey) { this.slotsKey = s.slotsKey; e.slots.innerHTML = s.slots.map((x, i) => `<div class="${i === s.cur ? 'on' : ''}"><i>${i + 1}</i>${esc(x)}</div>`).join(''); }
    else [...e.slots.children].forEach((d, i) => d.classList.toggle('on', i === s.cur));
    e.fps.textContent = store.settings.showFps ? Math.round(s.fps) + ' FPS' : ''; e.ping.textContent = store.settings.showPing && s.ping !== undefined ? s.ping + ' ms' : '';
    e.timer.textContent = s.timer; e.sub.textContent = s.subtitle || ''; e.s0.textContent = s.score[0]; e.s1.textContent = s.score[1]; e.obj.innerHTML = s.objective || '';
    e.streak.textContent = s.streak >= 2 ? `Serie ×${s.streak}` : ''; e.hint.textContent = s.hint || '';
    this.drawCrosshair(s.spread, s.ads, s.scope, s.fireK);
  }
  // ---- Marker in der Welt (Ziele, Pings, Mitspieler)
  setMarkers(list) { // [{key,x,y,vis,html,cls}]
    const seen = new Set();
    for (const m of list) {
      seen.add(m.key); let el = this.markerEls.get(m.key); if (!el) { el = document.createElement('div'); el.className = 'h-mk ' + (m.cls || ''); el.innerHTML = m.html; this.el.markers.appendChild(el); this.markerEls.set(m.key, el); }
      if (el.dataset.html !== m.html) { el.innerHTML = m.html; el.dataset.html = m.html; } el.style.display = m.vis ? 'block' : 'none'; if (m.vis) el.style.transform = `translate(${m.x}px,${m.y}px) translate(-50%,-50%)`; el.style.opacity = m.op ?? 1;
    }
    for (const [k, el] of this.markerEls) if (!seen.has(k)) { el.remove(); this.markerEls.delete(k); }
  }
  // ---- Minimap
  drawMap(view) { // view: {map, you:{x,z,yaw}, others:[{x,z,team,me?,visible}], objs:[{x,z,c,r}]}
    if (!store.settings.minimap) return; const g = this.mctx, S = 180, R = 28; g.clearRect(0, 0, S, S);
    const m = view.map; if (!this.mapCache || this.mapCache.id !== m.id) this.buildMapCache(m);
    const sc = S / (2 * R); g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 1, 0, 7); g.clip(); g.fillStyle = 'rgba(20,16,12,.72)'; g.fillRect(0, 0, S, S);
    g.translate(S / 2, S / 2); g.rotate(view.you.yaw); g.scale(sc, sc); g.translate(-view.you.x, -view.you.z);
    g.drawImage(this.mapCache.cv, this.mapCache.minX, this.mapCache.minZ, this.mapCache.w, this.mapCache.h);
    for (const o of view.objs || []) { g.fillStyle = o.c; g.globalAlpha = 0.35; g.beginPath(); g.arc(o.x, o.z, o.r, 0, 7); g.fill(); g.globalAlpha = 1; g.strokeStyle = o.c; g.lineWidth = 0.4; g.stroke(); }
    for (const o of view.others) { g.fillStyle = o.c; g.beginPath(); g.arc(o.x, o.z, 1.1, 0, 7); g.fill(); if (o.yaw !== undefined) { g.strokeStyle = o.c; g.lineWidth = 0.4; g.beginPath(); g.moveTo(o.x, o.z); g.lineTo(o.x - Math.sin(o.yaw) * 3, o.z - Math.cos(o.yaw) * 3); g.stroke(); } }
    g.restore(); g.fillStyle = '#9bbf3c'; g.beginPath(); g.moveTo(S / 2, S / 2 - 7); g.lineTo(S / 2 + 5, S / 2 + 5); g.lineTo(S / 2 - 5, S / 2 + 5); g.closePath(); g.fill(); g.strokeStyle = 'rgba(244,239,230,.5)'; g.lineWidth = 2; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 1, 0, 7); g.stroke();
  }
  buildMapCache(m) {
    const b = m.bounds, res = 3; const w = b.maxX - b.minX, h = b.maxZ - b.minZ; const cv = document.createElement('canvas'); cv.width = Math.ceil(w * res); cv.height = Math.ceil(h * res); const g = cv.getContext('2d'); g.scale(res, res); g.translate(-b.minX, -b.minZ);
    const bs = m.boxes.filter((x) => x.s !== 0 && x.k !== 'inv').sort((p, q) => p.y + p.h - (q.y + q.h));
    for (const x of bs) { const top = x.y + x.h; const t = Math.min(1, top / 8); g.fillStyle = x.h < 0.9 ? 'rgba(244,239,230,.07)' : `rgba(${150 + t * 80},${140 + t * 70},${120 + t * 60},${0.35 + t * 0.4})`; g.fillRect(x.x - x.w / 2, x.z - x.d / 2, x.w, x.d); }
    this.mapCache = { id: m.id, cv, minX: b.minX, minZ: b.minZ, w, h };
  }
  // ---- Punktetafel
  showBoard(on, rows, info) {
    this.boardOn = on; this.el.board.style.display = on ? 'block' : 'none'; if (!on) return; this.fillBoard(rows, info);
  }
  fillBoard(rows, info, youId) {
    const teams = info.teams; const mk = (list) => list.map((r) => `<tr class="${r.id === youId ? 'me' : ''}"><td class="n">${esc(r.name)}${r.bot ? ' <i>BOT</i>' : ''}</td><td>${r.k}</td><td>${r.d}</td><td>${r.a}</td><td>${Math.round(r.pts)}</td><td>${r.ping ?? ''}</td></tr>`).join('');
    const head = '<tr><th>Spieler</th><th>K</th><th>T</th><th>A</th><th>Pkt</th><th>Ping</th></tr>';
    if (teams) { const t0 = rows.filter((r) => r.team === 0), t1 = rows.filter((r) => r.team === 1); this.el.board.innerHTML = `<div class="bd-wrap"><div class="bd-t" style="border-color:${TEAM_COL[0]}"><h4 style="color:${TEAM_COL[0]}">Team Terrakotta · ${info.score[0]}</h4><table>${head}${mk(t0)}</table></div><div class="bd-t" style="border-color:${TEAM_COL[1]}"><h4 style="color:${TEAM_COL[1]}">Team Azur · ${info.score[1]}</h4><table>${head}${mk(t1)}</table></div></div>`; }
    else this.el.board.innerHTML = `<div class="bd-wrap"><div class="bd-t one"><h4>${esc(info.title || 'Punktetafel')}</h4><table>${head}${mk(rows)}</table></div></div>`;
  }
  // ---- Emote-Rad
  openWheel(slots, pick) {
    this.wheelOn = true; this.wheelPick = pick; const w = this.el.wheel; w.style.display = 'block'; const n = slots.length;
    w.innerHTML = slots.map((id, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; const E = EMOTES.find((x) => x.id === id); return `<div class="wi" data-i="${i}" style="left:${50 + Math.cos(a) * 36}%;top:${50 + Math.sin(a) * 36}%">${E ? esc(E.name) : '—'}</div>`; }).join('') + '<div class="wc">Emote</div>';
    this.sel = -1; this.wheelSlots = slots;
  }
  wheelMove(dx, dy) {
    if (!this.wheelOn) return; this.wx = (this.wx || 0) + dx; this.wy = (this.wy || 0) + dy; const l = Math.hypot(this.wx, this.wy); if (l > 90) { this.wx *= 90 / l; this.wy *= 90 / l; }
    if (l < 25) this.sel = -1; else { const n = this.wheelSlots.length; const a = Math.atan2(this.wy, this.wx) + Math.PI / 2; this.sel = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * n) % n; }
    for (const el of this.el.wheel.querySelectorAll('.wi')) el.classList.toggle('on', +el.dataset.i === this.sel);
  }
  closeWheel(commit) { if (!this.wheelOn) return; this.wheelOn = false; this.el.wheel.style.display = 'none'; const s = this.sel; this.wx = this.wy = 0; if (commit && s >= 0 && this.wheelSlots[s]) this.wheelPick(this.wheelSlots[s]); }
  killcam(on, text) { this.el.kc.style.display = on ? 'block' : 'none'; if (on) this.el.kc.innerHTML = text; }
}
export { fmtTime };
