// Editoren: Kartenbau und Skin-Gestaltung
import { h, div, btn, toast, modal, promptDlg, confirmDlg, css, fmtN } from '../dom.js';
import { BRAWLERS } from '../../data/brawlers.js';
import { THEMES, THEME } from '../../data/world.js';
import { MODES, CATS } from '../../data/modes.js';
import { Audio_ } from '../../audio.js';
import { hashStr } from '../../util.js';
import * as P from '../../meta/progress.js';

const TILES = [['.', 'Boden', '#4a3f7a'], ['#', 'Mauer', '#9a8cc9'], ['x', 'Brüchige Mauer', '#b0794a'], ['b', 'Busch', '#2fa84f'], ['~', 'Wasser', '#2f7fd0'], ['^', 'Lava', '#e8541c'], ['i', 'Eis', '#aee8ff'], ['c', 'Kiste', '#c99a4c'], ['p', 'Sprungfeld', '#ff6fb1'], ['t', 'Teleporter', '#b266ff'], ['s', 'Geheimgang', '#6a5a2a'], ['v', 'Abgrund', '#120a22'], ['>', 'Turbo', '#ffd23c'], ['r', 'Erhöht', '#7a6aa8'], ['n', 'Netz', '#dddddd'], ['A', 'Start Team 1', '#3b8cff'], ['Z', 'Start Team 2', '#ff4d5e'], ['S', 'Start Solo', '#35d07f']];
const COL = Object.fromEntries(TILES.map(([c, , col]) => [c, col]));
const SIZES = { S: [25, 15], M: [31, 19], L: [39, 23] };
function blank(w, h2) { const rows = []; for (let y = 0; y < h2; y++) { let r = ''; for (let x = 0; x < w; x++) r += (x === 0 || y === 0 || x === w - 1 || y === h2 - 1) ? '#' : '.'; rows.push(r); } const set = (x, y, c) => { rows[y] = rows[y].slice(0, x) + c + rows[y].slice(x + 1); }; set(2, Math.floor(h2 / 2), 'A'); set(2, Math.floor(h2 / 2) - 2, 'A'); set(2, Math.floor(h2 / 2) + 2, 'A'); set(w - 3, Math.floor(h2 / 2), 'Z'); set(w - 3, Math.floor(h2 / 2) - 2, 'Z'); set(w - 3, Math.floor(h2 / 2) + 2, 'Z'); return rows; }

