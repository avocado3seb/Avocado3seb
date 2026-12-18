// Startbildschirm + Modusauswahl + Spielvorbereitung
import { h, div, btn, tabs, modal, toast, bar, fmtN, debounce, css, rarityName } from '../dom.js';
import { BRAWLERS, RARITY } from '../../data/brawlers.js';
import { MODES, CATS, MODE_BY_ID, playerCount } from '../../data/modes.js';
import { ARENAS, ARENA_BY_ID, THEME, THEMES } from '../../data/world.js';
import { NEWS, currentEvent, SKIN_BY_ID } from '../../data/meta.js';
import { Audio_ } from '../../audio.js';
import { portrait } from '../menu3d.js';
import { t } from '../../i18n.js';
import * as P from '../../meta/progress.js';
import { dayNum, hashStr } from '../../util.js';
import { openLobby, randCode } from './online.js';

export const home = {
  stage: 'center', zoom: 1, nav: 'home',
  render(app) {
    const p = app.p; const b = BRAWLERS[p.selected]; const ev = app.eventMode(); const last = p.flags.mode && MODE_BY_ID[p.flags.mode] ? MODE_BY_ID[p.flags.mode] : ev; const bs = p.brawlers[b.id];
    const mode = last;
    const left = div('hm-left',
      h('button', { class: 'tile news', onclick: () => app.go('news') }, h('i', null, '📰'), h('span', null, NEWS[0].title)),
      h('button', { class: 'tile', onclick: () => app.go('path', { tab: 'quests' }) }, h('i', null, '📋'), h('span', null, 'Aufgaben'), (() => { const n = p.daily.list.filter((q) => q.prog >= q.n && !q.claimed).length; return n ? h('b', { class: 'dot' }, n) : null; })()),
      h('button', { class: 'tile', onclick: () => app.go('campaign') }, h('i', null, '📜'), h('span', null, 'Kampagne')),
      h('button', { class: 'tile', onclick: () => app.go('events') }, h('i', null, '🏟️'), h('span', null, 'Turnier')));
    const evCard = div('hm-event', h('div', { class: 'ev-t' }, '⭐ Event des Tages ×1,5'), h('div', { class: 'ev-m' }, ev.icon + ' ' + t(ev.name)), btn('Auswählen', () => { p.flags.mode = ev.id; app.save(); app.rerender(); }, 'small'));
    const bcard = div('hm-b', h('div', { class: 'hm-bn' }, b.name), h('div', { class: 'hm-bt' }, `Stufe ${bs.level} · 🏆 ${bs.trophies}`), btn('Brawler ändern', () => app.go('brawlers'), 'small blue'));
    const quest = div('hm-quest', h('b', null, 'Tagesaufgaben'), p.daily.list.map((q) => div('hq' + (q.prog >= q.n ? ' ok' : ''), h('span', null, q.text), bar(q.prog, q.n, '', `${Math.min(q.prog, q.n).toLocaleString('de')}/${q.n.toLocaleString('de')}`))));
    const play = div('hm-play',
      h('button', { class: 'modebtn', onclick: () => app.go('modes') }, h('i', null, mode.icon), div('mb-t', h('b', null, t(mode.name)), h('span', null, `${t(MODES.find((m) => m.id === mode.id).cat)}${mode.id === ev.id ? ' · Event' : ''}`))),
      h('button', { class: 'playbtn', onclick: () => { app.play(mode.id); } }, 'SPIELEN'));
    return div('home', left, div('hm-mid', evCard), div('hm-right', bcard, quest), play);
  },
};

