// UI-Kern: Hülle, Navigation, Dialoge, Toasts, Hilfsfunktionen
import { store } from '../client/store.js';
import { audio } from '../client/audio.js';
import { RARITY, CATALOG, FRAME_BY_ID } from '../data/cosmetics.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const fmt = (n) => Math.round(n).toLocaleString('de-DE');
export const rc = (id) => (RARITY[(CATALOG[id] || {}).rarity || id] || RARITY.common).color;
export const LOGO = `<svg viewBox="0 0 64 64"><path d="M32 3C20 17 11 30 11 42a21 21 0 0 0 42 0C53 30 44 17 32 3z" fill="#9bbf3c"/><path d="M32 11C23 22 17 31 17 41a15 15 0 0 0 30 0c0-10-6-19-15-30z" fill="#d6e6a2"/><circle cx="32" cy="42" r="8.5" fill="#d97757"/><path d="M32 33.5v17M23.5 42h17M26 36l12 12M38 36 26 48" stroke="#f4efe6" stroke-width="1.6" stroke-linecap="round" opacity=".9"/></svg>`;
export const logoHtml = (small) => `<div class="logo">${LOGO}<span>AVOCADO <b>ARENA</b>${small ? `<small>${small}</small>` : ''}</span></div>`;

export const ui = {
  root: null, screens: {}, cur: 'home', params: {}, hooks: {}, history: [],
  init() { this.root = $('#ui'); this.modalEl = $('#modal'); this.toastEl = $('#toast'); this.bind(); },
  show(on, mode = '') { this.root.className = on ? 'on ' + mode : ''; },
  register(name, def) { this.screens[name] = def; },
  go(name, params = {}) { this.cur = name; this.params = params; this.render(); audio.click(); },
  render(keepScroll = true) {
    const def = this.screens[this.cur]; if (!def) return; const main = $('.main', this.root); const sc = main && keepScroll ? main.scrollTop : 0;
    const frame = def.bare ? def.render(this.params) : this.frame(def);
    this.root.innerHTML = frame; if (def.after) def.after(this.params, this.root); const m = $('.main', this.root); if (m && keepScroll) m.scrollTop = sc;
  },
  frame(def) {
    const p = store.profile; const cur = this.cur; const nav = this.nav || [];
    return `<div class="topbar">${logoHtml()}<div class="grow"></div>${this.hooks.topbar ? this.hooks.topbar() : ''}</div>
<div class="layout"><div class="nav">${nav.map((n) => `<button class="${n.id === (def.navId || cur) ? 'on' : ''}" data-act="nav" data-to="${n.id}"><i>${n.icon}</i><span>${n.label}</span>${n.badge && n.badge() ? `<em class="badge">${n.badge()}</em>` : ''}</button>`).join('')}</div>
<div class="main">${def.render(this.params, p)}</div></div>
<div class="footer"><span class="claude">✻ Gebaut mit Claude Code</span><span>Alle Daten bleiben lokal in deinem Browser.</span><span class="grow"></span><span>${this.hooks.footer ? this.hooks.footer() : ''}</span></div>`;
  },
  // ---- Dialoge
  modal(html, { wide, onClose } = {}) { this.modalEl.innerHTML = `<div class="box" ${wide ? 'style="width:min(920px,96vw)"' : ''}>${html}</div>`; this.modalEl.classList.add('on'); this.modalEl.style.display = 'flex'; this.onModalClose = onClose; },
  closeModal() { this.modalEl.classList.remove('on'); this.modalEl.style.display = 'none'; this.modalEl.innerHTML = ''; if (this.onModalClose) { const f = this.onModalClose; this.onModalClose = null; f(); } },
  confirm(title, text, yes = 'Ja', no = 'Abbrechen') { return new Promise((res) => { this.modal(`<h3>${esc(title)}</h3><div class="muted">${text}</div><div class="acts"><button class="btn" data-act="mclose" data-v="0">${esc(no)}</button><button class="btn p" data-act="mclose" data-v="1">${esc(yes)}</button></div>`); this.pending = res; }); },
  prompt(title, value = '', ph = '', ok = 'OK') { return new Promise((res) => { this.modal(`<h3>${esc(title)}</h3><input type="text" id="promptin" value="${esc(value)}" placeholder="${esc(ph)}" maxlength="40"><div class="acts"><button class="btn" data-act="mclose" data-v="0">Abbrechen</button><button class="btn p" data-act="mclose" data-v="1">${esc(ok)}</button></div>`); this.pending = (v) => res(v ? $('#promptin').value : null); setTimeout(() => { const i = $('#promptin'); i && i.focus(); i && i.select(); }, 30); }); },
  alert(title, html) { this.modal(`<h3>${esc(title)}</h3><div>${html}</div><div class="acts"><button class="btn p" data-act="mclose" data-v="1">OK</button></div>`); },
  toast(msg, kind = '') { const d = document.createElement('div'); d.className = kind; d.textContent = msg; this.toastEl.appendChild(d); setTimeout(() => d.remove(), 3200); if (kind === 'bad') audio.err(); else if (kind === 'ok') audio.ok_(); },
  // ---- Aktionen (Event-Delegation)
  actions: {},
  act(name, fn) { this.actions[name] = fn; },
  bind() {
    const handle = (e) => {
      const el = e.target.closest('[data-act]'); if (!el) return; const fn = this.actions[el.dataset.act]; if (!fn) return;
      if (el.tagName === 'INPUT' && e.type === 'click' && el.type !== 'checkbox') return; fn(el, e); audio.resume();
    };
    document.addEventListener('click', handle);
    document.addEventListener('change', (e) => { const el = e.target.closest('[data-chg]'); if (!el) return; const fn = this.actions[el.dataset.chg]; fn && fn(el, e); });
    document.addEventListener('input', (e) => { const el = e.target.closest('[data-inp]'); if (!el) return; const fn = this.actions[el.dataset.inp]; fn && fn(el, e); });
    document.addEventListener('mouseover', (e) => { const el = e.target.closest('.btn,.nav button,.item,.tabs button,.mapcard,.sel-card'); if (el && el !== this._hov) { this._hov = el; audio.hover(); } });
    this.act('nav', (el) => this.go(el.dataset.to));
    this.act('mclose', (el) => { const f = this.pending; this.pending = null; this.closeModal(); if (f) f(el.dataset.v === '1'); });
    this.act('close', () => this.closeModal());
  },
};
export const frameStyle = (id) => { const f = FRAME_BY_ID[id || 'none']; return f && f.id !== 'none' ? `--frame:${f.c}` : ''; };
export const tabs = (list, cur, act = 'tab') => `<div class="tabs">${list.map(([id, label]) => `<button class="${id === cur ? 'on' : ''}" data-act="${act}" data-id="${id}">${label}</button>`).join('')}</div>`;
export const bar = (v, max, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.max(0, Math.min(100, (v / max) * 100))}%"></i></div>`;
export const fmtTimeS = (s) => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const fmtDur = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h} Std ${m} Min` : `${m} Min`; };
