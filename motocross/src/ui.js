// UI-Grundlagen: DOM-Helfer, Overlays, Toasts, HUD
import { fmtTime, fmtMoney, clamp, TAU } from './util.js';

export function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v); else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v); else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(String(c))); }
  return e;
}
export class UI {
  constructor(root, G) {
    this.G = G; this.root = root; this.root.innerHTML = '';
    this.hud = h('div', { class: 'hud' }); this.layer = h('div', { class: 'layer' }); this.toasts = h('div', { class: 'toasts' }); this.tags = h('div', { class: 'tags' });
    root.append(this.hud, this.tags, this.layer, this.toasts); this.stack = []; this.blocking = false; this.buildHud();
  }
  // ---- Overlays
  open(el, opts = {}) { this.layer.innerHTML = ''; this.layer.append(el); this.layer.classList.add('on'); this.blocking = true; this.current = el; this.onClose = opts.onClose; this.hud.style.display = opts.hideHud === false ? '' : 'none'; return el; }
  close() { this.layer.classList.remove('on'); this.layer.innerHTML = ''; this.blocking = false; this.current = null; this.hud.style.display = ''; const f = this.onClose; this.onClose = null; f && f(); }
  panel(title, content, opts = {}) {
    const el = h('div', { class: 'panel ' + (opts.cls || ''), style: opts.style },
      h('div', { class: 'ph' }, h('div', { class: 'pt' }, title), opts.back !== false ? h('button', { class: 'btn small', onclick: () => (opts.onBack ? opts.onBack() : this.close()) }, opts.backLabel || '✕ Schließen') : null),
      h('div', { class: 'pb' }, content));
    return el;
  }
  toast(msg, kind = '', ms = 3200) { const t = h('div', { class: 'toast ' + kind }, msg); this.toasts.append(t); setTimeout(() => t.classList.add('out'), ms); setTimeout(() => t.remove(), ms + 400); while (this.toasts.children.length > 6) this.toasts.firstChild.remove(); }
  big(msg, sub, ms = 1800, cls = '') { const b = h('div', { class: 'bigmsg ' + cls }, h('div', { class: 'bm1' }, msg), sub ? h('div', { class: 'bm2' }, sub) : null); this.hud.append(b); setTimeout(() => b.classList.add('out'), ms); setTimeout(() => b.remove(), ms + 500); }
  confirm(title, text, ok, cancel) { const el = h('div', { class: 'modal' }, h('div', { class: 'mbox' }, h('h3', null, title), h('p', null, text), h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { el.remove(); ok && ok(); } }, 'OK'), cancel !== false ? h('button', { class: 'btn ghost', onclick: () => { el.remove(); cancel && cancel(); } }, 'Abbrechen') : null))); this.root.append(el); return el; }
  // ---- HUD
  buildHud() {
    const hd = this.hud; const E = {};
    E.speed = h('div', { class: 'speed' }, h('span', { class: 'sv' }, '0'), h('span', { class: 'su' }, 'km/h'));
    E.gear = h('div', { class: 'gear' }, '1'); E.rpmBar = h('div', { class: 'rpmbar' }, E.rpmFill = h('div', { class: 'rpmfill' }), E.rpmRed = h('div', { class: 'rpmred' }));
    E.susp = h('div', { class: 'susp' }, h('div', { class: 'sf' }, E.sF = h('i')), h('div', { class: 'sr' }, E.sR = h('i')));
    E.meter = h('div', { class: 'meter' }, E.speed, E.gear, E.rpmBar, E.susp, E.assistTxt = h('div', { class: 'assisttxt' }));
    E.race = h('div', { class: 'race', style: { display: 'none' } }, E.pos = h('div', { class: 'pos' }), E.lap = h('div', { class: 'lapt' }), E.time = h('div', { class: 'timet' }), E.best = h('div', { class: 'bestt' }), E.gap = h('div', { class: 'gapt' }));
    E.board = h('div', { class: 'board', style: { display: 'none' } });
    E.map = h('canvas', { class: 'minimap', width: 220, height: 220 }); E.region = h('div', { class: 'region' }); E.clock = h('div', { class: 'clock' });
    E.money = h('div', { class: 'moneyhud' }); E.trick = h('div', { class: 'trick' }); E.obj = h('div', { class: 'objective', style: { display: 'none' } }); E.wear = h('div', { class: 'wearhud' });
    E.hint = h('div', { class: 'hint' }); E.fps = h('div', { class: 'fps' }); E.cam = h('div', { class: 'camname' }); E.net = h('div', { class: 'nethud', style: { display: 'none' } });
    E.prompt = h('div', { class: 'prompt', style: { display: 'none' } }); E.flag = h('div', { class: 'flagbanner', style: { display: 'none' } });
    hd.append(E.meter, E.race, E.board, E.map, E.region, E.clock, E.money, E.trick, E.obj, E.wear, E.hint, E.fps, E.cam, E.net, E.prompt, E.flag);
    this.E = E; this.mapCtx = E.map.getContext('2d');
  }
  setHint(t) { this.E.hint.textContent = t || ''; this.E.hint.style.opacity = t ? 1 : 0; }
  setPrompt(t) { this.E.prompt.style.display = t ? '' : 'none'; if (t) this.E.prompt.innerHTML = t; }
  updateHud(b, o = {}) {
    const E = this.E; const sp = b.kmh; E.speed.firstChild.textContent = Math.max(0, Math.round(Math.abs(sp) * (o.mph ? 0.621 : 1))); E.speed.lastChild.textContent = o.mph ? 'mph' : 'km/h';
    E.gear.textContent = b.shiftT > 0 ? '·' : b.gear; const rp = clamp(b.rpm / (b.spec.redline * 1.02), 0, 1); E.rpmFill.style.width = rp * 100 + '%'; E.rpmFill.style.background = rp > 0.93 ? '#ff2a2a' : rp > 0.8 ? '#ffb300' : '#ff6a00';
    E.sF.style.height = clamp(b.compF, 0, 1) * 100 + '%'; E.sR.style.height = clamp(b.compR, 0, 1) * 100 + '%';
  }
}
// Minimap zeichnen
export function drawMinimap(ctx, w, cx, cz, yaw, poiList, trackPts, opts = {}) {
  const S = 220, R = opts.range || 260; ctx.clearRect(0, 0, S, S); ctx.save(); ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, TAU); ctx.clip();
  ctx.fillStyle = 'rgba(12,16,22,0.78)'; ctx.fillRect(0, 0, S, S); ctx.translate(S / 2, S / 2); ctx.rotate(opts.rotate === false ? 0 : yaw); const sc = S / 2 / R;
  if (opts.bg) { opts.bg(ctx, cx, cz, sc); }
  if (trackPts) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4; ctx.beginPath(); let first = true; for (let i = 0; i < trackPts.n; i += 3) { const x = (trackPts.x[i] - cx) * sc, z = (trackPts.z[i] - cz) * sc; if (first) { ctx.moveTo(x, -z * -1); first = false; } else ctx.lineTo(x, z); } ctx.stroke(); }
  if (poiList) for (const p of poiList) { const x = (p.x - cx) * sc, z = (p.z - cz) * sc; if (x * x + z * z > (S / 2) ** 2) continue; ctx.fillStyle = p.col || '#ffd400'; ctx.beginPath(); ctx.arc(x, z, p.r || 4, 0, TAU); ctx.fill(); }
  if (opts.others) for (const o of opts.others) { const x = (o.x - cx) * sc, z = (o.z - cz) * sc; if (x * x + z * z > (S / 2) ** 2) continue; ctx.fillStyle = o.col || '#4af'; ctx.beginPath(); ctx.arc(x, z, 3.5, 0, TAU); ctx.fill(); }
  ctx.restore(); ctx.save(); ctx.translate(S / 2, S / 2); if (opts.rotate === false) ctx.rotate(-yaw); ctx.fillStyle = '#ff6a00'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
}
export { fmtTime, fmtMoney };