// ---------- Modi ----------
export const modes = {
  nav: 'home',
  render(app, params) {
    const p = app.p; const cat = params.cat || p.flags.cat || 'Alle'; const q = params.q || '';
    const root = div('screen-pane modes');
    root.append(div('pane-head', btn('◀', () => app.back(), 'ghost small'), h('h2', null, 'Spielmodi'), h('input', { class: 'inp srch', placeholder: 'Suchen …', value: q, oninput: debounce((e) => { app.go('modes', { cat, q: e.target.value }); setTimeout(() => document.querySelector('.srch')?.focus(), 30); }, 350) })));
    root.append(tabs([['Alle', 'Alle'], ...CATS.map((c) => [c, c])], cat, (c) => { p.flags.cat = c; app.go('modes', { cat: c, q }); }, 'scroll'));
    const list = MODES.filter((m) => (cat === 'Alle' || m.cat === cat) && (!q || (m.name + m.desc).toLowerCase().includes(q.toLowerCase())));
    const grid = div('mode-grid'); const ev = app.eventMode();
    list.forEach((m) => {
      const locked = m.minLevel > p.level; const n = playerCount(m); const st = p.stats.mode[m.id];
      grid.appendChild(h('button', { class: 'mcard' + (locked ? ' locked' : ''), onclick: () => { if (locked) toast(`Ab Kontostufe ${m.minLevel}`, 'warn'); else openMode(app, m); } },
        h('i', { class: 'mi' }, m.icon), h('b', null, t(m.name)), h('span', { class: 'md' }, t(m.desc)),
        div('mmeta', h('em', null, m.players.teams === 'ffa' ? `${n} Solo` : m.coop ? `${m.players.per} Koop` : `${m.players.per}v${m.players.per}`), st ? h('em', null, `${st.won}/${st.played} Siege`) : null, m.id === ev.id ? h('em', { class: 'ev' }, 'Event ×1,5') : null, locked ? h('em', { class: 'lock' }, '🔒 Stufe ' + m.minLevel) : null)));
    });
    if (!list.length) grid.appendChild(div('empty', 'Nichts gefunden.'));
    root.appendChild(grid); return root;
  },
};
const DIFFS = [['auto', 'Automatisch'], ['easy', 'Leicht'], ['normal', 'Normal'], ['hard', 'Schwer'], ['expert', 'Experte']];
export function openMode(app, m) {
  const p = app.p; const sel = { arena: 'auto', diff: 'auto', brawler: p.selected, code: '' };
  const body = div('mode-sheet'); const mm = modal(body, { wide: true, title: `${m.icon} ${t(m.name)}` });
  const arenaPool = () => ARENAS.filter((a) => (m.arena.kind === 'boss' || m.arena.kind === 'training' ? ['scatter', 'pillars', 'ring', 'cross'].includes(a.style) : true));
  const goOnline = (opt) => {
    if (!p.brawlers[sel.brawler].owned) { toast('Brawler gesperrt', 'warn'); return; }
    if (sel.code && opt.code && !/^[A-Z0-9]{4,8}$/.test(opt.code)) { toast('Raumcode: 4–8 Zeichen (A–Z, 0–9)', 'warn'); return; }
    mm.close(); if (sel.brawler !== p.selected) { p.selected = sel.brawler; app.save(); }
    openLobby(app, m, sel, opt);
  };
  const draw = () => {
    const bs = BRAWLERS[sel.brawler]; const arenaName = sel.arena === 'auto' ? 'Zufällig' : ARENA_BY_ID[sel.arena]?.name;
    body.replaceChildren(
      h('p', { class: 'ms-desc' }, t(m.desc)), m.rules ? h('p', { class: 'ms-rules' }, t(m.rules)) : null, m.tip ? h('p', { class: 'ms-tip' }, '💡 ' + t(m.tip)) : null,
      div('ms-opts',
        div('ms-opt', h('label', null, 'Brawler'), btn(`${bs.name} (Stufe ${p.brawlers[bs.id].level})`, () => pickBrawler(app, (id) => { sel.brawler = id; draw(); }), 'blue')),
        div('ms-opt', h('label', null, 'Karte'), btn(arenaName, () => pickArena(app, m, arenaPool(), (id) => { sel.arena = id; draw(); }), 'blue'), p.maps.length ? btn('Eigene Karte', () => pickCustom(app, m, (mp) => { sel.custom = mp; sel.arena = 'auto'; draw(); }), 'ghost small') : null),
        div('ms-opt', h('label', null, 'Schwierigkeit'), h('select', { class: 'sel', onchange: (e) => { sel.diff = e.target.value; } }, DIFFS.map(([v, l]) => h('option', { value: v, selected: v === sel.diff }, l)))),
        m.engine !== 'training' ? div('ms-opt', h('label', null, 'Online mit Freunden'), h('input', { class: 'inp code', maxlength: 8, placeholder: 'Raumcode', value: sel.code, oninput: (e) => { sel.code = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); } }), btn('🎲', () => { sel.code = randCode(); draw(); }, 'ghost small'), btn('🔑 Raum', () => goOnline({ code: sel.code || randCode() }), 'blue small'), btn('🌐 Schnelles Match', () => goOnline({ quick: true }), 'blue small')) : null),
      div('row', btn('👁️ Zuschauen', () => { mm.close(); app.play(m.id, { spectate: true, arenaId: sel.arena === 'auto' ? undefined : sel.arena, custom: sel.custom?.rows ? { rows: sel.custom.rows, theme: sel.custom.theme } : undefined }); }, 'ghost'), btn('Spielen', () => {
        if (!p.brawlers[sel.brawler].owned) { toast('Brawler gesperrt', 'warn'); return; }
        mm.close(); const o = { brawler: sel.brawler, arenaId: sel.arena === 'auto' ? undefined : sel.arena, diff: sel.diff === 'auto' ? undefined : sel.diff };
        if (sel.brawler !== p.selected) { p.selected = sel.brawler; app.save(); }
        if (sel.custom) { o.custom = { rows: sel.custom.rows, theme: sel.custom.theme }; o.customName = sel.custom.name; }
        p.flags.mode = m.id; app.save(); app.play(m.id, o);
      }, 'green big')));
  };
  draw();
}
export function pickBrawler(app, cb) {
  const p = app.p; const grid = div('pick-grid'); const mm = modal(grid, { title: 'Brawler wählen', wide: true });
  BRAWLERS.filter((b) => p.brawlers[b.id].owned).sort((a, b) => p.brawlers[b.id].trophies - p.brawlers[a.id].trophies).forEach((b) => {
    const c = h('button', { class: 'pk', onclick: () => { mm.close(); cb(b.id); } }, h('div', { class: 'pk-img', style: { background: `linear-gradient(135deg,${css(b.colors.c1)},${css(b.colors.c2)})` } }), h('b', null, b.short), h('span', null, `Lv ${p.brawlers[b.id].level} · 🏆${p.brawlers[b.id].trophies}`));
    portrait(b, app.skinObj(b.id), (u) => { if (u) c.firstChild.style.backgroundImage = `url(${u})`; }); grid.appendChild(c);
  });
}
function pickArena(app, m, pool, cb) {
  let q = ''; let theme = 'all'; const list = div('arena-list'); const info = div('arena-info');
  const head = div('ar-head', h('select', { class: 'sel', onchange: (e) => { theme = e.target.value; fill(); } }, h('option', { value: 'all' }, 'Alle Welten'), THEMES.map((th) => h('option', { value: th.id }, th.name))), h('input', { class: 'inp', placeholder: 'Karte suchen …', oninput: debounce((e) => { q = e.target.value.toLowerCase(); fill(); }, 200) }), btn('🎲 Zufällig', () => { mm.close(); cb('auto'); }, 'blue small'));
  const mm = modal(div('arena-pick', head, list, info), { title: 'Karte wählen', wide: true });
  const fill = () => {
    list.replaceChildren(); const L = pool.filter((a) => (theme === 'all' || a.theme === theme) && (!q || a.name.toLowerCase().includes(q))).slice(0, 120);
    L.forEach((a) => { const th = THEME[a.theme]; list.appendChild(h('button', { class: 'ar', onclick: () => { mm.close(); cb(a.id); }, onmouseenter: () => { info.textContent = `${a.name} – ${th.name} · ${a.style} · Größe ${a.size}`; } }, h('i', { style: { background: `linear-gradient(135deg,${th.floor[0]},${th.floor[1]})` } }), h('b', null, a.name), h('span', null, th.name))); });
    if (!L.length) list.appendChild(div('empty', 'Keine Karte gefunden.'));
  }; fill();
}
function pickCustom(app, m, cb) {
  const list = div('arena-list'); const mm = modal(div('arena-pick', list), { title: 'Eigene Karten', wide: true });
  app.p.maps.forEach((mp) => list.appendChild(h('button', { class: 'ar', onclick: () => { mm.close(); cb(mp); } }, h('i'), h('b', null, mp.name), h('span', null, `${mp.rows[0].length}×${mp.rows.length}`))));
}
