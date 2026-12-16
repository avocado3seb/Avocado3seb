// Kleine DOM-Helfer für die Menüs
import { t } from '../i18n.js';
import { Audio_ } from '../audio.js';

export function h(tag, a, ...kids) {
  const el = document.createElement(tag);
  if (a) for (const k in a) {
    const v = a[k]; if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'data') for (const d in v) el.dataset[d] = v[d]; else el.setAttribute(k, v === true ? '' : (k === 'placeholder' || k === 'title') ? t(String(v)) : v);
  }
  add(el, kids); return el;
}
function add(el, kids) { for (const k of kids) { if (k == null || k === false) continue; if (Array.isArray(k)) add(el, k); else el.appendChild(k instanceof Node ? k : document.createTextNode(t(String(k)))); } }
export const div = (cls, ...k) => h('div', { class: cls }, ...k);
export const span = (cls, ...k) => h('span', { class: cls }, ...k);
export const T = (k) => t(k);
export function btn(label, onclick, cls = '', attrs = {}) { return h('button', { class: 'btn ' + cls, onclick: (e) => { Audio_.sfx('ui'); onclick(e); }, ...attrs }, label); }
export const fmtN = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' Mrd' : n >= 1e7 ? (n / 1e6).toFixed(1) + ' Mio' : Math.floor(n).toLocaleString('de'));
export function bar(val, max, cls = '', label) {
  const f = h('i', { style: { width: Math.max(0, Math.min(100, (val / (max || 1)) * 100)) + '%' } });
  return h('div', { class: 'bar ' + cls }, f, label != null ? h('span', null, label) : null);
}
export function tabs(items, active, onSel, cls = '') {
  const w = h('div', { class: 'tabs ' + cls });
  items.forEach(([id, label, badge]) => { w.appendChild(h('button', { class: 'tab' + (id === active ? ' on' : ''), onclick: () => { Audio_.sfx('ui'); onSel(id); } }, label, badge ? h('b', { class: 'dot' }, badge > 99 ? '99+' : badge) : null)); });
  return w;
}

let toastBox;
export function toast(msg, kind = '') {
  if (!toastBox) { toastBox = h('div', { class: 'toasts' }); document.body.appendChild(toastBox); }
  const el = h('div', { class: 'toast ' + kind }, msg); toastBox.appendChild(el);
  setTimeout(() => el.classList.add('out'), 2600); setTimeout(() => el.remove(), 3100);
}
export function modal(content, o = {}) {
  const back = h('div', { class: 'modal-back' });
  const box = h('div', { class: 'modal' + (o.wide ? ' wide' : '') + (o.cls ? ' ' + o.cls : '') });
  const close = () => { back.remove(); o.onClose?.(); };
  if (o.title) box.appendChild(h('div', { class: 'modal-title' }, o.title));
  box.appendChild(content); if (!o.noClose) box.appendChild(h('button', { class: 'modal-x', onclick: () => { Audio_.sfx('ui'); close(); } }, '✕'));
  back.appendChild(box); back.addEventListener('pointerdown', (e) => { if (e.target === back && !o.noClose) close(); });
  document.getElementById('app').appendChild(back); return { close, box, back };
}
export function confirmDlg(text, yes = 'Ja', no = 'Abbrechen') {
  return new Promise((res) => {
    let m; const done = (v) => { m.close(); res(v); };
    m = modal(h('div', { class: 'confirm' }, h('p', null, text), h('div', { class: 'row' }, btn(no, () => done(false), 'ghost'), btn(yes, () => done(true), 'green'))), { noClose: true });
  });
}
export function promptDlg(text, value = '', max = 16) {
  return new Promise((res) => {
    const inp = h('input', { class: 'inp', value, maxlength: max, autofocus: true }); let m; const done = (v) => { m.close(); res(v); };
    m = modal(h('div', { class: 'confirm' }, h('p', null, text), inp, h('div', { class: 'row' }, btn('Abbrechen', () => done(null), 'ghost'), btn('OK', () => done(inp.value.trim()), 'green'))), { noClose: true });
    setTimeout(() => inp.focus(), 50); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(inp.value.trim()); });
  });
}
// Belohnungs-Popup
export function rewardPopup(title, lines, onOk) {
  const m = modal(h('div', { class: 'reward' }, h('div', { class: 'rw-title' }, title), h('div', { class: 'rw-lines' }, lines.map((l) => h('div', { class: 'rw-line' }, l))), btn('Super!', () => { m.close(); onOk?.(); }, 'green big')), { noClose: true });
  Audio_.sfx('pickup'); return m;
}
export const css = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
export function el$(root, sel) { return root.querySelector(sel); }
export const rarityName = (i) => ['Selten', 'Besonders', 'Episch', 'Mythisch', 'Legendär'][i];
export const debounce = (fn, ms = 200) => { let id; return (...a) => { clearTimeout(id); id = setTimeout(() => fn(...a), ms); }; };
export function countdown(ms) { const s = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(s / 86400), hh = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return d ? `${d} T ${hh} Std` : hh ? `${hh} Std ${m} Min` : `${m} Min ${s % 60} Sek`; }
export const msToMidnightUTC = () => { const n = Date.now(); return 86400000 - (n % 86400000); };