export const editor = {
  nav: 'more',
  render(app, params = {}) {
    const p = app.p; const root = div('screen-pane editor');
    const st = app.edit ||= { idx: -1, rows: blank(...SIZES.M), name: 'Meine Karte', theme: 'city', tile: '#', mirror: true, brush: 1, dirty: false };
    const cv = h('canvas', { class: 'ed-canvas' }); const CELL = 22;
    const draw = () => { const R = st.rows; const W = R[0].length, H = R.length; cv.width = W * CELL; cv.height = H * CELL; const g = cv.getContext('2d'); const th = THEME[st.theme]; g.fillStyle = th.floor[0]; g.fillRect(0, 0, cv.width, cv.height);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = R[y][x]; if (c !== '.') { g.fillStyle = c === '#' ? th.wallC[0] : COL[c] || '#f0f'; g.fillRect(x * CELL, y * CELL, CELL, CELL); if ('AZS'.includes(c) || 'ptsx'.includes(c)) { g.fillStyle = '#fff'; g.font = 'bold 13px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c, x * CELL + CELL / 2, y * CELL + CELL / 2 + 1); } } g.strokeStyle = 'rgba(0,0,0,.18)'; g.strokeRect(x * CELL + 0.5, y * CELL + 0.5, CELL - 1, CELL - 1); } };
    const put = (x, y, c) => { const R = st.rows; const W = R[0].length, H = R.length; if (x < 1 || y < 1 || x > W - 2 || y > H - 2) return; const set = (xx, yy, cc) => { R[yy] = R[yy].slice(0, xx) + cc + R[yy].slice(xx + 1); }; set(x, y, c); if (st.mirror) { const mc = c === 'A' ? 'Z' : c === 'Z' ? 'A' : c; set(W - 1 - x, y, mc); } st.dirty = true; };
    let down = false; const at = (e) => { const r = cv.getBoundingClientRect(); const sx = cv.width / r.width; return [Math.floor((e.clientX - r.left) * sx / CELL), Math.floor((e.clientY - r.top) * sx / CELL)]; };
    const paint = (e) => { const [x, y] = at(e); const b = st.brush; for (let dy = -(b - 1); dy <= b - 1; dy++) for (let dx = -(b - 1); dx <= b - 1; dx++) if (Math.abs(dx) + Math.abs(dy) < b) put(x + dx, y + dy, st.tile); draw(); };
    cv.addEventListener('pointerdown', (e) => { down = true; cv.setPointerCapture(e.pointerId); paint(e); }); cv.addEventListener('pointermove', (e) => { if (down) paint(e); }); cv.addEventListener('pointerup', () => { down = false; });
    const pal = div('ed-pal', TILES.map(([c, n, col]) => h('button', { class: 'pt' + (st.tile === c ? ' on' : ''), title: n, onclick: (e) => { st.tile = c; pal.querySelectorAll('.pt').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on'); } }, h('i', { style: { background: col } }), h('span', null, n))));
    const inf = (() => { const r = st.rows; const cnt = (ch) => r.join('').split(ch).length - 1; return `${r[0].length}×${r.length} · Team-1-Starts ${cnt('A')} · Team-2-Starts ${cnt('Z')}`; });
    const info = div('ed-info', inf());
    const tools = div('ed-tools',
      h('input', { class: 'inp', value: st.name, maxlength: 20, oninput: (e) => { st.name = e.target.value; } }),
      h('select', { class: 'sel', onchange: (e) => { st.theme = e.target.value; draw(); } }, THEMES.map((t) => h('option', { value: t.id, selected: t.id === st.theme }, t.name))),
      h('select', { class: 'sel', onchange: (e) => { const [w, hh] = SIZES[e.target.value]; st.rows = blank(w, hh); draw(); info.textContent = inf(); } }, h('option', { value: '' }, 'Neu: Größe …'), Object.entries(SIZES).map(([k, [w, hh]]) => h('option', { value: k }, `${k} (${w}×${hh})`))),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: st.mirror, onchange: (e) => { st.mirror = e.target.checked; } }), ' Spiegeln'),
      h('select', { class: 'sel', onchange: (e) => { st.brush = +e.target.value; } }, [1, 2, 3].map((b) => h('option', { value: b, selected: st.brush === b }, 'Pinsel ' + b))),
      btn('Leeren', () => { const [w, hh] = [st.rows[0].length, st.rows.length]; st.rows = blank(w, hh); draw(); info.textContent = inf(); }, 'ghost small'),
      btn('🎲 Zufall', () => { randomize(st); draw(); info.textContent = inf(); }, 'ghost small'),
      btn('💾 Speichern', () => save(app, st), 'green small'), btn('▶ Testen', () => test(app, st), 'blue small'), btn('📋 Teilen', () => share(app, st, draw), 'ghost small'));
    const list = div('ed-maps', h('b', null, 'Meine Karten'), p.maps.map((m, i) => div('em', h('span', null, m.name + (m.published ? ' ✓' : '')), btn('Laden', () => { st.idx = i; st.rows = [...m.rows]; st.name = m.name; st.theme = m.theme; draw(); app.rerender(); }, 'blue small'), btn('📣', () => { m.published = true; p.stats.mapsPublished = p.maps.filter((x) => x.published).length; app.save(); toast('Veröffentlicht (nur lokal in deinem Spiel)', 'good'); app.rerender(); }, 'ghost small'), btn('🗑', async () => { if (await confirmDlg('Karte löschen?')) { p.maps.splice(i, 1); if (st.idx === i) st.idx = -1; app.save(); app.rerender(); } }, 'red small'))));
    root.append(div('pane-head', btn('◀', () => app.back(), 'ghost small'), h('h2', null, 'Karten-Editor'), info), tools, div('ed-main', div('ed-left', pal, list), div('ed-cv', cv)));
    setTimeout(draw, 0); return root;
  },
};
function randomize(st) { const R = st.rows; const W = R[0].length, H = R.length; const rng = hashStr(String(Date.now())); let s = rng; const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const set = (x, y, c) => { R[y] = R[y].slice(0, x) + c + R[y].slice(x + 1); };
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W / 2; x++) { const c = R[y][x]; if ('AZ'.includes(c)) continue; if (x < 5) { set(x, y, '.'); set(W - 1 - x, y, '.'); continue; } const r = rnd(); const ch = r < 0.1 ? '#' : r < 0.17 ? 'x' : r < 0.3 ? 'b' : r < 0.33 ? 'c' : r < 0.35 ? '~' : '.'; set(x, y, ch); set(W - 1 - x, y, ch); } st.dirty = true; }
function check(st) {
  const R = st.rows; const a = R.join('').split('A').length - 1, z = R.join('').split('Z').length - 1; if (a < 1 || z < 1) return 'Setze mindestens je einen Startpunkt für Team 1 (A) und Team 2 (Z).'; return null;
}
function save(app, st) { const p = app.p; const err = check(st); if (err) { toast(err, 'warn'); return; } const m = { name: st.name || 'Karte', rows: [...st.rows], theme: st.theme, t: Date.now() };
  if (st.idx >= 0 && p.maps[st.idx]) p.maps[st.idx] = { ...p.maps[st.idx], ...m }; else { if (p.maps.length >= 20) { toast('Maximal 20 Karten', 'warn'); return; } p.maps.push(m); st.idx = p.maps.length - 1; } app.save(); toast('Karte gespeichert ✓', 'good'); app.rerender(); }
function test(app, st) { const err = check(st); if (err) { toast(err, 'warn'); return; } app.play('gemgrab', { custom: { rows: [...st.rows], theme: st.theme }, customName: st.name, noRate: true, back: 'editor', seed: 77 }); }
function share(app, st, draw) { const code = 'MAP1.' + btoa(unescape(encodeURIComponent(JSON.stringify({ n: st.name, t: st.theme, r: st.rows }))));
  const ta = h('textarea', { class: 'inp area' }, code); const m = modal(div('exp', h('p', null, 'Karten-Code zum Teilen oder zum Einfügen eines fremden Codes:'), ta, div('row', btn('Kopieren', () => navigator.clipboard?.writeText(ta.value).then(() => toast('Kopiert ✓')), 'blue'), btn('Code laden', () => { try { const v = ta.value.trim(); if (!v.startsWith('MAP1.')) throw 0; const o = JSON.parse(decodeURIComponent(escape(atob(v.slice(5))))); if (!Array.isArray(o.r) || o.r.length < 9 || o.r.length > 41 || o.r.some((r) => typeof r !== 'string' || r.length < 9 || r.length > 61)) throw 0; st.rows = o.r; st.name = String(o.n || 'Import').slice(0, 20); st.theme = THEME[o.t] ? o.t : 'city'; st.idx = -1; m.close(); app.rerender(); } catch { toast('Ungültiger Karten-Code', 'warn'); } }, 'green'))), { title: 'Karte teilen' }); }

// ---------- Skin-Editor ----------
const FXP = ['', 'sparkle', 'fire', 'ice', 'bubbles', 'hearts', 'stars', 'pixel', 'rainbow', 'leaf', 'bolt']; const FXA = ['', 'glow', 'flames', 'snow', 'petals', 'embers', 'stars', 'bubbles', 'bolts', 'smoke', 'rainbow'];
const hex6 = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0'); const num = (s) => parseInt(s.slice(1), 16);
export const skinEditor = {
  nav: 'more', stage: 'right',
  render(app) {
    const p = app.p; const root = div('screen-pane skined'); const st = app.skinEd ||= { b: p.selected, name: 'Mein Skin', c1: null, c2: null, c3: null, proj: null, fxp: '', fxa: '' };
    const b = BRAWLERS[st.b]; const col = (k) => st[k] ?? (k === 'proj' ? b.colors.c3 : b.colors[k]);
    const skin = () => ({ id: 'preview', b: st.b, name: st.name, c1: col('c1'), c2: col('c2'), c3: col('c3'), projColor: col('proj'), fx: { proj: st.fxp || null, aura: st.fxa || null }, rarity: 'custom' });
    app.menu.show(b, skin());
    const picker = (k, label) => div('srow', h('label', null, label), h('input', { type: 'color', value: hex6(col(k)), oninput: (e) => { st[k] = num(e.target.value); app.menu.show(b, skin()); } }));
    root.append(div('pane-head', btn('◀', () => app.back(), 'ghost small'), h('h2', null, 'Skin-Editor'), h('small', null, 'Gestalte eigene Skins für deine Brawler.')),
      div('sk-form', div('srow', h('label', null, 'Brawler'), h('select', { class: 'sel', onchange: (e) => { st.b = +e.target.value; st.c1 = st.c2 = st.c3 = st.proj = null; app.rerender(); } }, BRAWLERS.filter((x) => p.brawlers[x.id].owned).map((x) => h('option', { value: x.id, selected: x.id === st.b }, x.name)))),
        div('srow', h('label', null, 'Name'), h('input', { class: 'inp', value: st.name, maxlength: 18, oninput: (e) => { st.name = e.target.value; } })),
        picker('c1', 'Hauptfarbe'), picker('c2', 'Zweitfarbe'), picker('c3', 'Akzentfarbe'), picker('proj', 'Geschossfarbe'),
        div('srow', h('label', null, 'Geschoss-Effekt'), h('select', { class: 'sel', onchange: (e) => { st.fxp = e.target.value; } }, FXP.map((v) => h('option', { value: v, selected: v === st.fxp }, v || 'keiner')))),
        div('srow', h('label', null, 'Aura'), h('select', { class: 'sel', onchange: (e) => { st.fxa = e.target.value; } }, FXA.map((v) => h('option', { value: v, selected: v === st.fxa }, v || 'keine')))),
        div('row', btn('Zurücksetzen', () => { st.c1 = st.c2 = st.c3 = st.proj = null; st.fxp = st.fxa = ''; app.rerender(); }, 'ghost'), btn('Skin speichern & anlegen', () => { if (Object.keys(p.customSkins).length >= 30) { toast('Maximal 30 eigene Skins', 'warn'); return; } const id = 'u' + Date.now().toString(36); const s = { ...skin(), id }; p.customSkins[id] = s; p.brawlers[st.b].skin = id; app.save(); toast('Skin gespeichert und ausgerüstet ✓', 'good'); app.refreshBrawler(); }, 'green big'))),
      div('sk-list', h('b', null, 'Meine Skins'), Object.values(p.customSkins).map((s) => div('em', h('span', null, `${BRAWLERS[s.b].short} · ${s.name}`), btn('Tragen', () => { p.brawlers[s.b].skin = s.id; app.save(); toast('Ausgerüstet'); }, 'blue small'), btn('🗑', () => { delete p.customSkins[s.id]; for (const k in p.brawlers) if (p.brawlers[k].skin === s.id) p.brawlers[k].skin = null; app.save(); app.rerender(); }, 'red small')))));
    return root;
  },
};
